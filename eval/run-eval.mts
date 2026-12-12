// Scores the extractor against the hand-made answer key.
// Usage: npx tsx eval/run-eval.mts <notices-dir> <answers.csv> [out.json] [--files]
// --files sends the original file (photo, PDF or 한글 HWP/HWPX) through the app's upload path instead of the text.
// The notice texts are public school-homepage documents and are NOT in this repo;
// eval/sources.csv lists where each one came from.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { extractNotice, MODEL_ID, transcribe } from "../src/lib/extract"
import { noticeFromFile } from "../src/lib/file-input"
import { verify } from "../src/lib/verify"

const args = process.argv.slice(2)
const fileMode = args.includes("--files")
const [noticesDir, answersPath, outPath = "eval/results.json"] = args.filter((x) => x !== "--files")
if (!noticesDir || !answersPath) throw new Error("usage: run-eval.mts <notices-dir> <answers.csv> [out.json]")

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ",") { row.push(cell); cell = "" }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = "" }
    else if (c !== "\r") cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head, ...body] = rows
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])))
}

// 한글 files are recognised by their bytes, so their type is left empty as many browsers send it.
const MIME = { jpg: "image/jpeg", png: "image/png", pdf: "application/pdf", hwp: "", hwpx: "" } as const
function originalFile(id: string): { bytes: Uint8Array; mime: string } | null {
  for (const [ext, mime] of Object.entries(MIME)) {
    const path = join(noticesDir, `${id}.${ext}`)
    if (existsSync(path)) return { bytes: new Uint8Array(readFileSync(path)), mime }
  }
  return null
}

const answers = parseCsv(readFileSync(answersPath, "utf8")).filter((a) => !fileMode || originalFile(a.id))
const setOf = (s: string) => new Set(s.split("|").map((x) => x.trim()).filter(Boolean))
const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x))

type Row = { id: string; ok: Record<string, boolean>; expected: Record<string, string>; got: Record<string, string>; warnings: number; ms: number; error?: string }

async function scoreOne(a: Record<string, string>): Promise<Row> {
  const text = readFileSync(join(noticesDir, `${a.id}.txt`), "utf8")
  const t0 = Date.now()
  try {
    // File mode goes through the same path as an upload to the app.
    const file = fileMode ? originalFile(a.id) : null
    const read = file ? await noticeFromFile(file) : null
    if (read && read.kind !== "ok") throw new Error(`file not read: ${read.kind}`)
    const input = read ? read.input : { kind: "text" as const, text }
    const sourceText = input.kind === "text" ? input.text : await transcribe(input)
    const ex = await extractNotice({ text: sourceText })
    const an = verify({ extracted: ex, sourceText, readAs: read ? read.format : "paste" })
    if (read) readAs[a.id] = read.format
    const got = {
      reply_needed: ex.reply.needed ? "Y" : "N",
      reply_deadline: ex.reply.deadline ?? "",
      amount_krw: ex.payments.map((p) => String(p.amountKrw)).join("|"),
      payment_date: ex.paymentWindow.start ?? "",
    }
    const expected = { reply_needed: a.reply_needed, reply_deadline: a.reply_deadline, amount_krw: a.amount_krw, payment_date: a.payment_date }
    const ok = {
      reply_needed: got.reply_needed === expected.reply_needed,
      reply_deadline: got.reply_deadline === expected.reply_deadline,
      amount_krw: sameSet(setOf(got.amount_krw), setOf(expected.amount_krw)),
      payment_date: got.payment_date === expected.payment_date,
    }
    return { id: a.id, ok, expected, got, warnings: an.warnings, ms: Date.now() - t0 }
  } catch (e) {
    return { id: a.id, ok: {}, expected: {}, got: {}, warnings: 0, ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) }
  }
}

const readAs: Record<string, string> = {}
const rows: Row[] = []
const queue = [...answers]
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let a = queue.shift(); a; a = queue.shift()) {
      const r = await scoreOne(a)
      rows.push(r)
      process.stderr.write(`${r.id} ${r.error ? "ERROR " + r.error : Object.values(r.ok).map((v) => (v ? "o" : "x")).join("")} ${r.ms}ms\n`)
    }
  }),
)
rows.sort((x, y) => x.id.localeCompare(y.id))
const fields = ["reply_needed", "reply_deadline", "amount_krw", "payment_date"] as const
const summary = Object.fromEntries(fields.map((f) => [f, `${rows.filter((r) => r.ok[f]).length}/${rows.length}`]))
const report = { model: MODEL_ID, input: fileMode ? "file" : "text", fileReadAs: fileMode ? readAs : undefined, date: new Date().toISOString().slice(0, 10), notices: rows.length, summary, rows }
writeFileSync(outPath, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ model: MODEL_ID, summary, errors: rows.filter((r) => r.error).length }, null, 2))
