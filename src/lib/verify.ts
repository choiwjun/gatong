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

type DateMention = { year: number | null; month: number; day: number; weekday: string | null }

export function datesIn(text: string): DateMention[] {
  const out: DateMention[] = []
  const wd = (s: string | undefined) => (s && (WEEKDAYS as readonly string[]).includes(s) ? s : null)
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

const weekdayOf = ({ year, month, day }: { year: number; month: number; day: number }) =>
  WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]

export function checkDate({ iso, evidence, source }: { iso: string; evidence: string | null; source: string }): Check {
  const [year, month, day] = iso.split("-").map(Number)
  const where = evidence && evidenceFound({ evidence, source }) ? evidence : source
  const hits = datesIn(where).filter((d) => d.month === month && d.day === day)
  if (hits.length === 0) return { status: "warn", note: `통신문에서 ${month}월 ${day}일을 찾지 못했어요. 원문을 확인해 주세요.` }
  const wrongYear = hits.find((d) => d.year !== null && d.year !== year)
  const real = weekdayOf({ year, month, day })
  const withDay = hits.find((d) => d.weekday !== null)
  if (withDay && withDay.weekday !== real) {
    const fits = [year - 1, year + 1].find((y) => weekdayOf({ year: y, month, day }) === withDay.weekday)
    return { status: "warn", note: `통신문에는 (${withDay.weekday})요일로 적혀 있는데 ${year}년 ${month}월 ${day}일은 ${real}요일이에요.${fits ? ` ${fits}년이라면 맞아요.` : ""}` }
  }
  if (wrongYear) {
    const printedFits = withDay && weekdayOf({ year: wrongYear.year!, month, day }) === withDay.weekday
    return { status: "warn", note: `통신문에는 ${wrongYear.year}년으로 인쇄돼 있어요.${printedFits ? "" : " 요일과 작성일로 보면 오타일 수 있어요."}` }
  }
  return { status: "ok", note: withDay ? `원문에서 확인 (${real}요일까지 일치)` : "원문에서 확인" }
}

export function checkAmount({ amount, evidence, source }: { amount: number; evidence: string; source: string }): Check {
  const inEvidence = evidenceFound({ evidence, source }) && amountsIn(evidence).includes(amount)
  if (inEvidence) {
    const odd = /\d{1,3}\.\d{3}(?!\d)\s*원/.test(evidence)
    return { status: "ok", note: odd ? "원문에서 확인 (쉼표 대신 마침표로 적힌 금액)" : "원문에서 확인" }
  }
  if (amountsIn(source).includes(amount)) return { status: "ok", note: "원문 다른 곳에서 확인" }
  return { status: "warn", note: `통신문에서 ${amount.toLocaleString("ko-KR")}원을 찾지 못했어요.` }
}

const evidenceCheck = ({ evidence, source }: { evidence: string; source: string }): Check =>
  evidenceFound({ evidence, source }) ? { status: "ok", note: "원문에서 확인" } : { status: "warn", note: "근거 문장을 원문에서 찾지 못했어요." }

export function verify({ extracted, sourceText, source }: { extracted: Extracted; sourceText: string; source: Analysis["source"] }): Analysis {
  const src = sourceText
  const reply = {
    ...extracted.reply,
    check: extracted.reply.deadline
      ? checkDate({ iso: extracted.reply.deadline, evidence: extracted.reply.evidence, source: src })
      : extracted.reply.needed
        ? ({ status: "warn", note: "회신은 필요한데 마감일이 적혀 있지 않아요. 담임 선생님께 확인해 보세요." } as const)
        : ({ status: "ok", note: "회신할 것 없음" } as const),
  }
  const payments = extracted.payments.map((p) => ({ ...p, check: checkAmount({ amount: p.amountKrw, evidence: p.evidence, source: src }) }))
  const paymentWindow = {
    ...extracted.paymentWindow,
    check: extracted.paymentWindow.start
      ? checkDate({ iso: extracted.paymentWindow.start, evidence: extracted.paymentWindow.evidence, source: src })
      : ({ status: "ok", note: "납부 기간 없음" } as const),
  }
  const events = extracted.events.map((e) => ({ ...e, check: checkDate({ iso: e.start, evidence: e.evidence, source: src }) }))
  const items = extracted.items.map((i) => ({ ...i, check: evidenceCheck({ evidence: i.evidence, source: src }) }))
  const all = [reply.check, paymentWindow.check, ...payments.map((p) => p.check), ...events.map((e) => e.check), ...items.map((i) => i.check)]
  return { source, extracted, reply, payments, paymentWindow, events, items, warnings: all.filter((c) => c.status === "warn").length }
}
