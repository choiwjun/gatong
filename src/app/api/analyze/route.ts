import { NextResponse } from "next/server"
import { extractNotice, transcribe, type NoticeInput } from "@/lib/extract"
import { verify } from "@/lib/verify"
import { noticeFromFile } from "@/lib/file-input"
import { allow, clientIp } from "@/lib/limit"
import { MAX_FILE_BYTES, type Analysis, type ErrorCode } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_TEXT = 20_000

const MIN_TEXT = 30

const fail = (status: number, error: ErrorCode) => NextResponse.json({ error }, { status })

export async function POST(req: Request) {
  const ip = clientIp(req)
  const form = await req.formData().catch(() => null)
  if (!form) return fail(400, "bad-request")

  const text = form.get("text")
  const fileB64 = form.get("fileB64")
  const mime = form.get("mime")
  let input: NoticeInput
  let readAs: Analysis["readAs"] = "paste"
  if (typeof text === "string" && text.trim()) {
    if (text.length > MAX_TEXT) return fail(413, "text-too-long")
    // A few words are not a notice; the model would invent one around them.
    if (text.trim().length < MIN_TEXT) return fail(400, "too-short")
    input = { kind: "text", text }
  } else if (typeof fileB64 === "string" && fileB64 && typeof mime === "string") {
    const bytes = new Uint8Array(Buffer.from(fileB64, "base64"))
    if (bytes.length > MAX_FILE_BYTES) return fail(413, "file-too-big")
    const read = await noticeFromFile({ bytes, mime })
    if (read.kind === "locked") return fail(415, "locked")
    if (read.kind === "unsupported") return fail(415, "unsupported")
    if (read.input.kind === "text" && read.input.text.length > MAX_TEXT) return fail(413, "text-too-long")
    input = read.input
    readAs = read.format
  } else return fail(400, "bad-request")

  // A photo or scan takes three model calls: two readings of the text at once, then the extraction.
  if (!allow({ ip, cost: input.kind === "text" ? 1 : 3 })) return fail(429, "daily-limit")

  try {
    const sourceText = input.kind === "text" ? input.text : await transcribe(input)
    if (sourceText.length < 20) return fail(422, "unreadable-photo")
    const extracted = await extractNotice({ text: sourceText })
    return NextResponse.json(verify({ extracted, sourceText, readAs }))
  } catch (e) {
    console.error(JSON.stringify({ event: "analyze_failed", kind: input.kind, message: e instanceof Error ? e.message : String(e) }))
    return fail(502, "server")
  }
}
