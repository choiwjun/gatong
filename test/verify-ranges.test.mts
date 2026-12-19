// More ways Korean notices print the end of a period. Made-up lines only.
// Put this file in test/ next to verify.test.mts; npm test runs both.
import assert from "node:assert/strict"
import { test } from "node:test"
import { datesIn, verify } from "../src/lib/verify"

const base = {
  title: "안내", noticeDate: "2027-04-01", summary: "",
  reply: { needed: false, deadline: null, method: null, evidence: null },
  payments: [], paymentWindow: { start: null, end: null, method: null, evidence: null },
  items: [], choices: [], transcript: null,
}
const event = (line: string, end: string) =>
  verify({
    extracted: { ...base, events: [{ label: "행사", start: "2027-04-20", end, evidence: line }] } as never,
    sourceText: `${line}\n2027. 4. 1.`, readAs: "paste",
  }).events[0].check.status

for (const line of [
  "알뜰시장: 4월 20일(화)부터 23일(금)까지 운영",
  "알뜰시장: 4월 20일부터 23일까지 운영",
  "알뜰시장: 4월 20일 ∼ 23일",
  "알뜰시장: 4월 20일(화) 〜 23일(금)",
  "알뜰시장: 2027. 4. 20.(화) 10:00 ~ 23.(금) 17:00",
  "알뜰시장: 2027. 4. 20. ~ 23.",
]) {
  test(`correct end passes: ${line}`, () => assert.equal(event(line, "2027-04-23"), "ok"))
  test(`wrong end is flagged: ${line}`, () => assert.equal(event(line, "2027-04-27"), "warn"))
}

// What follows the start date is not always an end date.
for (const line of ["4월 20일(화) 10:00 ~ 12:00", "4월 20일(화) 1~2교시", "4월 20일(화) ~ 3명씩 입장", "4월 20일(화)부터 3일간"])
  test(`one date only: ${line}`, () => assert.deepEqual(datesIn(line).map((d) => [d.month, d.day]), [[4, 20]]))
