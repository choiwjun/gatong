import type { Dict } from "@/lib/i18n"
import type { Check } from "@/lib/types"

export function Badge({ check, dict }: { check: Check; dict: Dict }) {
  const text = dict.check(check)
  return check.status === "ok" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">✓ {text}</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">⚠ {text}</span>
  )
}

export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <h3 className="mb-3 text-sm font-semibold text-stone-500">{title}</h3>
      {children}
    </section>
  )
}

// Underlines the sentence a fact came from in the original notice.
export function SourceButton({ evidence, active, onShow, label }: { evidence: string | null; active: boolean; onShow: (e: string) => void; label: string }) {
  if (!evidence) return null
  return (
    <button
      onClick={() => onShow(evidence)}
      className={`min-h-8 rounded-md border px-2.5 py-1 text-xs ${active ? "border-orange-500 bg-orange-50 text-orange-700" : "border-stone-300 text-stone-600 hover:bg-stone-100"}`}
    >
      📄 {label}
    </button>
  )
}

// A translated phrase with the Korean under it, so the parent can match it to the paper notice.
export function Both({ text, korean, className = "" }: { text: string; korean: string; className?: string }) {
  return (
    <span className={className}>
      {text}
      {text !== korean && korean && <span className="ml-1.5 text-xs font-normal text-stone-500">{korean}</span>}
    </span>
  )
}
