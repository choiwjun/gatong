import { ConverseCommand, type ContentBlock, type DocumentFormat, type ImageFormat } from "@aws-sdk/client-bedrock-runtime"
import type { DocumentType } from "@smithy/types"
import { z } from "zod"
import { bedrock, MODEL_ID } from "./bedrock"
import { ExtractedSchema, type Extracted } from "./types"

export { MODEL_ID }

const PROMPT = `너는 한국 학교 가정통신문을 읽고 학부모가 해야 할 일만 뽑는 도우미다.
규칙:
- 통신문에 적힌 사실만 쓴다. 추측하지 않는다. 없으면 null 또는 빈 배열.
- evidence에는 근거 문장을 통신문에서 글자 그대로 짧게(80자 이내) 복사한다. 고쳐 쓰지 않는다.
- 날짜는 YYYY-MM-DD. 연도가 없으면 통신문 작성일의 연도를 쓴다.
- reply.needed: 가정에서 회신서·신청서·동의서·설문 등 무언가를 제출(종이 또는 앱·e알리미·홈페이지)해야 하면 true.
  학부모가 링크나 QR로 참여하는 설문·만족도 조사도 마감일이 없어도 true다.
- 돈만 내면 되고(스쿨뱅킹 출금·입금) 따로 제출할 서류·신청이 없으면 reply.needed는 false다. 납부 기한은 회신 마감이 아니다.
- reply.deadline: 제출 마감일. 기간이면 마지막 날. 마감일이 날짜로 적혀 있지 않으면("빠른 시일 내" 등) null. 행사 날짜를 마감일로 쓰지 않는다.
- payments: 학부모가 앞으로 낼 돈만. 학생 1명이 내는 금액. 선택에 따라 다르면 선택지마다 하나씩. 학교 전체 예산·지원금·단가 합계는 넣지 않는다. 1식 단가처럼 학생 총액이 아니면 label에 그렇게 쓴다. 무료이거나 금액이 적혀 있지 않으면 payments는 빈 배열. 0원은 넣지 않는다.
  kind에는 그 금액이 무엇인지 고른다. 학부모가 앞으로 낼 돈이면 fee, 상금·시상금이면 prize, 가정이 받는 지원금·바우처면 support, 소득 기준이면 income-limit, 끝난 행사의 정산·집행·환불이면 settled.
- paymentWindow: 학부모가 돈을 내는 납부(출금·입금) 기간. start는 첫날. 금액이 적혀 있지 않아도 출금·인출·납부 날짜가 있으면 적는다. 지원금 신청·지급 기간, 시상일, 행사 날짜는 납부 기간이 아니다.
- items: 학생이 챙겨 가야 할 물건(도시락·옷·학용품 등). 회신서에 적을 내용이나 서류는 넣지 않는다.
  희망 일시·이름·서명·의견처럼 종이에 적어 내는 것은 물건이 아니다.
  준비물이 한 줄에 여러 개 나열돼 있으면 빠짐없이 하나씩 따로 넣는다.
- events: 행사·수업·체험이 열리는 날짜.
- choices: 학부모가 회신서에서 골라야 하는 선택지(예: 참가/불참, 코스).
- summary: 학부모가 무엇을 하면 되는지 한두 문장(예: "상담을 원하면 희망 일시를 적어 회신서를 내면 돼요."). 제목을 되풀이하지 않는다.
  날짜와 금액은 쓰지 않는다(따로 검증해서 보여 준다).
- 사람 이름, 전화번호는 어디에도 쓰지 않는다.`

// The model also says what each amount is. Told only to leave prizes and support money out, it still
// listed them; asked to name the kind, it names it, and the code keeps the fees.
const KINDS = ["fee", "prize", "support", "income-limit", "settled"] as const
const ReadSchema = ExtractedSchema.extend({ payments: z.array(ExtractedSchema.shape.payments.element.extend({ kind: z.enum(KINDS) })) })

// The JSON round trip turns the zod schema object into a plain JSON value, which is what Bedrock takes.
const toolSchema: DocumentType = JSON.parse(JSON.stringify(z.toJSONSchema(ReadSchema, { target: "draft-7" })))

export type NoticeInput =
  | { kind: "text"; text: string }
  | { kind: "image"; bytes: Uint8Array; format: ImageFormat }
  | { kind: "document"; bytes: Uint8Array; format: DocumentFormat }

function callModel(content: ContentBlock[]) {
  return bedrock.send(
    new ConverseCommand({
      modelId: MODEL_ID,
      system: [{ text: PROMPT }],
      messages: [{ role: "user", content }],
      inferenceConfig: { maxTokens: 4000, temperature: 0 },
      toolConfig: {
        tools: [{ toolSpec: { name: "record_notice", description: "통신문에서 뽑은 내용을 기록한다", inputSchema: { json: toolSchema } } }],
        toolChoice: { tool: { name: "record_notice" } },
      },
    }),
  )
}

const READ_PROMPT = `You copy the text of a Korean school notice from a photo or scanned page.
Write every line exactly as printed, top to bottom, tables row by row with cells separated by " | ".
Delete phone numbers. Write only the notice's text: no notes, no headings of your own, no translation.`

// Some scans make the model loop on a table cell or two until it runs out of tokens. A line that
// repeats one, two or three lines back says nothing new, so it is dropped.
function dropRepeats(text: string): string {
  const kept: string[] = []
  for (const line of text.split("\n")) {
    const t = line.trim()
    if (t !== "" && [1, 2, 3].some((back) => kept.at(-back)?.trim() === t)) continue
    kept.push(line)
  }
  return kept.join("\n").trim()
}

// A notice photo holds far more text than this; less means the reading stopped early.
const MIN_READ = 200

// Photos and scans are read in their own call, with no extraction rules in sight. The extraction then
// runs on that text like on a pasted notice, so the checks and the 📄 view use the text the parent can read,
// and the rules can never be copied into it.
export async function transcribe(input: Exclude<NoticeInput, { kind: "text" }>): Promise<string> {
  const file: ContentBlock =
    input.kind === "image"
      ? { image: { format: input.format, source: { bytes: input.bytes } } }
      : { document: { format: input.format, name: "notice", source: { bytes: input.bytes } } }
  type Reading = { text: string; whole: boolean }
  const read = async (temperature: number): Promise<Reading> => {
    const res = await bedrock.send(
      new ConverseCommand({
        modelId: MODEL_ID,
        system: [{ text: READ_PROMPT }],
        messages: [{ role: "user", content: [file, { text: "Copy the text of this notice." }] }],
        inferenceConfig: { maxTokens: 4000, temperature },
      }),
    )
    const text = dropRepeats((res.output?.message?.content ?? []).map((b) => b.text ?? "").join(""))
    return { text, whole: res.stopReason !== "max_tokens" && text.length >= MIN_READ }
  }
  // About one scan reading in five loops until it runs out of tokens. Two readings start at once and
  // the first whole one wins, so a loop costs no waiting; if both loop, a third try runs.
  const readings: Reading[] = []
  const tries = [read(0), read(0.3)]
  const winner = await new Promise<Reading | null>((resolve) => {
    let left = tries.length
    const settle = () => --left === 0 && resolve(null)
    for (const t of tries)
      t.then((r) => {
        readings.push(r)
        if (r.whole) resolve(r)
        else settle()
      }, settle)
  })
  if (winner) return winner.text
  readings.push(await read(0))
  return readings.reduce((best, r) => (r.whole && !best.whole) || (r.whole === best.whole && r.text.length > best.text.length) ? r : best).text
}

// Keeps what the parent still has to pay. Free items are not payments. The same amount twice is one fee
// read from two places (the text and its table, under different labels), so it is kept once.
export function feesOnly({ payments, paymentWindow }: Pick<z.infer<typeof ReadSchema>, "payments" | "paymentWindow">): Pick<Extracted, "payments" | "paymentWindow"> {
  const seen = new Set<number>()
  const fees = payments.flatMap(({ kind, ...p }) => {
    if (kind !== "fee" || p.amountKrw <= 0 || seen.has(p.amountKrw)) return []
    seen.add(p.amountKrw)
    return [p]
  })
  // When every amount was money the parent does not pay, the date next to it is not a payment date.
  const otherMoney = payments.length > 0 && payments.every((p) => p.kind !== "fee")
  return { payments: fees, paymentWindow: otherMoney ? { start: null, end: null, method: null, evidence: null } : paymentWindow }
}

export async function extractNotice({ text }: { text: string }): Promise<Extracted> {
  const res = await callModel([{ text: `가정통신문 원문:\n<<<\n${text}\n>>>\ntranscript는 null로 둔다.` }])

  const block = res.output?.message?.content?.find((b) => b.toolUse)
  const parsed = ReadSchema.safeParse(block?.toolUse?.input)
  if (!parsed.success) throw new Error(`model output did not match the schema (stop: ${res.stopReason}): ${parsed.error.issues.slice(0, 3).map((i) => i.path.join(".") + " " + i.message).join("; ")}`)
  const items = parsed.data.items.filter((i) => i.item.trim() !== "")
  return { ...parsed.data, ...feesOnly(parsed.data), items }
}
