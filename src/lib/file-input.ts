import type { ImageFormat } from "@aws-sdk/client-bedrock-runtime"
import { extractText, getDocumentProxy } from "unpdf"
import type { NoticeInput } from "./extract"

const IMAGE = new Map<string, ImageFormat>([
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
])

// A PDF with fewer printed characters than this is treated as a scan and sent to the model as a document.
const MIN_PDF_TEXT = 80

// School PDFs usually carry a text layer. Reading it here is exact, while the model's own reading
// of table-heavy PDFs misreads words and can loop on repeated cells.
async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes.slice())
  const { text } = await extractText(pdf, { mergePages: true })
  return text.trim()
}

export async function noticeFromFile({ bytes, mime }: { bytes: Uint8Array; mime: string }): Promise<NoticeInput | null> {
  const image = IMAGE.get(mime)
  if (image) return { kind: "image", bytes, format: image }
  if (mime !== "application/pdf") return null
  const text = await pdfText(bytes).catch(() => "")
  return text.length >= MIN_PDF_TEXT ? { kind: "text", text } : { kind: "document", bytes, format: "pdf" }
}
