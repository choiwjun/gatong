import { ConverseCommand } from "@aws-sdk/client-bedrock-runtime"
import type { DocumentType } from "@smithy/types"
import { z } from "zod"
import { bedrock, MODEL_ID } from "./bedrock"
import { LANG_ENGLISH, type Lang } from "./i18n"
import { flatten, guardTranslation, WordsSchema, type Translated, type Words } from "./words"

const toolSchema: DocumentType = JSON.parse(JSON.stringify(z.toJSONSchema(WordsSchema, { target: "draft-7" })))

const prompt = (lang: Lang) => `You translate the fields of one Korean school notice for a parent who reads ${LANG_ENGLISH[lang]}.
Fields: title and summary of the notice; replyMethod (how to send the reply); windowMethod (how the fee is paid);
payLabels (what each fee is for); items (things the student brings to school: name the object itself, as a parent
would ask for it in a shop, e.g. 도시락 = packed lunch box, 실내화 = indoor shoes, 물통 = water bottle);
eventLabels (school events); choices (options on the reply slip).
Rules:
- Translate every field. Arrays keep the same length and order. An empty string stays empty.
- Keep every number as Arabic digits (4, not 四 or four). Write every date with digits only, like 10/22 or 22/10, never with a month name
  (not "October", "ตุลาคม", "октября", "tháng Mười").
- Money is Korean won: write it as digits and "KRW", like 18,500 KRW. Never yuan, yen, dollars or other currencies.
- Names of places and schools: translate the common words and spell the Korean place name in Latin letters
  (과천 = Gwacheon), then copy the Korean name once in parentheses. Never swap in a different place or add one.
- Plain, short, friendly words. No explanations. Every field is written in ${LANG_ENGLISH[lang]}, with no Korean
  except the names in parentheses.`

export async function translateWords({ words, lang }: { words: Words; lang: Lang }): Promise<Translated> {
  const res = await bedrock.send(
    new ConverseCommand({
      modelId: MODEL_ID,
      system: [{ text: prompt(lang) }],
      messages: [{ role: "user", content: [{ text: JSON.stringify(words) }] }],
      inferenceConfig: { maxTokens: 3000, temperature: 0 },
      toolConfig: {
        tools: [{ toolSpec: { name: "record_translation", description: "Record the translations", inputSchema: { json: toolSchema } } }],
        toolChoice: { tool: { name: "record_translation" } },
      },
    }),
  )
  const block = res.output?.message?.content?.find((b) => b.toolUse)
  const parsed = WordsSchema.safeParse(block?.toolUse?.input)
  const flat = parsed.success ? flatten(parsed.data) : []
  if (flat.length !== flatten(words).length) throw new Error(`translation shape mismatch (stop: ${res.stopReason})`)
  return guardTranslation({ korean: words, flat })
}
