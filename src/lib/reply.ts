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
  if (analysis.payments.length > 0 && pw.start) lines.push(`비용은 ${md(pw.start)}${pw.end ? `~${md(pw.end)}` : ""} 납부 기간에 맞춰 준비하겠습니다.`)
  if (note.trim()) lines.push(note.trim())
  lines.push("감사합니다.")
  return lines.join("\n")
}

type CalEvent = { title: string; date: string; endDate?: string | null }

export function calendarEvents(a: Analysis): CalEvent[] {
  const t = a.extracted.title
  const out: CalEvent[] = []
  if (a.reply.needed && a.reply.deadline) out.push({ title: `회신 마감: ${t}`, date: a.reply.deadline })
  if (a.paymentWindow.start) out.push({ title: `납부: ${t}`, date: a.paymentWindow.start, endDate: a.paymentWindow.end })
  for (const e of a.events) out.push({ title: `${e.label}: ${t}`, date: e.start, endDate: e.end })
  return out
}

const ymd = (iso: string) => iso.replaceAll("-", "")
const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n")

export function toIcs(events: CalEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z"
  const body = events.flatMap((e, i) => [
    "BEGIN:VEVENT",
    `UID:${stamp}-${i}@gatong`,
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
