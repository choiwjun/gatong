"use client"

import { useSyncExternalStore } from "react"
import { calendarOf, daysUntil, deleteNotice, doneStore, sortTodos, todosOf, todoTitle, toggleDone, type SavedNotice, type Todo } from "@/lib/board"
import { DICT, fmtDate, fmtRange, fmtWon, type Dict, type Lang } from "@/lib/i18n"
import { toIcs } from "@/lib/reply"
import { wordsOf, type Words } from "@/lib/words"
import { downloadIcs } from "./Result"

// A past date that failed the check is more likely a typo than a missed deadline, so it asks for a look instead.
function DueBadge({ due, warn, dict, done }: { due: string | null; warn: boolean; dict: Dict; done: boolean }) {
  if (!due) return <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">{dict.noDate}</span>
  const days = daysUntil(due)
  const [text, tone] =
    days < 0 && warn ? [dict.checkDate, "bg-amber-50 text-amber-800"] : days < 0 ? [dict.overdue(-days), "bg-red-50 text-red-700"] : days === 0 ? [dict.today, "bg-orange-100 text-orange-800"] : [dict.dday(days), days <= 3 ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-600"]
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${done ? "bg-stone-100 text-stone-400" : tone}`}>{text}</span>
}

// Options are alternatives (one course or the other), so show their range instead of adding them up.
function amountText(amounts: number[], lang: Lang): string {
  if (amounts.length === 0) return ""
  const lo = Math.min(...amounts)
  const hi = Math.max(...amounts)
  return lo === hi ? fmtWon(lo, lang) : `${fmtWon(lo, lang)} ~ ${fmtWon(hi, lang)}`
}

function TodoRow({ todo, words, done, lang, onOpen }: { todo: Todo; words: Words; done: boolean; lang: Lang; onOpen: (id: string) => void }) {
  const dict = DICT[lang]
  return (
    <li className="flex items-start gap-3 py-3">
      <input type="checkbox" checked={done} onChange={() => toggleDone(todo.key)} className="mt-1 h-5 w-5 shrink-0 accent-orange-600" aria-label={todoTitle({ todo, words, dict })} />
      <div className={`min-w-0 flex-1 ${done ? "text-stone-400 line-through" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{todoTitle({ todo, words, dict })}</span>
          {todo.amounts.length > 0 && <span className="font-semibold">{amountText(todo.amounts, lang)}</span>}
          {todo.warn && !done && <span title={dict.someWarn(1)}>⚠</span>}
        </div>
        <button onClick={() => onOpen(todo.noticeId)} className="mt-0.5 block max-w-full truncate text-left text-sm text-stone-500 underline-offset-2 hover:underline">
          {words.title}
        </button>
        {todo.due && <p className="text-xs text-stone-400">{todo.start ? fmtRange(todo.start, todo.due, lang) : fmtDate(todo.due, lang)}</p>}
      </div>
      <DueBadge due={todo.due} warn={todo.warn} dict={dict} done={done} />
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
  const todos = sortTodos(notices.flatMap(todosOf))
  const open = todos.filter((t) => !done.includes(t.key))
  const finished = todos.filter((t) => done.includes(t.key))
  const calendar = calendarOf({ todos: open, wordsOf: wordsFor, dict })

  if (notices.length === 0)
    return (
      <section className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
        <p className="font-semibold">{dict.boardEmpty}</p>
        <p className="mt-1 text-sm text-stone-500">{dict.boardHint}</p>
      </section>
    )

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-stone-200 bg-white px-4 shadow-sm sm:px-5">
        <ul className="divide-y divide-stone-100">
          {open.map((t) => (
            <TodoRow key={t.key} todo={t} words={wordsFor(t.noticeId)} done={false} lang={lang} onOpen={onOpen} />
          ))}
        </ul>
        {finished.length > 0 && (
          <details className="border-t border-stone-100 py-3">
            <summary className="cursor-pointer text-sm text-stone-500">{dict.doneSection(finished.length)}</summary>
            <ul className="divide-y divide-stone-100">
              {finished.map((t) => (
                <TodoRow key={t.key} todo={t} words={wordsFor(t.noticeId)} done lang={lang} onOpen={onOpen} />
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
        <h3 className="mb-2 text-sm font-semibold text-stone-500">{dict.savedNotices(notices.length)}</h3>
        <ul className="divide-y divide-stone-100">
          {notices.map((n) => (
            <li key={n.id} className="flex items-center gap-2 py-2">
              <button onClick={() => onOpen(n.id)} className="min-w-0 flex-1 truncate text-left text-sm hover:underline">
                {wordsFor(n.id).title}
              </button>
              <span className="shrink-0 text-xs text-stone-400">{fmtDate(n.savedAt.slice(0, 10), lang)}</span>
              <button onClick={() => deleteNotice(n.id)} className="shrink-0 rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-red-50 hover:text-red-700">
                {dict.deleteNotice}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
