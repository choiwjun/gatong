import { z } from "zod"

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

// What the model reads out of a notice. Every fact carries the sentence it came from.
export const ExtractedSchema = z.object({
  title: z.string(),
  noticeDate: isoDate.nullable(),
  summary: z.string(),
  reply: z.object({
    needed: z.boolean(),
    deadline: isoDate.nullable(),
    method: z.string().nullable(),
    evidence: z.string().nullable(),
  }),
  payments: z.array(z.object({ label: z.string(), amountKrw: z.number().int().nonnegative(), evidence: z.string() })),
  paymentWindow: z.object({
    start: isoDate.nullable(),
    end: isoDate.nullable(),
    method: z.string().nullable(),
    evidence: z.string().nullable(),
  }),
  items: z.array(z.object({ item: z.string(), evidence: z.string() })),
  events: z.array(z.object({ label: z.string(), start: isoDate, end: isoDate.nullable(), evidence: z.string() })),
  choices: z.array(z.string()),
  transcript: z.string().nullable(),
})

export type Extracted = z.infer<typeof ExtractedSchema>

// What code concluded about one fact, after reading the notice itself.
export type Check = { status: "ok" | "warn"; note: string }
export type Checked<T> = T & { check: Check }

export type Analysis = {
  source: "text" | "file"
  extracted: Extracted
  reply: Checked<Extracted["reply"]>
  payments: Checked<Extracted["payments"][number]>[]
  paymentWindow: Checked<Extracted["paymentWindow"]>
  events: Checked<Extracted["events"][number]>[]
  items: Checked<Extracted["items"][number]>[]
  warnings: number
}
