import { z } from "zod"
import { isLang, LANGS, type Dict, type Lang } from "./i18n"
import type { CalEvent } from "./reply"
import { AnalysisSchema, type Check } from "./types"
import { WordsSchema, type Words } from "./words"

// Everything the parent saves lives in this browser's localStorage, never on the server.
// Each key is parsed with a schema on read, since storage is outside the app's control.

export const SavedNoticeSchema = z.object({
  id: z.string(),
  savedAt: z.string(),
  analysis: AnalysisSchema,
  // Which child the notice is for, as the parent types it ("첫째", a name). It never leaves the device.
  child: z.string().max(30).default(""),
  translations: z.partialRecord(z.enum(LANGS), z.object({ words: WordsSchema, keptKorean: z.number() })),
})
export type SavedNotice = z.infer<typeof SavedNoticeSchema>

const MAX_NOTICES = 60

type Store<T> = { get: () => T; getServer: () => T; set: (next: T) => void; subscribe: (fn: () => void) => () => void }

// first is what a visitor gets before anything is saved; empty is what the server renders.
function stored<T>({ key, parse, empty, first }: { key: string; parse: (raw: unknown) => T; empty: T; first?: () => T }): Store<T> {
  const listeners = new Set<() => void>()
  let cache: { raw: string | null; value: T } = { raw: null, value: empty }
  const get = () => {
    const raw = localStorage.getItem(key)
    if (raw === cache.raw) return cache.value
    let value = empty
    try {
      value = raw === null ? (first?.() ?? empty) : parse(JSON.parse(raw))
    } catch {
      value = empty
    }
    cache = { raw, value }
    return value
  }
  return {
    get,
    getServer: () => empty,
    set: (next) => {
      localStorage.setItem(key, JSON.stringify(next))
      listeners.forEach((fn) => fn())
    },
    subscribe: (fn) => {
      listeners.add(fn)
      // Another tab of the app changed the same key.
      const onStorage = (e: StorageEvent) => e.key === key && fn()
      window.addEventListener("storage", onStorage)
      return () => {
        listeners.delete(fn)
        window.removeEventListener("storage", onStorage)
      }
    },
  }
}

const NO_NOTICES: SavedNotice[] = []
const NO_DONE: string[] = []

// A notice that no longer parses (an older version, a hand edit) is dropped, not allowed to break the page.
export const noticesStore = stored({
  key: "gatong.notices.v1",
  empty: NO_NOTICES,
  parse: (raw) => (Array.isArray(raw) ? raw.flatMap((n) => { const p = SavedNoticeSchema.safeParse(n); return p.success ? [p.data] : [] }) : NO_NOTICES),
})

export const doneStore = stored({ key: "gatong.done.v1", empty: NO_DONE, parse: (raw) => z.array(z.string()).parse(raw) })

// A first visit opens in the browser's language when the app speaks it, so a parent who reads
// Vietnamese never has to find the switch.
const browserLang = (): Lang => {
  const tag = navigator.language.toLowerCase()
  const code = tag.startsWith("fil") ? "tl" : tag.slice(0, 2) // Filipino browsers say fil
  return isLang(code) ? code : "ko"
}

export const langStore = stored<Lang>({ key: "gatong.lang", empty: "ko", first: browserLang, parse: (raw) => (isLang(raw) ? raw : "ko") })

// Reading the same notice again replaces the old copy instead of doubling its to-dos. It keeps the id,
// so what the parent ticked off stays ticked; translations are dropped since the words may differ.
export function saveNotice({ analysis, translations = {} }: Pick<SavedNotice, "analysis"> & Partial<Pick<SavedNotice, "translations">>): string {
  const all = noticesStore.get()
  const same = analysis.sourceText.trim() ? all.find((n) => n.analysis.sourceText === analysis.sourceText) : undefined
  const id = same?.id ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const notice: SavedNotice = { id, savedAt: new Date().toISOString(), analysis, child: same?.child ?? "", translations }
  noticesStore.set([notice, ...all.filter((n) => n.id !== id)].slice(0, MAX_NOTICES))
  return id
}

export function saveTranslation({ id, lang, words, keptKorean }: { id: string; lang: Lang; words: Words; keptKorean: number }) {
  noticesStore.set(noticesStore.get().map((n) => (n.id === id ? { ...n, translations: { ...n.translations, [lang]: { words, keptKorean } } } : n)))
}

export function setChild({ id, child }: { id: string; child: string }) {
  noticesStore.set(noticesStore.get().map((n) => (n.id === id ? { ...n, child: child.slice(0, 30) } : n)))
}

// The children the parent has named, in the order they first appear.
export const childrenOf = (notices: SavedNotice[]): string[] => [...new Set(notices.map((n) => n.child.trim()).filter((c) => c !== ""))]

// What a delete removed, so it can be put back.
export type Deleted = { notice: SavedNotice; done: string[] }

export function deleteNotice(id: string): Deleted | null {
  const notice = noticesStore.get().find((n) => n.id === id)
  if (!notice) return null
  const done = doneStore.get().filter((k) => k.startsWith(`${id}:`))
  noticesStore.set(noticesStore.get().filter((n) => n.id !== id))
  doneStore.set(doneStore.get().filter((k) => !k.startsWith(`${id}:`)))
  return { notice, done }
}

export function restoreNotice({ notice, done }: Deleted) {
  const all = noticesStore.get().filter((n) => n.id !== notice.id)
  noticesStore.set([...all, notice].sort((a, b) => b.savedAt.localeCompare(a.savedAt)).slice(0, MAX_NOTICES))
  doneStore.set([...new Set([...doneStore.get(), ...done])])
}

export function toggleDone(key: string) {
  const done = doneStore.get()
  doneStore.set(done.includes(key) ? done.filter((k) => k !== key) : [...done, key])
}

// One line on the to-do board. The key is stable across reloads so "done" survives.
export type Todo = {
  key: string
  noticeId: string
  kind: "reply" | "pay" | "event"
  // The day it is due: reply deadline, last payment day, or event day. null when the notice gives none.
  due: string | null
  start: string | null
  // For events, the index into the notice's event list, so the label can be shown in any language.
  index: number
  amounts: number[]
  warn: boolean
}

export function todosOf(notice: SavedNotice): Todo[] {
  const a = notice.analysis
  const id = notice.id
  const out: Todo[] = []
  if (a.reply.needed)
    out.push({ key: `${id}:reply:0`, noticeId: id, kind: "reply", due: a.reply.deadline, start: null, index: 0, amounts: [], warn: a.reply.check.status === "warn" })
  if (a.payments.length > 0 || a.paymentWindow.start) {
    const w = a.paymentWindow
    out.push({
      key: `${id}:pay:0`,
      noticeId: id,
      kind: "pay",
      due: w.end ?? w.start,
      start: w.end ? w.start : null,
      index: 0,
      amounts: a.payments.map((p) => p.amountKrw),
      warn: w.check.status === "warn" || a.payments.some((p) => p.check.status === "warn"),
    })
  }
  a.events.forEach((e, i) =>
    out.push({ key: `${id}:event:${i}`, noticeId: id, kind: "event", due: e.start, start: null, index: i, amounts: [], warn: e.check.status === "warn" }),
  )
  return out
}

// Days from today (in the parent's own time zone) to an ISO date: negative means it has passed.
export function daysUntil(iso: string, today: Date = new Date()): number {
  const [y, m, d] = iso.split("-").map(Number)
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((Date.UTC(y, m - 1, d) - base) / 86_400_000)
}

export function sortTodos(todos: Todo[]): Todo[] {
  return [...todos].sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.key.localeCompare(b.key))
}

// What one to-do says, in the parent's language: the kind and the notice title.
export function todoTitle({ todo, words, dict }: { todo: Todo; words: Words; dict: Pick<Dict, "replyTodo" | "payTodo"> }): string {
  switch (todo.kind) {
    case "reply":
      return dict.replyTodo
    case "pay":
      return dict.payTodo
    case "event":
      return words.eventLabels[todo.index] ?? ""
    default: {
      const _exhaustive: never = todo.kind
      return String(_exhaustive)
    }
  }
}

export function calendarOf({ todos, wordsOf, dict }: { todos: Todo[]; wordsOf: (noticeId: string) => Words; dict: Dict }): CalEvent[] {
  return todos.flatMap((todo) => {
    if (!todo.due) return []
    const words = wordsOf(todo.noticeId)
    return [{ title: `${todoTitle({ todo, words, dict })}: ${words.title}`, date: todo.start ?? todo.due, endDate: todo.start ? todo.due : null }]
  })
}

// When the printed weekday fits another year, the date the school most likely meant.
export function likelyDate(check: Check): string | null {
  return check.reason === "weekday-mismatch" && check.fitsYear ? `${check.fitsYear}${check.iso.slice(4)}` : null
}
