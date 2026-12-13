"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { Board } from "@/components/Board"
import { Result } from "@/components/Result"
import { childrenOf, daysUntil, doneStore, langStore, noticesStore, saveNotice, todosOf } from "@/lib/board"
import { DICT, LANG_NAMES, LANGS } from "@/lib/i18n"
import { SAMPLES } from "@/lib/samples"
import { EXAMPLE, preReadFor } from "@/lib/samples-read"
import { AnalysisSchema, ERROR_CODES, MAX_FILE_BYTES, type ErrorCode } from "@/lib/types"

type Status = { kind: "idle" } | { kind: "loading" } | { kind: "error"; code: ErrorCode }
type Tab = "read" | "board"

// Phone photos are often 3 to 8 MB, over the upload limit. A notice stays readable at 2400 px on its
// long side, so a large photo is redrawn smaller as JPEG before upload. Anything that fails keeps the original.
const SHRINK_OVER = 1_500_000
const MAX_SIDE = 2400

async function shrinkPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size <= SHRINK_OVER) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext("2d")
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}

function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

const isErrorCode = (v: unknown): v is ErrorCode => (ERROR_CODES as readonly unknown[]).includes(v)
const errorOf = (json: unknown): ErrorCode => (typeof json === "object" && json && "error" in json && isErrorCode(json.error) ? json.error : "server")

export default function Home() {
  const lang = useSyncExternalStore(langStore.subscribe, langStore.get, langStore.getServer)
  const notices = useSyncExternalStore(noticesStore.subscribe, noticesStore.get, noticesStore.getServer)
  const done = useSyncExternalStore(doneStore.subscribe, doneStore.get, doneStore.getServer)
  const dict = DICT[lang]

  // Screen readers and the browser's own translate offer read the page language from <html lang>.
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const [tab, setTab] = useState<Tab>("read")
  const [text, setText] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [request, setRequest] = useState<Status>({ kind: "idle" })
  const [currentId, setCurrentId] = useState<string | null>(null)
  const current = notices.find((n) => n.id === currentId) ?? null

  // Open to-dos that are due within a week or late: the number on the board tab.
  const urgent = notices
    .flatMap(todosOf)
    .filter((t) => !done.includes(t.key) && t.due !== null && daysUntil(t.due) <= 7).length

  async function analyze() {
    const pre = file ? null : preReadFor(text)
    if (pre) {
      setCurrentId(saveNotice({ analysis: pre.analysis, translations: pre.translations }))
      return setRequest({ kind: "idle" })
    }
    setRequest({ kind: "loading" })
    try {
      const body = new FormData()
      if (file) {
        const upload = await shrinkPhoto(file)
        if (upload.size > MAX_FILE_BYTES) return setRequest({ kind: "error", code: "file-too-big" })
        // Sent as base64 text: raw PDF bytes can look like attack patterns to the hosting firewall.
        body.set("fileB64", await toBase64(upload))
        body.set("mime", upload.type)
      } else body.set("text", text)
      const res = await fetch("/api/analyze", { method: "POST", body })
      const json: unknown = await res.json().catch(() => null)
      if (!res.ok) return setRequest({ kind: "error", code: errorOf(json) })
      const analysis = AnalysisSchema.safeParse(json)
      if (!analysis.success) return setRequest({ kind: "error", code: "bad-result" })
      setCurrentId(saveNotice({ analysis: analysis.data }))
      setRequest({ kind: "idle" })
    } catch {
      setRequest({ kind: "error", code: "network" })
    }
  }

  function open(id: string) {
    setCurrentId(id)
    setTab("read")
    window.scrollTo({ top: 0 })
  }

  const tabClass = (t: Tab) => `flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${tab === t ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`

  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 pt-6 sm:pt-10">
      <header className="mb-5">
        <p className="text-sm font-medium text-orange-600">가통 비서 · Gatong</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{dict.tagline}</h1>
        <p className="mt-2 text-sm text-stone-600 sm:text-base">{dict.intro}</p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label={dict.langLabel}>
          <span aria-hidden className="text-sm">🌐</span>
          {LANGS.map((l) => (
            <button
              key={l}
              onClick={() => langStore.set(l)}
              aria-pressed={l === lang}
              lang={l}
              className={`min-h-9 rounded-full border px-3 text-sm ${l === lang ? "border-orange-500 bg-orange-50 font-semibold text-orange-700" : "border-stone-300 text-stone-600 hover:bg-white"}`}
            >
              {LANG_NAMES[l]}
            </button>
          ))}
        </div>
      </header>

      <nav className="sticky top-0 z-10 -mx-4 mb-5 bg-stone-50/95 px-4 py-2 backdrop-blur">
        <div className="flex gap-1 rounded-xl bg-stone-200/70 p-1">
          <button onClick={() => setTab("read")} className={tabClass("read")}>
            {dict.tabRead}
          </button>
          <button onClick={() => setTab("board")} className={tabClass("board")}>
            {dict.tabBoard}
            {urgent > 0 && <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-orange-600 px-1.5 text-xs font-bold text-white">{urgent}</span>}
          </button>
        </div>
      </nav>

      {tab === "board" ? (
        <Board notices={notices} lang={lang} onOpen={open} />
      ) : (
        <>
          <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap gap-2">
              {SAMPLES.map((s, i) => (
                <button
                  key={s.label}
                  onClick={() => {
                    setText(s.text)
                    setFile(null)
                  }}
                  className="min-h-10 rounded-full border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100"
                >
                  {dict.samplePrefix}: {dict.sampleLabels?.[i] ?? s.label}
                </button>
              ))}
            </div>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setFile(null)
              }}
              placeholder={dict.placeholder}
              aria-label={dict.placeholder}
              className="h-48 w-full resize-y rounded-xl border border-stone-300 p-3 text-sm leading-relaxed focus:outline-orange-500 sm:h-56"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="cursor-pointer text-sm text-stone-600">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf,.hwp,.hwpx,application/x-hwp,application/haansofthwp,application/vnd.hancom.hwp,application/vnd.hancom.hwpx"
                  className="peer sr-only"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null)
                    setText("")
                  }}
                />
                <span className="inline-block rounded-lg border border-dashed border-stone-400 px-3 py-2.5 hover:bg-stone-50 peer-focus-visible:ring-2 peer-focus-visible:ring-orange-500">📷 {file ? file.name : dict.upload}</span>
              </label>
              <button
                onClick={analyze}
                disabled={request.kind === "loading" || (!text.trim() && !file)}
                className="rounded-xl bg-orange-600 px-5 py-2.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
              >
                {request.kind === "loading" ? dict.reading : dict.analyze}
              </button>
            </div>
            <p className="mt-3 text-xs text-stone-500">{dict.privacy}</p>
          </section>

          {request.kind === "error" && <p className="mt-6 rounded-xl bg-red-50 p-4 text-red-800">{dict.errors[request.code]}</p>}

          {current ? (
            <div className="mt-8">
              <Result key={current.id} notice={current} lang={lang} knownChildren={childrenOf(notices)} />
            </div>
          ) : (
            notices.length === 0 &&
            EXAMPLE &&
            request.kind !== "loading" && (
              <div className="mt-8">
                <Result key="example" notice={EXAMPLE} lang={lang} example />
              </div>
            )
          )}
        </>
      )}

      <footer className="mt-12 text-center text-xs text-stone-500">
        <a href="https://github.com/choiwjun/gatong#accuracy" className="underline underline-offset-2 hover:text-stone-700">
          {dict.accuracyLink}
        </a>
        {" · AWS Amplify + Amazon Bedrock"}
      </footer>
    </main>
  )
}
