import { z } from "zod"
import type { Analysis } from "./types"

// The parts of a result that are the notice's own words. Only these are translated; dates, amounts
// and check messages are drawn by code in every language.
export const WordsSchema = z.object({
  title: z.string(),
  summary: z.string(),
  replyMethod: z.string(),
  windowMethod: z.string(),
  payLabels: z.array(z.string()),
  items: z.array(z.string()),
  eventLabels: z.array(z.string()),
  choices: z.array(z.string()),
})
export type Words = z.infer<typeof WordsSchema>

export function wordsOf(a: Analysis): Words {
  return {
    title: a.extracted.title,
    summary: a.extracted.summary,
    replyMethod: a.reply.method ?? "",
    windowMethod: a.paymentWindow.method ?? "",
    payLabels: a.payments.map((p) => p.label),
    items: a.items.map((i) => i.item),
    eventLabels: a.events.map((e) => e.label),
    choices: a.extracted.choices,
  }
}

export const flatten = (w: Words): string[] => [w.title, w.summary, w.replyMethod, w.windowMethod, ...w.payLabels, ...w.items, ...w.eventLabels, ...w.choices]

// Rebuilds Words in the shape of `like` from a flat list of the same length.
export function unflatten({ like, flat }: { like: Words; flat: string[] }): Words {
  let i = 4
  const take = (n: number) => {
    const out = flat.slice(i, i + n)
    i += n
    return out
  }
  return {
    title: flat[0],
    summary: flat[1],
    replyMethod: flat[2],
    windowMethod: flat[3],
    payLabels: take(like.payLabels.length),
    items: take(like.items.length),
    eventLabels: take(like.eventLabels.length),
    choices: take(like.choices.length),
  }
}

const CJK_DIGITS = "\u3007\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d"

// Chinese and Japanese can write small numbers as \u56db or \u5341\u4e8c; turn them into digits (up to 99).
function cjkToDigits(s: string): string {
  return s.replace(/[\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d]?\u5341[\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d]?|[\u3007\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d]/g, (m) => {
    if (!m.includes("\u5341")) return String(CJK_DIGITS.indexOf(m))
    const [tens, ones] = m.split("\u5341")
    return String((tens ? CJK_DIGITS.indexOf(tens) : 1) * 10 + (ones ? CJK_DIGITS.indexOf(ones) : 0))
  })
}

// Thousands separators differ by language: 18,500 / 18.500 / 18 500.
const numbers = (s: string) =>
  [...cjkToDigits(s).replace(/(\d)[,.\s\u00a0\u202f](?=\d{3}(?!\d))/g, "$1").matchAll(/\d+/g)].map((m) => Number(m[0]))
const isYear = (n: number) => n >= 1990 && n <= 2100

// A translation may reword and reorder a date (10월 8일 → 8/10), but it must not change a number.
// Amounts and other numbers above 31 must all survive, each one as often as in the Korean. A year may be
// dropped from a date. Day and month numbers only need to appear somewhere, since "13~15일" can become "13-15/10".
export function keepsNumbers({ korean, translated }: { korean: string; translated: string }): boolean {
  const out = numbers(translated)
  const small = new Set(out.filter((n) => n <= 31))
  const large = out.filter((n) => n > 31)
  // "1인 18,500원" turns into "18,500 KRW per person", so a lone 1 before 인/명 is wording, not data.
  return numbers(korean.replace(/(?<!\d)1\s*[인명]/g, "")).every((n) => {
    if (n <= 31) return small.has(n)
    const at = large.indexOf(n)
    if (at < 0) return isYear(n)
    large.splice(at, 1)
    return true
  })
}

// Per string: the translation, or the Korean when the translation is empty or lost a number.
export type Translated = { words: Words; keptKorean: number }

export function guardTranslation({ korean, flat }: { korean: Words; flat: string[] }): Translated {
  const source = flatten(korean)
  let keptKorean = 0
  const safe = source.map((k, i) => {
    const t = flat[i]?.trim() ?? ""
    if (!k.trim()) return k
    if (!t || !keepsNumbers({ korean: k, translated: t })) {
      keptKorean++
      return k
    }
    return t
  })
  return { words: unflatten({ like: korean, flat: safe }), keptKorean }
}
