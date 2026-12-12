import { BedrockRuntimeClient, ConverseCommand, type ContentBlock, type DocumentFormat, type ImageFormat } from "@aws-sdk/client-bedrock-runtime"
import { fromNodeProviderChain } from "@aws-sdk/credential-providers"
import type { DocumentType } from "@smithy/types"
import { z } from "zod"
import { ExtractedSchema, type Extracted } from "./types"

export const MODEL_ID = process.env.BEDROCK_MODEL_ID ?? process.env.AI_MODEL_ID ?? "us.amazon.nova-2-lite-v1:0"

const client = new BedrockRuntimeClient({
  region: process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? "us-east-1",
  credentials: fromNodeProviderChain(),
})

const PROMPT = `너는 한국 학교 가정통신문을 읽고 학부모가 해야 할 일만 뽑는 도우미다.
규칙:
- 통신문에 적힌 사실만 쓴다. 추측하지 않는다. 없으면 null 또는 빈 배열.
- evidence에는 근거 문장을 통신문에서 글자 그대로 짧게(80자 이내) 복사한다. 고쳐 쓰지 않는다.
- 날짜는 YYYY-MM-DD. 연도가 없으면 통신문 작성일의 연도를 쓴다.
- reply.needed: 가정에서 회신서·신청서·동의서·설문 등 무언가를 제출(종이 또는 앱·e알리미·홈페이지)해야 하면 true.
- reply.deadline: 제출 마감일. 기간이면 마지막 날. 마감일이 날짜로 적혀 있지 않으면("빠른 시일 내" 등) null. 행사 날짜를 마감일로 쓰지 않는다.
- payments: 학생 1명이 내는 금액. 선택에 따라 다르면 선택지마다 하나씩. 학교 전체 예산·지원금·단가 합계는 넣지 않는다. 1식 단가처럼 학생 총액이 아니면 label에 그렇게 쓴다. 무료이거나 금액이 적혀 있지 않으면 payments는 빈 배열. 0원은 넣지 않는다.
- paymentWindow: 납부(출금·입금) 기간. start는 첫날.
- items: 학생이 챙겨 가야 할 물건(도시락·옷·학용품 등). 회신서에 적을 내용이나 서류는 넣지 않는다.
- events: 행사·수업·체험이 열리는 날짜.
- choices: 학부모가 회신서에서 골라야 하는 선택지(예: 참가/불참, 코스).
- summary: 학부모에게 한두 문장으로.
- 사람 이름, 전화번호는 어디에도 쓰지 않는다.`

// The JSON round trip turns the zod schema object into a plain JSON value, which is what Bedrock takes.
const toolSchema: DocumentType = JSON.parse(JSON.stringify(z.toJSONSchema(ExtractedSchema, { target: "draft-7" })))

export type NoticeInput =
  | { kind: "text"; text: string }
  | { kind: "image"; bytes: Uint8Array; format: ImageFormat }
  | { kind: "document"; bytes: Uint8Array; format: DocumentFormat }

function callModel(content: ContentBlock[]) {
  return client.send(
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

export async function extractNotice(input: NoticeInput): Promise<Extracted> {
  const content: ContentBlock[] = []
  switch (input.kind) {
    case "text":
      content.push({ text: `가정통신문 원문:\n<<<\n${input.text}\n>>>\ntranscript는 null로 둔다.` })
      break
    case "image":
      content.push({ image: { format: input.format, source: { bytes: input.bytes } } })
      content.push({ text: "위 사진이 가정통신문이다. transcript에 읽은 본문 글자를 그대로 적는다(전화번호는 지운다)." })
      break
    case "document":
      content.push({ document: { format: input.format, name: "notice", source: { bytes: input.bytes } } })
      content.push({ text: "위 문서가 가정통신문이다. transcript에 읽은 본문 글자를 그대로 적는다(전화번호는 지운다)." })
      break
    default: {
      const _exhaustive: never = input
      throw new Error(`unknown input ${String(_exhaustive)}`)
    }
  }

  let res = await callModel(content)
  // Table-heavy scans can make the model repeat a cell until it runs out of tokens, which leaves no
  // tool call. One retry without the transcript still gets the fields; the checks then mark them unverified.
  if (!res.output?.message?.content?.some((b) => b.toolUse) && res.stopReason === "max_tokens" && input.kind !== "text") {
    res = await callModel([content[0], { text: "위 자료가 가정통신문이다. transcript는 null로 둔다." }])
  }

  const block = res.output?.message?.content?.find((b) => b.toolUse)
  const parsed = ExtractedSchema.safeParse(block?.toolUse?.input)
  if (!parsed.success) throw new Error(`model output did not match the schema (stop: ${res.stopReason}): ${parsed.error.issues.slice(0, 3).map((i) => i.path.join(".") + " " + i.message).join("; ")}`)
  // Free items are not payments.
  return { ...parsed.data, payments: parsed.data.payments.filter((p) => p.amountKrw > 0) }
}
