import { inflateRawSync } from "node:zlib"
import CFB from "cfb"

// Korean schools publish most notices as 한글 files. Both formats are read here as plain text,
// so the model gets exact characters instead of a photo of the page.
//   HWP 5.0: a compound file; BodyText/SectionN streams hold records, PARA_TEXT records hold UTF-16 text.
//   HWPX:    a zip; Contents/sectionN.xml holds <hp:p> paragraphs with <hp:t> runs.

export type HwpResult = { kind: "text"; text: string } | { kind: "locked" } | { kind: "unreadable" }

const PARA_TEXT = 67
const LIST_HEADER = 72 // starts each table cell; bytes 8 and 10 hold its column and row
const TABLE = 77
// Control characters that take one UTF-16 unit; every other code below 32 takes eight.
const ONE_UNIT = new Set([0, 10, 13, 24, 25, 26, 27, 28, 29, 30, 31])

function paraText(rec: Buffer): string {
  let out = ""
  for (let i = 0; i + 1 < rec.length; ) {
    const c = rec.readUInt16LE(i)
    if (c >= 32) {
      out += String.fromCharCode(c)
      i += 2
      continue
    }
    if (c === 9) out += "\t"
    else if (c === 10) out += "\n"
    else if (c === 30 || c === 31) out += " "
    i += ONE_UNIT.has(c) ? 2 : 16
  }
  return out
}

// Data tables are written one row per line with " | " between cells, which keeps a fee table readable.
// Schools also use tables for page layout, with whole paragraphs or other tables in one cell; a row with
// such a cell keeps each cell's own lines instead.
type Cell = { row: number; col: number; lines: string[] }
type Table = { level: number; cells: Cell[] }

const MAX_CELL_LINES = 2

export function rowLines(row: string[][]): string[] {
  const cells = row.map((lines) => lines.filter((l) => l.trim()))
  if (cells.some((c) => c.length > MAX_CELL_LINES)) return cells.flat()
  return [cells.map((c) => c.join(" ").trim()).join(" | ")]
}

function tableRows(cells: Cell[]): string[] {
  const rows = new Map<number, Cell[]>()
  for (const c of cells) rows.set(c.row, [...(rows.get(c.row) ?? []), c])
  return [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([, cs]) => rowLines(cs.sort((a, b) => a.col - b.col).map((c) => c.lines)))
}

function sectionText(stream: Buffer): string[] {
  const lines: string[] = []
  const tables: Table[] = []
  const emit = (text: string) => {
    const cell = tables.at(-1)?.cells.at(-1)
    if (cell) cell.lines.push(text)
    else lines.push(text)
  }
  const closeTable = () => tableRows(tables.pop()!.cells).forEach(emit)

  for (let p = 0; p + 4 <= stream.length; ) {
    const h = stream.readUInt32LE(p)
    p += 4
    let size = h >>> 20
    if (size === 0xfff) {
      size = stream.readUInt32LE(p)
      p += 4
    }
    const tag = h & 0x3ff
    const level = (h >>> 10) & 0x3ff
    const data = stream.subarray(p, p + size)
    p += size
    while (tables.length && level < tables.at(-1)!.level) closeTable()
    if (tag === TABLE) tables.push({ level, cells: [] })
    else if (tag === LIST_HEADER && tables.at(-1)?.level === level && data.length >= 12)
      tables.at(-1)!.cells.push({ col: data.readUInt16LE(8), row: data.readUInt16LE(10), lines: [] })
    else if (tag === PARA_TEXT) emit(paraText(data))
  }
  while (tables.length) closeTable()
  return lines
}

const sectionNo = (path: string) => Number(/(\d+)(?:\.xml)?$/.exec(path)?.[1] ?? 0)

function readHwp(bytes: Buffer): HwpResult {
  const doc = CFB.read(bytes, { type: "buffer" })
  const header = CFB.find(doc, "FileHeader")?.content
  if (!header) return { kind: "unreadable" }
  const flags = Buffer.from(header).readUInt32LE(36)
  // bit 1: password, bit 2: distribution document (encrypted ViewText instead of BodyText)
  if (flags & 0b110) return { kind: "locked" }
  const compressed = (flags & 1) === 1
  const sections = doc.FullPaths.map((path, i) => ({ path, entry: doc.FileIndex[i] }))
    .filter(({ path }) => /BodyText\/Section\d+$/.test(path))
    .sort((a, b) => sectionNo(a.path) - sectionNo(b.path))
  const lines = sections.flatMap(({ entry }) => {
    const raw = Buffer.from(entry.content)
    return sectionText(compressed ? inflateRawSync(raw) : raw)
  })
  return { kind: "text", text: tidy(lines) }
}

const XML_ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const unescapeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(Number(e[1].toLowerCase() === "x" ? `0${e.slice(1)}` : e.slice(1))) : (XML_ENTITY[e] ?? m),
  )

type XmlTable = { rows: string[]; row: string[][]; cell: string[] | null }

export function sectionXmlText(xml: string): string[] {
  const lines: string[] = []
  const tables: XmlTable[] = []
  const emit = (text: string) => {
    const cell = tables.at(-1)?.cell
    if (cell) cell.push(text)
    else lines.push(text)
  }
  let line = ""
  let inText = false
  // Walk the tags in order: text inside <hp:t>, a new line at each </hp:p>, one line per table row.
  // Every tag is matched, so one this reader does not use (a highlight mark) never leaks into the text.
  for (const m of xml.matchAll(/<(\/?)(?:\w+:)?(\w+)\b[^>]*?(\/?)>|([^<]+)/g)) {
    const [, close, tag, selfClose, chars] = m
    const table = tables.at(-1)
    if (chars !== undefined) {
      if (inText) line += unescapeXml(chars)
    } else if (tag === "fwSpace" || tag === "nbSpace") {
      if (inText) line += " "
    } else if (selfClose && tag !== "tab" && tag !== "lineBreak") continue
    else if (tag === "t") inText = !close
    else if (tag === "tab" && inText) line += "\t"
    else if (tag === "lineBreak" && inText) line += "\n"
    else if (tag === "p" && close) {
      emit(line)
      line = ""
    } else if (tag === "tbl" && !close) tables.push({ rows: [], row: [], cell: null })
    else if (tag === "tbl" && table) tables.pop()!.rows.forEach(emit)
    else if (tag === "tr" && table && close) {
      table.rows.push(...rowLines(table.row))
      table.row = []
    } else if (tag === "tc" && table && !close) table.cell = []
    else if (tag === "tc" && table && table.cell) {
      table.row.push(table.cell)
      table.cell = null
    }
  }
  if (line) lines.push(line)
  return lines
}

function readHwpx(bytes: Buffer): HwpResult {
  const zip = CFB.read(bytes, { type: "buffer" })
  const sections = zip.FullPaths.map((path, i) => ({ path, entry: zip.FileIndex[i] }))
    .filter(({ path }) => /Contents\/section\d+\.xml$/.test(path))
    .sort((a, b) => sectionNo(a.path) - sectionNo(b.path))
  if (sections.length === 0) return { kind: "unreadable" }
  const lines = sections.flatMap(({ entry }) => sectionXmlText(Buffer.from(entry.content).toString("utf8")))
  return { kind: "text", text: tidy(lines) }
}

// Drop empty paragraphs and trailing spaces so the model and the checks see compact text.
const tidy = (lines: string[]) =>
  lines
    .map((l) => l.replace(/[ \t ]+$/g, ""))
    .filter((l) => l.trim())
    .join("\n")

const CFB_MAGIC = [0xd0, 0xcf, 0x11, 0xe0]
const startsWith = (b: Uint8Array, magic: number[]) => magic.every((x, i) => b[i] === x)

export const isHwp = (b: Uint8Array) => startsWith(b, CFB_MAGIC)
// An HWPX zip stores its mimetype file first and uncompressed, so its name and value open the archive.
export const isHwpx = (b: Uint8Array) =>
  startsWith(b, [0x50, 0x4b, 0x03, 0x04]) && Buffer.from(b.subarray(0, 120)).toString("latin1").includes("mimetypeapplication/hwp+zip")

export function hwpText(bytes: Uint8Array): HwpResult {
  const buf = Buffer.from(bytes)
  try {
    if (isHwp(bytes)) return readHwp(buf)
    if (isHwpx(bytes)) return readHwpx(buf)
  } catch {
    return { kind: "unreadable" }
  }
  return { kind: "unreadable" }
}
