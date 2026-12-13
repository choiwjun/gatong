import { z } from "zod"

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const PaymentSchema = z.object({ label: z.string(), amountKrw: z.number().int().nonnegative(), evidence: z.string() })
const ItemSchema = z.object({ item: z.string(), evidence: z.string() })
const EventSchema = z.object({ label: z.string(), start: isoDate, end: isoDate.nullable(), evidence: z.string() })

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
  payments: z.array(PaymentSchema),
  paymentWindow: z.object({
    start: isoDate.nullable(),
    end: isoDate.nullable(),
    method: z.string().nullable(),
    evidence: z.string().nullable(),
  }),
  items: z.array(ItemSchema),
  events: z.array(EventSchema),
  choices: z.array(z.string()),
  transcript: z.string().nullable(),
})

export type Extracted = z.infer<typeof ExtractedSchema>

// What code concluded about one fact, after reading the notice itself. Each reason carries only
// numbers, so the screen can say it in any language without a model touching the date or amount.
// weekday, printed and real are 0 (Sunday) to 6 (Saturday).
export const CheckSchema = z.discriminatedUnion("reason", [
  z.object({ status: z.literal("ok"), reason: z.literal("found"), weekday: z.number().int().min(0).max(6).nullable() }),
  z.object({ status: z.literal("ok"), reason: z.literal("found-dotted") }),
  z.object({ status: z.literal("ok"), reason: z.literal("found-elsewhere") }),
  z.object({ status: z.literal("ok"), reason: z.literal("nothing-to-check") }),
  z.object({ status: z.literal("warn"), reason: z.literal("date-missing"), month: z.number().int(), day: z.number().int() }),
  z.object({
    status: z.literal("warn"),
    reason: z.literal("weekday-mismatch"),
    printed: z.number().int().min(0).max(6),
    real: z.number().int().min(0).max(6),
    iso: isoDate,
    fitsYear: z.number().int().nullable(),
  }),
  z.object({ status: z.literal("warn"), reason: z.literal("year-mismatch"), printedYear: z.number().int(), likelyTypo: z.boolean() }),
  z.object({ status: z.literal("warn"), reason: z.literal("amount-missing"), amount: z.number() }),
  z.object({ status: z.literal("warn"), reason: z.literal("reply-without-deadline") }),
  z.object({ status: z.literal("warn"), reason: z.literal("evidence-missing") }),
  // Facts that are each printed but do not fit together: a deadline before the notice was written,
  // or a period that ends before it starts.
  z.object({ status: z.literal("warn"), reason: z.literal("before-notice"), notice: isoDate }),
  z.object({ status: z.literal("warn"), reason: z.literal("end-before-start") }),
])
export type Check = z.infer<typeof CheckSchema>

const checked = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) => schema.extend({ check: CheckSchema })

// How the notice reached the checks: pasted text, a photo, a PDF with text, a scanned PDF, or a 한글 file.
export const READ_AS = ["paste", "image", "pdf", "scan", "hwp"] as const

export const AnalysisSchema = z.object({
  readAs: z.enum(READ_AS),
  // The text the checks ran against: the pasted or file text, or the model's transcript of a photo or scan.
  sourceText: z.string(),
  extracted: ExtractedSchema,
  reply: checked(ExtractedSchema.shape.reply),
  payments: z.array(checked(PaymentSchema)),
  paymentWindow: checked(ExtractedSchema.shape.paymentWindow),
  events: z.array(checked(EventSchema)),
  items: z.array(checked(ItemSchema)),
  warnings: z.number().int(),
})
export type Analysis = z.infer<typeof AnalysisSchema>

// What went wrong, as a code: the server never words an error, so the screen can say it in the parent's language.
// The largest notice file the server reads. The browser checks it too, before uploading.
export const MAX_FILE_BYTES = 3_500_000

export const ERROR_CODES = ["bad-request", "too-short", "text-too-long", "file-too-big", "locked", "unsupported", "daily-limit", "unreadable-photo", "server", "network", "bad-result"] as const
export type ErrorCode = (typeof ERROR_CODES)[number]
