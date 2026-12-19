import type { Analysis } from "./types"

const md = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number)
  return `${m}월 ${d}일`
}

// A reply the parent can paste into e알리미 or copy onto the paper slip.
// Built from checked fields only, so it never says something the notice did not.
export function draftReply({ analysis, child, choice, note }: { analysis: Analysis; child: string; choice: string; note: string }): string {
  const who = child.trim() ? `${child.trim()} 학부모입니다` : "학부모입니다"
  const lines = [`안녕하세요, 선생님. ${who}.`, `「${analysis.extracted.title}」 안내 잘 받았습니다.`]
  if (choice) lines.push(`${choice}(으)로 회신드립니다.`)
  const pw = analysis.paymentWindow
  if (analysis.payments.length > 0 && pw.start)
    lines.push(pw.end && pw.end !== pw.start ? `비용은 ${md(pw.start)}~${md(pw.end)} 납부 기간에 맞춰 준비하겠습니다.` : `비용은 ${md(pw.start)} 납부일에 맞춰 준비하겠습니다.`)
  if (note.trim()) lines.push(note.trim())
  lines.push("감사합니다.")
  return lines.join("\n")
}

export type CalEvent = { title: string; date: string; endDate: string | null }

const ymd = (iso: string) => iso.replaceAll("-", "")
const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n")

// The same to-do gets the same id in every export, so importing again updates the calendar entry
// instead of adding a second one.
const uidOf = (e: CalEvent) => {
  let h = 5381
  for (const ch of `${e.date}|${e.title}`) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0
  return `${ymd(e.date)}-${h.toString(36)}@gatong`
}

export function toIcs(events: CalEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z"
  const body = events.flatMap((e) => [
    "BEGIN:VEVENT",
    `UID:${uidOf(e)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(e.date)}`,
    `DTEND;VALUE=DATE:${ymd(nextDay(e.endDate ?? e.date))}`,
    `SUMMARY:${esc(e.title)}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(e.title)}`,
    "END:VALARM",
    "END:VEVENT",
  ])
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//gatong//KO", "CALSCALE:GREGORIAN", ...body, "END:VCALENDAR"].join("\r\n")
}
