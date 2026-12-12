"use client"

import { useEffect, useMemo, useState } from "react"
import { calendarOf, saveTranslation, todosOf, type SavedNotice } from "@/lib/board"
import { DICT, fmtDate, fmtRange, fmtWon, type Lang } from "@/lib/i18n"
import { draftReply, toIcs } from "@/lib/reply"
import { wordsOf, WordsSchema } from "@/lib/words"
import { z } from "zod"
import { SourceView, type Focus } from "./SourceView"
import { Badge, Both, Card, SourceButton } from "./ui"

const TranslatedSchema = z.object({ words: WordsSchema, keptKorean: z.number() })

// One request per notice and language, even if React mounts the effect twice.
const inFlight = new Set<string>()
const triedAndFailed = new Set<string>()

export function downloadIcs(ics: string) {
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = "gatong.ics"
  a.click()
  URL.revokeObjectURL(a.href)
}

export function Result({ notice, lang }: { notice: SavedNotice; lang: Lang }) {
  const a = notice.analysis
  const dict = DICT[lang]
  const korean = useMemo(() => wordsOf(a), [a])
  const translation = lang === "ko" ? null : notice.translations[lang]
  const words = translation?.words ?? korean
  const [failed, setFailed] = useState<string | null>(null)
  const want = lang !== "ko" && !translation
  const translating = want && failed !== `${notice.id}:${lang}` && !triedAndFailed.has(`${notice.id}:${lang}`)

  useEffect(() => {
    if (!want) return
    const key = `${notice.id}:${lang}`
    // A failed translation is not retried on every remount: one try per notice and language per visit.
    if (inFlight.has(key) || triedAndFailed.has(key)) return
    inFlight.add(key)
    fetch("/api/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, words: korean }) })
      .then(async (res) => {
        const parsed = TranslatedSchema.safeParse(res.ok ? await res.json() : null)
        if (!parsed.success) throw new Error("translate failed")
        saveTranslation({ id: notice.id, lang, ...parsed.data })
      })
      .catch(() => {
        triedAndFailed.add(key)
        setFailed(key)
      })
      .finally(() => inFlight.delete(key))
  }, [want, notice.id, lang, korean])

  const [focus, setFocus] = useState<Focus | null>(null)
  const show = (evidence: string) => setFocus((f) => ({ evidence, tick: (f?.tick ?? 0) + 1 }))
  const on = (e: string | null) => focus !== null && focus.evidence === e
  const evidences = useMemo(
    () =>
      [a.reply.evidence, a.paymentWindow.evidence, ...a.payments.map((p) => p.evidence), ...a.events.map((e) => e.evidence), ...a.items.map((i) => i.evidence)].filter(
        (e): e is string => !!e,
      ),
    [a],
  )

  const [child, setChild] = useState("")
  const [choice, setChoice] = useState("")
  const [note, setNote] = useState("")
  const [copied, setCopied] = useState(false)
  const reply = useMemo(() => draftReply({ analysis: a, child, choice, note }), [a, child, choice, note])
  const choiceIndex = a.extracted.choices.indexOf(choice)
  const payRange = a.payments.length > 0 && a.paymentWindow.start ? fmtRange(a.paymentWindow.start, a.paymentWindow.end, lang) : null
  const gloss = dict.gloss({ child: !!child.trim(), title: words.title, choice: choiceIndex >= 0 ? (words.choices[choiceIndex] ?? choice) : choice, payRange, note: note.trim() })

  const calendar = calendarOf({ todos: todosOf(notice), wordsOf: () => words, dict })

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">{words.title}</h2>
        {words.title !== korean.title && <p className="text-sm text-stone-400">{korean.title}</p>}
        <p className="mt-1 text-stone-600">{words.summary}</p>
        {words.summary !== korean.summary && (
          <details className="mt-1 text-sm text-stone-500">
            <summary className="cursor-pointer">{dict.koreanSummary}</summary>
            <p className="mt-1">{korean.summary}</p>
          </details>
        )}
        {translating && <p className="mt-1 text-sm text-stone-500">{dict.translating}</p>}
        {want && !translating && <p className="mt-1 text-sm text-amber-800">{dict.translateFailed}</p>}
        {translation && translation.keptKorean > 0 && <p className="mt-1 text-xs text-stone-500">{dict.translationKeptKorean}</p>}
        <p className="mt-2 text-sm">
          {a.warnings === 0 ? <span className="text-emerald-700">{dict.allFound}</span> : <span className="font-medium text-amber-800">{dict.someWarn(a.warnings)}</span>}
          {a.readAs !== "paste" && <span className="ml-2 text-stone-500">{dict.checkedAgainstFile}</span>}
        </p>
      </div>

      <Card title={dict.reply}>
        {a.reply.needed ? (
          <div className="space-y-1.5">
            <p className="text-lg font-semibold">
              {a.reply.deadline ? dict.replyBy(fmtDate(a.reply.deadline, lang)) : dict.replyNoDeadline}
              {words.replyMethod && <Both text={words.replyMethod} korean={korean.replyMethod} className="ml-2 text-sm font-normal text-stone-500" />}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge check={a.reply.check} dict={dict} />
              <SourceButton evidence={a.reply.evidence} active={on(a.reply.evidence)} onShow={show} label={dict.showInOriginal} />
            </div>
          </div>
        ) : (
          <p className="text-stone-500">{dict.noReply}</p>
        )}
      </Card>

      {(a.payments.length > 0 || a.paymentWindow.start) && (
        <Card title={dict.money}>
          <ul className="space-y-3">
            {a.payments.map((p, i) => (
              <li key={i} className="space-y-1">
                <p>
                  <span className="text-lg font-semibold">{fmtWon(p.amountKrw, lang)}</span>
                  <Both text={words.payLabels[i] ?? p.label} korean={p.label} className="ml-2 text-stone-600" />
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge check={p.check} dict={dict} />
                  <SourceButton evidence={p.evidence} active={on(p.evidence)} onShow={show} label={dict.showInOriginal} />
                </div>
              </li>
            ))}
          </ul>
          {a.paymentWindow.start && (
            <div className="mt-3 space-y-1 border-t border-stone-100 pt-3">
              <p>
                {dict.pay(fmtRange(a.paymentWindow.start, a.paymentWindow.end, lang))}
                {words.windowMethod && <Both text={words.windowMethod} korean={korean.windowMethod} className="ml-2 text-sm text-stone-500" />}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge check={a.paymentWindow.check} dict={dict} />
                <SourceButton evidence={a.paymentWindow.evidence} active={on(a.paymentWindow.evidence)} onShow={show} label={dict.showInOriginal} />
              </div>
            </div>
          )}
        </Card>
      )}

      {a.events.length > 0 && (
        <Card title={dict.dates}>
          <ul className="space-y-3">
            {a.events.map((e, i) => (
              <li key={i} className="space-y-1">
                <p>
                  <span className="font-semibold">{fmtRange(e.start, e.end, lang)}</span>
                  <Both text={words.eventLabels[i] ?? e.label} korean={e.label} className="ml-2 text-stone-600" />
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge check={e.check} dict={dict} />
                  <SourceButton evidence={e.evidence} active={on(e.evidence)} onShow={show} label={dict.showInOriginal} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {a.items.length > 0 && (
        <Card title={dict.items}>
          <ul className="flex flex-wrap gap-2">
            {a.items.map((it, i) => (
              <li key={i}>
                <button
                  onClick={() => show(it.evidence)}
                  title={dict.check(it.check)}
                  className={`rounded-full px-3 py-1.5 text-sm ${on(it.evidence) ? "ring-2 ring-orange-400" : ""} ${it.check.status === "ok" ? "bg-stone-100 hover:bg-stone-200" : "bg-amber-50 text-amber-800"}`}
                >
                  {it.check.status === "warn" && "⚠ "}
                  <Both text={words.items[i] ?? it.item} korean={it.item} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {calendar.length > 0 && (
        <button onClick={() => downloadIcs(toIcs(calendar))} className="w-full rounded-xl border border-stone-300 bg-white py-3 font-medium hover:bg-stone-100">
          {dict.addCalendar(calendar.length)}
        </button>
      )}

      <SourceView analysis={a} evidences={evidences} active={focus} onShow={show} dict={dict} />

      <Card title={dict.replyDraft}>
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <input value={child} onChange={(e) => setChild(e.target.value)} placeholder={dict.childName} className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
          {a.extracted.choices.length > 0 ? (
            <select value={choice} onChange={(e) => setChoice(e.target.value)} className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm">
              <option value="">{dict.pickChoice}</option>
              {a.extracted.choices.map((c, i) => (
                <option key={c} value={c}>
                  {words.choices[i] && words.choices[i] !== c ? `${words.choices[i]} (${c})` : c}
                </option>
              ))}
            </select>
          ) : (
            <input value={choice} onChange={(e) => setChoice(e.target.value)} placeholder={dict.replyContent} className="rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
          )}
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={dict.addNote} className="mb-3 w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm" />
        <pre className="whitespace-pre-wrap rounded-xl bg-stone-50 p-4 text-sm leading-relaxed">{reply}</pre>
        {lang !== "ko" && (
          <div className="mt-3 rounded-xl border border-dashed border-stone-300 p-3 text-sm text-stone-600">
            <p className="mb-1 text-xs font-semibold text-stone-500">{dict.draftStaysKorean}</p>
            {gloss.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        )}
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(reply)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
          className="mt-3 rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-medium text-white"
        >
          {copied ? dict.copied : dict.copy}
        </button>
      </Card>
    </div>
  )
}
