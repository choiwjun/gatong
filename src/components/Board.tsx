"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { calendarOf, childrenOf, daysUntil, deleteNotice, doneStore, restoreNotice, sortTodos, todosOf, todoTitle, toggleDone, type Deleted, type SavedNotice, type Todo } from "@/lib/board"
import { DICT, fmtDate, fmtRange, fmtWon, type Dict, type Lang } from "@/lib/i18n"
import { toIcs } from "@/lib/reply"
import { needsTranslation, requestTranslation } from "@/lib/translate-client"
import { wordsOf, type Words } from "@/lib/words"
import { downloadIcs } from "./Result"

// A past date that failed the check is more likely a typo than a missed deadline, so it asks for a look instead.
function DueBadge({ due, warn, dict, done }: { due: string | null; warn: boolean; dict: Dict; done: boolean }) {
  if (!due) return <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">{dict.noDate}</span>
  const days = daysUntil(due)
  const [text, tone] =
    days < 0 && warn ? [dict.checkDate, "bg-amber-50 text-amber-800"] : days < 0 ? [dict.overdue(-days), "bg-red-50 text-red-700"] : days === 0 ? [dict.today, "bg-orange-100 text-orange-800"] : [dict.dday(days), days <= 3 ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-600"]
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${done ? "bg-stone-100 text-stone-500" : tone}`}>{text}</span>
}

// Options are alternatives (one course or the other), so show their range instead of adding them up.
function amountText(amounts: number[], lang: Lang): string {
  if (amounts.length === 0) return ""
  const lo = Math.min(...amounts)
  const hi = Math.max(...amounts)
  return lo === hi ? fmtWon(lo, lang) : `${fmtWon(lo, lang)} ~ ${fmtWon(hi, lang)}`
}

function TodoRow({ todo, words, done, lang, child, onOpen }: { todo: Todo; words: Words; done: boolean; lang: Lang; child: string; onOpen: (id: string) => void }) {
  const dict = DICT[lang]
  return (
    <li className="flex items-start gap-2 py-2">
      <label className="-m-1 flex shrink-0 cursor-pointer p-2.5">
        <input type="checkbox" checked={done} onChange={() => toggleDone(todo.key)} className="h-5 w-5 accent-orange-600" aria-label={todoTitle({ todo, words, dict })} />
      </label>
      <div className={`min-w-0 flex-1 pt-1.5 ${done ? "text-stone-500 line-through" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          {child && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800">{child}</span>}
          <span className="font-semibold">{todoTitle({ todo, words, dict })}</span>
          {todo.amounts.length > 0 && <span className="font-semibold">{amountText(todo.amounts, lang)}</span>}
          {todo.warn && !done && <span title={dict.someWarn(1)}>⚠</span>}
        </div>
        <button onClick={() => onOpen(todo.noticeId)} className="block max-w-full truncate py-1 text-left text-sm text-stone-600 underline-offset-2 hover:underline">
          {words.title}
        </button>
        {todo.due && <p className="text-xs text-stone-500">{todo.start ? fmtRange(todo.start, todo.due, lang) : fmtDate(todo.due, lang)}</p>}
      </div>
      <span className="pt-2">
        <DueBadge due={todo.due} warn={todo.warn} dict={dict} done={done} />
      </span>
    </li>
  )
}

export function Board({ notices, lang, onOpen }: { notices: SavedNotice[]; lang: Lang; onOpen: (id: string) => void }) {
  const dict = DICT[lang]
  const done = useSyncExternalStore(doneStore.subscribe, doneStore.get, doneStore.getServer)
  const byId = new Map(notices.map((n) => [n.id, n]))
  const wordsFor = (id: string): Words => {
    const n = byId.get(id)
    if (!n) return { title: "", summary: "", replyMethod: "", windowMethod: "", payLabels: [], items: [], eventLabels: [], choices: [] }
    return (lang === "ko" ? null : n.translations[lang]?.words) ?? wordsOf(n.analysis)
  }
  // Titles of notices read before the language was switched are translated too, one at a time,
  // newest first, so the board doesn't mix languages. Failures stay in Korean.
  useEffect(() => {
    let stopped = false
    const queue = notices.filter((n) => needsTranslation(n, lang))
    ;(async () => {
      for (const notice of queue) {
        if (stopped) return
        await requestTranslation({ notice, lang }).catch(() => undefined)
      }
    })()
    return () => {
      stopped = true
    }
  }, [notices, lang])

  const [undo, setUndo] = useState<Deleted | null>(null)
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(t)
  }, [undo])

  const children = childrenOf(notices)
  const [only, setOnly] = useState<string | null>(null)
  const filter = only !== null && children.includes(only) ? only : null
  const childOf = (id: string) => byId.get(id)?.child.trim() ?? ""
  const shown = filter === null ? notices : notices.filter((n) => n.child.trim() === filter)

  const todos = sortTodos(shown.flatMap(todosOf))
  const open = todos.filter((t) => !done.includes(t.key))
  const finished = todos.filter((t) => done.includes(t.key))
  const calendar = calendarOf({ todos: open, wordsOf: wordsFor, dict })

  const undoBar = undo && (
    <div role="status" className="fixed inset-x-4 bottom-4 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-stone-900 px-4 py-3 text-sm text-white shadow-lg">
      <span>{dict.deleted}</span>
      <button
        onClick={() => {
          restoreNotice(undo)
          setUndo(null)
        }}
        className="min-h-10 rounded-lg px-3 font-semibold text-orange-300 hover:bg-white/10"
      >
        {dict.undo}
      </button>
    </div>
  )

  if (notices.length === 0)
    return (
      <>
      {undoBar}
      <section className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
        <p className="font-semibold">{dict.boardEmpty}</p>
        <p className="mt-1 text-sm text-stone-500">{dict.boardHint}</p>
      </section>
      </>
    )

  return (
    <div className="space-y-4">
      {undoBar}
      {children.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group">
          {[null, ...children].map((c) => (
            <button
              key={c ?? ""}
              onClick={() => setOnly(c)}
              aria-pressed={filter === c}
              className={`min-h-9 rounded-full border px-3 text-sm ${filter === c ? "border-sky-600 bg-sky-50 font-semibold text-sky-800" : "border-stone-300 text-stone-600 hover:bg-white"}`}
            >
              {c ?? dict.allChildren}
            </button>
          ))}
        </div>
      )}
      <section className="rounded-2xl border border-stone-200 bg-white px-4 shadow-sm sm:px-5">
        <ul className="divide-y divide-stone-100">
          {open.map((t) => (
            <TodoRow key={t.key} todo={t} words={wordsFor(t.noticeId)} done={false} lang={lang} child={filter === null ? childOf(t.noticeId) : ""} onOpen={onOpen} />
          ))}
        </ul>
        {finished.length > 0 && (
          <details className="border-t border-stone-100 py-3">
            <summary className="cursor-pointer py-1 text-sm text-stone-600">{dict.doneSection(finished.length)}</summary>
            <ul className="divide-y divide-stone-100">
              {finished.map((t) => (
                <TodoRow key={t.key} todo={t} words={wordsFor(t.noticeId)} done lang={lang} child={filter === null ? childOf(t.noticeId) : ""} onOpen={onOpen} />
              ))}
            </ul>
          </details>
        )}
      </section>

      {calendar.length > 0 && (
        <button onClick={() => downloadIcs(toIcs(calendar))} className="w-full rounded-xl border border-stone-300 bg-white py-3 font-medium hover:bg-stone-100">
          {dict.exportAll(calendar.length)}
        </button>
      )}

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="mb-2 text-sm font-semibold text-stone-600">{dict.savedNotices(shown.length)}</h3>
        <ul className="divide-y divide-stone-100">
          {shown.map((n) => (
            <li key={n.id} className="flex items-center gap-2 py-1">
              {n.child.trim() && filter === null && <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800">{n.child}</span>}
              <button onClick={() => onOpen(n.id)} className="min-h-10 min-w-0 flex-1 truncate text-left text-sm hover:underline">
                {wordsFor(n.id).title}
              </button>
              <span className="shrink-0 text-xs text-stone-500">{fmtDate(n.savedAt.slice(0, 10), lang)}</span>
              <button onClick={() => setUndo(deleteNotice(n.id))} className="min-h-10 shrink-0 rounded-md px-3 text-sm text-stone-600 hover:bg-red-50 hover:text-red-700">
                {dict.deleteNotice}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
