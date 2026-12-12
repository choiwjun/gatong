import type { ImageFormat } from "@aws-sdk/client-bedrock-runtime"
import { extractText, getDocumentProxy } from "unpdf"
import type { NoticeInput } from "./extract"
import { hwpText, isHwp, isHwpx } from "./hwp"

const IMAGE = new Map<string, ImageFormat>([
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
])

const startsWith = (bytes: Uint8Array, sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b)

// The browser's type is only a hint; the first bytes say what the file is. Anything else would reach
// the model and come back as a server error.
const looksLike = (bytes: Uint8Array, format: ImageFormat | "pdf"): boolean => {
  switch (format) {
    case "jpeg": return startsWith(bytes, [0xff, 0xd8, 0xff])
    case "png": return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])
    case "webp": return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
    case "pdf": return startsWith(bytes, [0x25, 0x50, 0x44, 0x46])
    default: return false
  }
}

// A PDF with fewer printed characters than this is treated as a scan and sent to the model as a document.
const MIN_PDF_TEXT = 80

// School PDFs usually carry a text layer. Reading it here is exact, while the model's own reading
// of table-heavy PDFs misreads words and can loop on repeated cells.
async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes.slice())
  const { text } = await extractText(pdf, { mergePages: true })
  return text.trim()
}

export type FileRead =
  | { kind: "ok"; input: NoticeInput; format: "image" | "pdf" | "scan" | "hwp" }
  | { kind: "unsupported" }
  | { kind: "locked" } // password-protected or distribution-only 한글 file

export async function noticeFromFile({ bytes, mime }: { bytes: Uint8Array; mime: string }): Promise<FileRead> {
  // 한글 files are told apart by their bytes: browsers often send them with an empty or generic type.
  if (isHwp(bytes) || isHwpx(bytes)) {
    const r = hwpText(bytes)
    if (r.kind === "locked") return { kind: "locked" }
    if (r.kind === "unreadable" || !r.text.trim()) return { kind: "unsupported" }
    return { kind: "ok", input: { kind: "text", text: r.text }, format: "hwp" }
  }
  const image = IMAGE.get(mime)
  if (image) return looksLike(bytes, image) ? { kind: "ok", input: { kind: "image", bytes, format: image }, format: "image" } : { kind: "unsupported" }
  if (mime !== "application/pdf" || !looksLike(bytes, "pdf")) return { kind: "unsupported" }
  const text = await pdfText(bytes).catch(() => "")
  return text.length >= MIN_PDF_TEXT
    ? { kind: "ok", input: { kind: "text", text }, format: "pdf" }
    : { kind: "ok", input: { kind: "document", bytes, format: "pdf" }, format: "scan" }
}
