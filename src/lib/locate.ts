// Finds where an evidence quote sits in the notice, so the screen can highlight the original words.
// Matching ignores spaces and middle dots, the same way verify.ts does, then maps back to real indices.

export type Span = { start: number; end: number }

const SKIP = /[\s·․ㆍ]/

function squashWithMap(text: string): { squashed: string; at: number[] } {
  let squashed = ""
  const at: number[] = []
  for (let i = 0; i < text.length; i++) {
    if (SKIP.test(text[i])) continue
    squashed += text[i]
    at.push(i)
  }
  return { squashed, at }
}

const WINDOW = 12

export function locate({ evidence, source }: { evidence: string; source: string }): Span | null {
  const e = squashWithMap(evidence).squashed
  if (e.length === 0) return null
  const { squashed, at } = squashWithMap(source)
  const span = (from: number, length: number): Span => ({ start: at[from], end: at[from + length - 1] + 1 })

  const exact = squashed.indexOf(e)
  if (exact >= 0) return span(exact, e.length)
  if (e.length < WINDOW) return null
  // The model sometimes trims or retypes a few characters: anchor on the first and last windows.
  const first = squashed.indexOf(e.slice(0, WINDOW))
  const last = squashed.indexOf(e.slice(-WINDOW), first >= 0 ? first : 0)
  if (first >= 0 && last >= first && last - first < e.length * 2) return span(first, last + WINDOW - first)
  if (first >= 0) return span(first, WINDOW)
  if (last >= 0) return span(last, WINDOW)
  return null
}
