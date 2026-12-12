import type { Analysis, Check, Extracted } from "./types"

// Code-side checks. The model proposes; this file reads the notice again and decides
// whether each date and amount is actually printed there.

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const

const squash = (s: string) => s.replace(/[\s·․ㆍ]/g, "")

export function evidenceFound({ evidence, source }: { evidence: string; source: string }): boolean {
  const e = squash(evidence)
  if (e.length === 0) return false
  const s = squash(source)
  if (s.includes(e)) return true
  // Allow small edits: every 12-char window of the evidence must appear in the source.
  if (e.length < 12) return false
  let hits = 0
  let total = 0
  for (let i = 0; i + 12 <= e.length; i += 6) {
    total++
    if (s.includes(e.slice(i, i + 12))) hits++
  }
  return hits / total >= 0.8
}

export function amountsIn(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(/\d{1,3}(?:[,.]\d{3})+(?!\d)|\d+/g)) out.push(Number(m[0].replace(/[,.]/g, "")))
  return out
}

// weekday is 0 (일) to 6 (토), as printed next to the date.
type DateMention = { year: number | null; month: number; day: number; weekday: number | null }

export function datesIn(text: string): DateMention[] {
  const out: DateMention[] = []
  const wd = (s: string | undefined) => {
    const i = s ? (WEEKDAYS as readonly string[]).indexOf(s) : -1
    return i >= 0 ? i : null
  }
  // 2026.10.16.(금) / 2026-10-16 / 2026. 10. 16
  for (const m of text.matchAll(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?\.?\s*(?:\(\s*([일월화수목금토])\s*\))?/g))
    out.push({ year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), weekday: wd(m[4]) })
  // 10월 16일(금)
  for (const m of text.matchAll(/(?<!\d[.\-/년]\s*)(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(?:\(\s*([일월화수목금토])\s*\))?/g))
    out.push({ year: null, month: Number(m[1]), day: Number(m[2]), weekday: wd(m[3]) })
  // 10.16.(금) or 10/16(금) without a year
  for (const m of text.matchAll(/(?<![\d.])(\d{1,2})\s*[./]\s*(\d{1,2})\.?\s*\(\s*([일월화수목금토])\s*\)/g))
    out.push({ year: null, month: Number(m[1]), day: Number(m[2]), weekday: wd(m[3]) })
  return out.filter((d) => d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= 31)
}

const weekdayOf = ({ year, month, day }: { year: number; month: number; day: number }) => new Date(Date.UTC(year, month - 1, day)).getUTCDay()

export function checkDate({ iso, evidence, source }: { iso: string; evidence: string | null; source: string }): Check {
  const [year, month, day] = iso.split("-").map(Number)
  const where = evidence && evidenceFound({ evidence, source }) ? evidence : source
  const hits = datesIn(where).filter((d) => d.month === month && d.day === day)
  if (hits.length === 0) return { status: "warn", reason: "date-missing", month, day }
  const printedYear = hits.flatMap((d) => (d.year !== null && d.year !== year ? [d.year] : []))[0]
  const real = weekdayOf({ year, month, day })
  const printed = hits.flatMap((d) => (d.weekday !== null ? [d.weekday] : []))[0]
  if (printed !== undefined && printed !== real) {
    const fits = [year - 1, year + 1].find((y) => weekdayOf({ year: y, month, day }) === printed)
    return { status: "warn", reason: "weekday-mismatch", printed, real, iso, fitsYear: fits ?? null }
  }
  if (printedYear !== undefined) {
    const printedFits = printed !== undefined && weekdayOf({ year: printedYear, month, day }) === printed
    return { status: "warn", reason: "year-mismatch", printedYear, likelyTypo: !printedFits }
  }
  return { status: "ok", reason: "found", weekday: printed !== undefined ? real : null }
}

export function checkAmount({ amount, evidence, source }: { amount: number; evidence: string; source: string }): Check {
  const inEvidence = evidenceFound({ evidence, source }) && amountsIn(evidence).includes(amount)
  if (inEvidence) {
    const odd = /\d{1,3}\.\d{3}(?!\d)\s*원/.test(evidence)
    return odd ? { status: "ok", reason: "found-dotted" } : { status: "ok", reason: "found", weekday: null }
  }
  if (amountsIn(source).includes(amount)) return { status: "ok", reason: "found-elsewhere" }
  return { status: "warn", reason: "amount-missing", amount }
}

export function verify({ extracted, sourceText, readAs }: { extracted: Extracted; sourceText: string; readAs: Analysis["readAs"] }): Analysis {
  const src = sourceText
  const reply = {
    ...extracted.reply,
    check: extracted.reply.deadline
      ? checkDate({ iso: extracted.reply.deadline, evidence: extracted.reply.evidence, source: src })
      : extracted.reply.needed
        ? ({ status: "warn", reason: "reply-without-deadline" } as const)
        : ({ status: "ok", reason: "nothing-to-check" } as const),
  }
  const payments = extracted.payments.map((p) => ({ ...p, check: checkAmount({ amount: p.amountKrw, evidence: p.evidence, source: src }) }))
  const paymentWindow = {
    ...extracted.paymentWindow,
    check: extracted.paymentWindow.start
      ? checkDate({ iso: extracted.paymentWindow.start, evidence: extracted.paymentWindow.evidence, source: src })
      : ({ status: "ok", reason: "nothing-to-check" } as const),
  }
  const events = extracted.events.map((e) => ({ ...e, check: checkDate({ iso: e.start, evidence: e.evidence, source: src }) }))
  // An item counts only when its own name is printed in the notice; a reworded item ("재료비가 필요한 경우 재료")
  // is flagged. When the model misquotes the line but the name is there, the name becomes the quote.
  const items = extracted.items.map((i) => {
    const named = evidenceFound({ evidence: i.item, source: src })
    const quoted = evidenceFound({ evidence: i.evidence, source: src })
    const check: Check = !named
      ? { status: "warn", reason: "evidence-missing" }
      : quoted
        ? { status: "ok", reason: "found", weekday: null }
        : { status: "ok", reason: "found-elsewhere" }
    return { ...i, evidence: named && !quoted ? i.item : i.evidence, check }
  })
  const all = [reply.check, paymentWindow.check, ...payments.map((p) => p.check), ...events.map((e) => e.check), ...items.map((i) => i.check)]
  return { readAs, sourceText, extracted, reply, payments, paymentWindow, events, items, warnings: all.filter((c) => c.status === "warn").length }
}
