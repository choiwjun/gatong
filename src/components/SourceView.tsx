"use client"

import { useEffect, useMemo, useRef } from "react"
import type { Dict } from "@/lib/i18n"
import { locate, type Span } from "@/lib/locate"
import type { Analysis } from "@/lib/types"

// A new object on every tap, so tapping the same fact twice scrolls to it again.
export type Focus = { evidence: string; tick: number }

type Segment = { text: string; span: Span | null; evidence: string | null }

// Splits the notice into plain runs and marked runs. Overlapping evidence keeps the earlier one.
function segments({ text, evidences }: { text: string; evidences: string[] }): Segment[] {
  const found = evidences
    .flatMap((evidence) => {
      const span = locate({ evidence, source: text })
      return span ? [{ span, evidence }] : []
    })
    .sort((a, b) => a.span.start - b.span.start)
  const out: Segment[] = []
  let at = 0
  for (const { span, evidence } of found) {
    if (span.start < at) continue
    if (span.start > at) out.push({ text: text.slice(at, span.start), span: null, evidence: null })
    out.push({ text: text.slice(span.start, span.end), span, evidence })
    at = span.end
  }
  if (at < text.length) out.push({ text: text.slice(at), span: null, evidence: null })
  return out
}

export function SourceView({
  analysis,
  evidences,
  active,
  onShow,
  dict,
}: {
  analysis: Analysis
  evidences: string[]
  active: Focus | null
  onShow: (e: string) => void
  dict: Dict
}) {
  const parts = useMemo(() => segments({ text: analysis.sourceText, evidences }), [analysis.sourceText, evidences])
  const activeRef = useRef<HTMLElement | null>(null)
  const current = active?.evidence ?? null
  // Two facts can quote overlapping sentences; any marked run that touches the tapped quote lights up.
  const activeSpan = current === null ? null : locate({ evidence: current, source: analysis.sourceText })
  const isActive = (span: Span | null) => span !== null && activeSpan !== null && span.start < activeSpan.end && activeSpan.start < span.end
  const scrollTo = parts.findIndex((p) => isActive(p.span))

  const boxRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const box = boxRef.current
    const mark = activeRef.current
    if (!active || !box || !mark) return
    // Plain jumps: Chrome drops a smooth scroll that starts while another scroll is running, and the
    // tap often starts one. The orange ring shows where the eye should land.
    box.scrollTo({ top: mark.offsetTop - box.clientHeight / 2 + mark.offsetHeight / 2 })
    const r = box.getBoundingClientRect()
    const shift = r.top < 64 ? r.top - 64 : r.bottom > window.innerHeight ? r.bottom - window.innerHeight + 8 : 0
    if (shift !== 0) window.scrollTo({ top: window.scrollY + shift })
  }, [active])

  if (!analysis.sourceText.trim()) return null
  const fromPhoto = analysis.readAs === "image" || analysis.readAs === "scan"
  return (
    <section id="original" className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <h3 className="mb-1 text-sm font-semibold text-stone-500">{dict.original}</h3>
      <p className="mb-3 text-xs text-stone-500">{fromPhoto ? dict.originalFromPhoto : dict.originalHint}</p>
      {current && !activeSpan && <p className="mb-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">⚠ {dict.notInText}</p>}
      <div ref={boxRef} className="relative max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-50 p-3 text-sm leading-relaxed text-stone-700">
        {parts.map((p, i) =>
          p.evidence === null ? (
            <span key={i}>{p.text}</span>
          ) : (
            <mark
              key={i}
              ref={i === scrollTo ? activeRef : undefined}
              onClick={() => p.evidence && onShow(p.evidence)}
              className={`cursor-pointer rounded px-0.5 ${isActive(p.span) ? "bg-orange-200 text-stone-900 ring-2 ring-orange-400" : "bg-transparent text-inherit underline decoration-orange-300 decoration-2 underline-offset-4"}`}
            >
              {p.text}
            </mark>
          ),
        )}
      </div>
    </section>
  )
}
