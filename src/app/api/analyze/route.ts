import { NextResponse } from "next/server"
import { extractNotice, type NoticeInput } from "@/lib/extract"
import { verify } from "@/lib/verify"
import { noticeFromFile } from "@/lib/file-input"
import { allow, clientIp } from "@/lib/limit"
import type { Analysis } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_FILE = 3_500_000
const MAX_TEXT = 20_000

const fail = (status: number, message: string) => NextResponse.json({ error: message }, { status })

export async function POST(req: Request) {
  const ip = clientIp(req)
  const form = await req.formData().catch(() => null)
  if (!form) return fail(400, "요청을 읽지 못했어요.")

  const text = form.get("text")
  const fileB64 = form.get("fileB64")
  const mime = form.get("mime")
  let input: NoticeInput
  let readAs: Analysis["readAs"] = "paste"
  if (typeof text === "string" && text.trim()) {
    if (text.length > MAX_TEXT) return fail(413, "글이 너무 길어요. 통신문 한 장 분량만 붙여 주세요.")
    input = { kind: "text", text }
  } else if (typeof fileB64 === "string" && fileB64 && typeof mime === "string") {
    const bytes = new Uint8Array(Buffer.from(fileB64, "base64"))
    if (bytes.length > MAX_FILE) return fail(413, "파일이 3.5MB보다 커요. 사진을 조금 작게 찍어 주세요.")
    const read = await noticeFromFile({ bytes, mime })
    if (read.kind === "locked") return fail(415, "암호가 걸렸거나 배포용으로 잠긴 한글 파일이에요. 화면을 찍어서 사진으로 올려 주세요.")
    if (read.kind === "unsupported") return fail(415, "사진(JPG·PNG), PDF, 한글(HWP·HWPX) 파일만 읽을 수 있어요.")
    if (read.input.kind === "text" && read.input.text.length > MAX_TEXT) return fail(413, "통신문이 너무 길어요. 한 장 분량만 올려 주세요.")
    input = read.input
    readAs = read.format
  } else return fail(400, "통신문 글이나 사진을 넣어 주세요.")

  if (!allow({ ip })) return fail(429, "오늘 데모 사용량이 다 찼어요. 내일 다시 써 주세요.")

  try {
    const extracted = await extractNotice(input)
    const sourceText = input.kind === "text" ? input.text : (extracted.transcript ?? "")
    return NextResponse.json(verify({ extracted, sourceText, readAs }))
  } catch (e) {
    console.error(JSON.stringify({ event: "analyze_failed", kind: input.kind, message: e instanceof Error ? e.message : String(e) }))
    return fail(502, "통신문을 읽다가 문제가 생겼어요. 잠시 후 다시 해 주세요.")
  }
}
