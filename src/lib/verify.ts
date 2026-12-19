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

// Phone and fax numbers (031-711-5197) are digits but never a fee.
const PHONE = /\d{2,4}\s*[-)]\s*\d{3,4}\s*-\s*\d{4}/g

export function amountsIn(text: string): number[] {
  const out: number[] = []
  for (const m of text.replace(PHONE, " ").matchAll(/\d{1,3}(?:[,.]\d{3})+(?!\d)|\d+/g)) out.push(Number(m[0].replace(/[,.]/g, "")))
  return out
}

// weekday is 0 (일) to 6 (토), as printed next to the date.
type DateMention = { year: number | null; month: number; day: number; weekday: number | null }

// A day followed by 분/간/치 or "× 금액" is a count of days ("4월 20일분 총 96,000원"), not a date.
const NOT_COUNT = String.raw`(?!\d)(?!\s*일[분간치])(?!\s*일?\s*[×*])`
const WD = String.raw`\s*(?:\(\s*([일월화수목금토])(?:요일)?\s*\))?`
// "~", the wide tildes ∼ and 〜, or 부터, with an optional start time before it ("20.(화) 10:00 ~ 23.(금)").
const RANGE_SEP = /^(?:\s*\d{1,2}:\d{2})?\s*(?:[~\-–～∼〜]|부터)\s*/
// The end of a range is often printed short: "~ 4. 24.", "~23일(금)", "~23.(금)", "~ 23.", "부터 23일까지".
const END_MONTH_DAY = new RegExp(String.raw`^(\d{1,2})\s*[./월]\s*(\d{1,2})${NOT_COUNT}\s*일?\.?(?!\d)${WD}`)
const END_DAY = new RegExp(String.raw`^(\d{1,2})${NOT_COUNT}\s*(?:일(?![분간치])${WD}|\.(?!\s*\d{1,2}\s*[./])${WD})`)

const valid = (d: DateMention) => d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= 31

export function datesIn(text: string): DateMention[] {
  const found: { date: DateMention; end: number }[] = []
  const wd = (s: string | undefined) => {
    const i = s ? (WEEKDAYS as readonly string[]).indexOf(s) : -1
    return i >= 0 ? i : null
  }
  const add = (m: RegExpMatchArray, date: DateMention) => found.push({ date, end: (m.index ?? 0) + m[0].length })
  // 2026.10.16.(금) / 2026-10-16 / 2026. 10. 16
  for (const m of text.matchAll(new RegExp(String.raw`(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})${NOT_COUNT}\s*일?\.?${WD}`, "g")))
    add(m, { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), weekday: wd(m[4]) })
  // 10월 16일(금)
  for (const m of text.matchAll(new RegExp(String.raw`(?<!\d[.\-/년]\s*)(?<![×*]\s*)(\d{1,2})\s*월\s*(\d{1,2})${NOT_COUNT}\s*일${WD}`, "g")))
    add(m, { year: null, month: Number(m[1]), day: Number(m[2]), weekday: wd(m[3]) })
  // 10.16.(금) or 10/16(금) without a year
  for (const m of text.matchAll(/(?<![\d.])(\d{1,2})\s*[./]\s*(\d{1,2})\.?\s*\(\s*([일월화수목금토])(?:요일)?\s*\)/g))
    add(m, { year: null, month: Number(m[1]), day: Number(m[2]), weekday: wd(m[3]) })
  const ends = found.flatMap(({ date: start, end }) => {
    const sep = text.slice(end).match(RANGE_SEP)
    if (!sep) return []
    const rest = text.slice(end + sep[0].length)
    const md = rest.match(END_MONTH_DAY)
    if (md && Number(md[1]) >= 1 && Number(md[1]) <= 12) {
      const month = Number(md[1])
      const year = start.year === null ? null : month < start.month ? start.year + 1 : start.year
      return [{ year, month, day: Number(md[2]), weekday: wd(md[3]) }]
    }
    const d = rest.match(END_DAY)
    if (!d) return []
    const day = Number(d[1])
    // "12. 30.~2." runs into the next month.
    const next = day < start.day
    const month = next ? (start.month % 12) + 1 : start.month
    const year = start.year === null ? null : next && month === 1 ? start.year + 1 : start.year
    return [{ year, month, day, weekday: wd(d[2] ?? d[3]) }]
  })
  return [...found.map((f) => f.date), ...ends].filter(valid)
}

const weekdayOf = ({ year, month, day }: { year: number; month: number; day: number }) => new Date(Date.UTC(year, month - 1, day)).getUTCDay()

const DAY = 86_400_000
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY

// notice is the notice's own date when it is printed: a suggested year must not put the date
// months before the notice was written, and the nearer year wins.
export function checkDate({ iso, evidence, source, notice = null }: { iso: string; evidence: string | null; source: string; notice?: string | null }): Check {
  const [year, month, day] = iso.split("-").map(Number)
  const where = evidence && evidenceFound({ evidence, source }) ? evidence : source
  const hits = datesIn(where).filter((d) => d.month === month && d.day === day)
  if (hits.length === 0) return { status: "warn", reason: "date-missing", month, day }
  const printedYear = hits.flatMap((d) => (d.year !== null && d.year !== year ? [d.year] : []))[0]
  const real = weekdayOf({ year, month, day })
  const printed = hits.flatMap((d) => (d.weekday !== null ? [d.weekday] : []))[0]
  if (printed !== undefined && printed !== real) {
    const pad = (n: number) => String(n).padStart(2, "0")
    const distance = (y: number) => (notice ? Math.abs(dayNumber(`${y}-${pad(month)}-${pad(day)}`) - dayNumber(notice)) : 0)
    const tooEarly = (y: number) => notice !== null && dayNumber(`${y}-${pad(month)}-${pad(day)}`) < dayNumber(notice) - 60
    const fits = [year - 1, year + 1]
      .filter((y) => weekdayOf({ year: y, month, day }) === printed && !tooEarly(y))
      .sort((a, b) => distance(a) - distance(b))[0]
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

// Only a printed notice date counts: the model may guess one.
function printedNoticeDate({ iso, source }: { iso: string | null; source: string }): string | null {
  if (!iso) return null
  const [year, month, day] = iso.split("-").map(Number)
  return datesIn(source).some((d) => d.year === year && d.month === month && d.day === day) ? iso : null
}

// A period passes only when its end date is printed too: the model can change "4월 15일까지" to 4월 25일.
function withEnd({ check, start, end, evidence, source, notice }: { check: Check; start: string; end: string | null; evidence: string | null; source: string; notice: string | null }): Check {
  if (check.status === "warn" || !end || end === start) return check
  const last = checkDate({ iso: end, evidence, source, notice })
  return last.status === "warn" ? last : check
}

// A check that passed can still fail against the notice date or its own start date.
function inOrder({ check, iso, notice, start = null }: { check: Check; iso: string | null; notice: string | null; start?: string | null }): Check {
  if (check.status === "warn" || !iso) return check
  if (start && iso < start) return { status: "warn", reason: "end-before-start" }
  if (notice && iso < notice) return { status: "warn", reason: "before-notice", notice }
  return check
}

// The summary is the one free-text field no check reads, so it may not carry a date or a fee: the model
// can repeat a wrong year from the notice there with no ⚠. Dates and amounts are cut out with the particle
// after them ("4월 7일까지 회신" → "회신"); a sentence that still has one is dropped. The cards show them, checked.
const D = String.raw`(?:20\d{2}\s*[.\-/년]\s*)?\d{1,2}\s*(?:월\s*\d{1,2}\s*일|[./]\s*\d{1,2}\.?)\s*(?:\(\s*[일월화수목금토](?:요일)?\s*\))?`
const CUT = new RegExp(String.raw`(?:${D})(?:\s*[~\-–]\s*(?:${D}))?\s*(?:까지|부터|에는|에서|에|,)?\s*|\d{1,3}(?:[,.]\d{3})+\s*원\s*(?:을|이|은)?\s*|\d+\s*원\s*(?:을|이|은)?\s*`, "g")
const DATE_OR_MONEY = /20\d{2}\s*[.\-/년]\s*\d|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*[./]\s*\d{1,2}\s*\(|\d{1,2}\s*일\s*(?:까지|부터|\(\s*[일월화수목금토])|\d\s*원/

export function plainSummary(summary: string): string {
  return summary
    // A period after a digit is part of a date (2026. 4. 12.), not the end of a sentence.
    .split(/(?<=[^\d\s][.!?。])\s+|\n+/)
    .map((s) => s.replace(CUT, "").replace(/\s{2,}/g, " ").trim())
    .filter((s) => s !== "" && !DATE_OR_MONEY.test(s))
    .join(" ")
    .trim()
}

export function verify({ extracted, sourceText, readAs }: { extracted: Extracted; sourceText: string; readAs: Analysis["readAs"] }): Analysis {
  const src = sourceText
  const notice = printedNoticeDate({ iso: extracted.noticeDate, source: src })
  const reply = {
    ...extracted.reply,
    check: extracted.reply.deadline
      ? inOrder({ check: checkDate({ iso: extracted.reply.deadline, evidence: extracted.reply.evidence, source: src, notice }), iso: extracted.reply.deadline, notice })
      : extracted.reply.needed
        ? ({ status: "warn", reason: "reply-without-deadline" } as const)
        : ({ status: "ok", reason: "nothing-to-check" } as const),
  }
  const payments = extracted.payments.map((p) => ({ ...p, check: checkAmount({ amount: p.amountKrw, evidence: p.evidence, source: src }) }))
  const paymentWindow = {
    ...extracted.paymentWindow,
    check: extracted.paymentWindow.start
      ? inOrder({
          check: withEnd({
            check: inOrder({ check: checkDate({ iso: extracted.paymentWindow.start, evidence: extracted.paymentWindow.evidence, source: src, notice }), iso: extracted.paymentWindow.start, notice }),
            start: extracted.paymentWindow.start,
            end: extracted.paymentWindow.end,
            evidence: extracted.paymentWindow.evidence,
            source: src,
            notice,
          }),
          iso: extracted.paymentWindow.end,
          notice: null,
          start: extracted.paymentWindow.start,
        })
      : ({ status: "ok", reason: "nothing-to-check" } as const),
  }
  // Events can be reported after the fact, so only their own order is checked, not the notice date.
  const events = extracted.events.map((e) => ({
    ...e,
    check: inOrder({
      check: withEnd({ check: checkDate({ iso: e.start, evidence: e.evidence, source: src, notice }), start: e.start, end: e.end, evidence: e.evidence, source: src, notice }),
      iso: e.end,
      notice: null,
      start: e.start,
    }),
  }))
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
  return { readAs, sourceText, extracted: { ...extracted, summary: plainSummary(extracted.summary) }, reply, payments, paymentWindow, events, items, warnings: all.filter((c) => c.status === "warn").length }
}
