// Date checks of verify.ts and the reply text. Made-up notices only.
// Put this file in test/ and run: npx tsx --test test/verify.test.mts
import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"
import { SavedNoticeSchema } from "../src/lib/board"
import { draftReply } from "../src/lib/reply"
import raw from "../src/lib/samples-read.json"
import { datesIn, plainSummary, verify } from "../src/lib/verify"

const base = {
  title: "안내", noticeDate: "2027-04-01", summary: "",
  reply: { needed: false, deadline: null, method: null, evidence: null },
  payments: [], paymentWindow: { start: null, end: null, method: null, evidence: null },
  items: [], events: [], choices: [], transcript: null,
}
const run = (sourceText: string, part: object) =>
  verify({ extracted: { ...base, ...part } as never, sourceText: `${sourceText}\n2027. 4. 1.`, readAs: "paste" })
const pay = (line: string, start: string, end: string | null) =>
  run(line, { paymentWindow: { start, end, method: null, evidence: line } }).paymentWindow.check.status
const event = (line: string, start: string, end: string | null) =>
  run(line, { events: [{ label: "행사", start, end, evidence: line }] }).events[0].check.status

const PAY = "납부 기간: 2027. 4. 13.(화) ~ 4. 15.(목)"
const EVENT = "바자회 기간: 2027. 4. 20.(화) ~ 4. 23.(금)"

test("payment window: a wrong end date is flagged", () => assert.equal(pay(PAY, "2027-04-13", "2027-04-25"), "warn"))
test("payment window: the printed end date passes", () => assert.equal(pay(PAY, "2027-04-13", "2027-04-15"), "ok"))
test("event: a wrong end month is flagged", () => assert.equal(event(EVENT, "2027-04-20", "2027-05-23"), "warn"))
test("event: the printed end date passes", () => assert.equal(event(EVENT, "2027-04-20", "2027-04-23"), "ok"))
test("event: no end date passes", () => assert.equal(event("운동회: 2027. 4. 20.(화)", "2027-04-20", null), "ok"))
test("event: a one-day event with end = start passes", () => assert.equal(event("운동회: 2027. 4. 20.(화)", "2027-04-20", "2027-04-20"), "ok"))

// The end of a range is often printed short. Each of these is correct and must not be flagged.
for (const [line, start, end] of [
  ["기간: 2027. 4. 20. ~ 4. 24.", "2027-04-20", "2027-04-24"],
  ["기간: 2027. 4. 20.(화)~23.(금)", "2027-04-20", "2027-04-23"],
  ["기간: 4월 20일(화)~23일(금)", "2027-04-20", "2027-04-23"],
  ["기간: 2027. 12. 30.(목) ~ 2028. 1. 3.(월)", "2027-12-30", "2028-01-03"],
] as const) {
  test(`range end is read: ${line}`, () => assert.equal(event(line, start, end), "ok"))
  test(`range end is checked: ${line}`, () => {
    const wrong = end.slice(0, 8) + String(Number(end.slice(8)) + 4).padStart(2, "0")
    assert.equal(event(line, start, wrong), "warn")
  })
}

// A count of days is not a date.
for (const s of ["급식비: 4월 20일분 총 96,000원", "급식비 4월 20일치", "방학 중 4월 20일간 운영", "4,800원 × 4월 20일 × 1인"])
  test(`not a date: ${s}`, () => assert.deepEqual(datesIn(s), []))
test("a real date next to other words is still read", () => {
  assert.equal(datesIn("4월 20일까지 제출").length, 1)
  assert.equal(datesIn("4월 20일 급식은 없습니다").length, 1)
})

test("reply: a one-day payment is written once", () => {
  const line = "출금일: 2027. 4. 12.(월) 18,500원"
  const analysis = run(line, {
    payments: [{ label: "체험비", amountKrw: 18500, evidence: line }],
    paymentWindow: { start: "2027-04-12", end: "2027-04-12", method: null, evidence: line },
  })
  const text = draftReply({ analysis, child: "", choice: "", note: "" })
  assert.ok(!text.includes("4월 12일~4월 12일"), text)
  assert.ok(text.includes("4월 12일 납부일에"), text)
})

test("the built-in samples keep their warning counts", () => {
  const samples = z.array(SavedNoticeSchema).parse(raw)
  assert.ok(samples.length > 0)
  for (const s of samples) {
    const again = verify({ extracted: s.analysis.extracted, sourceText: s.analysis.sourceText, readAs: "paste" })
    assert.equal(again.warnings, s.analysis.warnings, again.sourceText.slice(0, 40))
  }
})

test("summary: a bare day with 까지 is dropped, plain words stay", () => {
  assert.equal(plainSummary("알뜰시장이 29일까지 운영됩니다. 많은 참여 바랍니다."), "많은 참여 바랍니다.")
  assert.equal(plainSummary("방학 중 3일간 운영합니다."), "방학 중 3일간 운영합니다.")
})
