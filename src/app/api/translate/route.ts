import { NextResponse } from "next/server"
import { z } from "zod"
import { LANGS } from "@/lib/i18n"
import { allow, clientIp } from "@/lib/limit"
import { translateWords } from "@/lib/translate"
import { flatten, WordsSchema } from "@/lib/words"

export const runtime = "nodejs"
export const maxDuration = 30

const BodySchema = z.object({ lang: z.enum(LANGS).exclude(["ko"]), words: WordsSchema })
const MAX_CHARS = 6000
const MAX_STRINGS = 80

const fail = (status: number, message: string) => NextResponse.json({ error: message }, { status })

export async function POST(req: Request) {
  const body = BodySchema.safeParse(await req.json().catch(() => null))
  if (!body.success) return fail(400, "bad request")
  const flat = flatten(body.data.words)
  if (flat.length > MAX_STRINGS || flat.join("").length > MAX_CHARS) return fail(413, "too long")
  if (!allow({ ip: clientIp(req) })) return fail(429, "daily demo limit reached")
  try {
    return NextResponse.json(await translateWords(body.data))
  } catch (e) {
    console.error(JSON.stringify({ event: "translate_failed", lang: body.data.lang, message: e instanceof Error ? e.message : String(e) }))
    return fail(502, "translation failed")
  }
}
