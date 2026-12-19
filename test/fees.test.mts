// Which amounts count as a fee. No model call.
import assert from "node:assert/strict"
import { test } from "node:test"
import { feesOnly } from "../src/lib/extract"

const none = { start: null, end: null, method: null, evidence: null }
const window = { start: "2027-04-01", end: null, method: null, evidence: "4월 1일" }
const money = (kind: "fee" | "prize" | "support" | "income-limit" | "settled", amountKrw: number) => ({ kind, amountKrw, label: "", evidence: "" })
const run = (payments: ReturnType<typeof money>[]) => {
  const { payments: kept, paymentWindow } = feesOnly({ payments, paymentWindow: window })
  return { kept: kept.map((p) => p.amountKrw), start: paymentWindow.start }
}

test("prizes, support money, income limits and settled costs are dropped with their date", () => {
  for (const kind of ["prize", "support", "income-limit", "settled"] as const) assert.deepEqual(run([money(kind, 500000)]), { kept: [], start: none.start })
})
test("a fee next to support money stays, with its payment date", () => {
  assert.deepEqual(run([money("support", 60000), money("fee", 32000)]), { kept: [32000], start: "2027-04-01" })
})
test("no printed amount or only free items: the payment date stays", () => {
  assert.deepEqual(run([]), { kept: [], start: "2027-04-01" })
  assert.deepEqual(run([money("fee", 0)]), { kept: [], start: "2027-04-01" })
})
test("the same fee read twice is kept once, and the kind is not passed on", () => {
  assert.deepEqual(run([money("fee", 27800), money("fee", 27800)]).kept, [27800])
  assert.equal("kind" in feesOnly({ payments: [money("fee", 1000)], paymentWindow: none }).payments[0], false)
})
