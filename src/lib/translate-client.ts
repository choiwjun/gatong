import { z } from "zod"
import { saveTranslation, type SavedNotice } from "./board"
import type { Lang } from "./i18n"
import { wordsOf, WordsSchema } from "./words"

const TranslatedSchema = z.object({ words: WordsSchema, keptKorean: z.number() })

// One request per notice and language per visit: the result view and the board both ask, React may
// mount twice, and a failure is not retried until the page reloads.
const inFlight = new Map<string, Promise<void>>()
const failed = new Set<string>()

const keyOf = (id: string, lang: Lang) => `${id}:${lang}`

export const translationFailed = (id: string, lang: Lang) => failed.has(keyOf(id, lang))

export function needsTranslation(notice: SavedNotice, lang: Lang): boolean {
  return lang !== "ko" && !notice.translations[lang] && !failed.has(keyOf(notice.id, lang))
}

export function requestTranslation({ notice, lang }: { notice: SavedNotice; lang: Lang }): Promise<void> {
  const key = keyOf(notice.id, lang)
  const running = inFlight.get(key)
  if (running) return running
  if (!needsTranslation(notice, lang)) return Promise.resolve()
  const job = fetch("/api/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, words: wordsOf(notice.analysis) }) })
    .then(async (res) => {
      const parsed = TranslatedSchema.safeParse(res.ok ? await res.json() : null)
      if (!parsed.success) throw new Error("translate failed")
      saveTranslation({ id: notice.id, lang, ...parsed.data })
    })
    .catch(() => {
      failed.add(key)
      throw new Error("translate failed")
    })
    .finally(() => inFlight.delete(key))
  inFlight.set(key, job)
  return job
}
