"use client"

import { useMemo, useState } from "react"
import { SAMPLES } from "@/lib/samples"
import { calendarEvents, draftReply, toIcs } from "@/lib/reply"
import type { Analysis, Check } from "@/lib/types"

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; analysis: Analysis }

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`
const md = (iso: string | null) => {
  if (!iso) return ""
  const [y, m, d] = iso.split("-").map(Number)
  const wd = "일월화수목금토"[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  // The year stays visible so a year-typo warning next to it reads clearly.
  return `${y}년 ${m}월 ${d}일(${wd})`
}

function Badge({ check }: { check: Check }) {
  return check.status === "ok" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700" title={check.note}>
      ✓ {check.note}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">⚠ {check.note}</span>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <h3 className="mb-3 text-sm font-semibold text-stone-500">{title}</h3>
      {children}
    </section>
  )
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export default function Home() {
  const [text, setText] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [state, setState] = useState<State>({ kind: "idle" })
  const [child, setChild] = useState("")
  const [choice, setChoice] = useState("")
  const [note, setNote] = useState("")
  const [copied, setCopied] = useState(false)

  async function analyze() {
    setState({ kind: "loading" })
    setChoice("")
    try {
      const body = new FormData()
      if (file) {
        // Sent as base64 text: raw PDF bytes can look like attack patterns to the hosting firewall.
        body.set("fileB64", await toBase64(file))
        body.set("mime", file.type)
      } else body.set("text", text)
      const res = await fetch("/api/analyze", { method: "POST", body })
      const json: unknown = await res.json().catch(() => null)
      if (!res.ok) {
        const message = typeof json === "object" && json && "error" in json && typeof json.error === "string" ? json.error : "문제가 생겼어요."
        setState({ kind: "error", message })
        return
      }
      // The server builds Analysis with the same types; it is the only producer of this shape.
      setState({ kind: "done", analysis: json as Analysis })
    } catch {
      setState({ kind: "error", message: "인터넷 연결을 확인해 주세요." })
    }
  }

  const analysis = state.kind === "done" ? state.analysis : null
  const reply = useMemo(() => (analysis ? draftReply({ analysis, child, choice, note }) : ""), [analysis, child, choice, note])
  const events = analysis ? calendarEvents(analysis) : []

  function downloadIcs() {
    const blob = new Blob([toIcs(events)], { type: "text/calendar;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = "gatong.ics"
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <header className="mb-8">
        <p className="text-sm font-medium text-orange-600">가통 비서</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">가정통신문, 할 일만 뽑아 드려요</h1>
        <p className="mt-2 text-stone-600">
          회신 마감 · 낼 돈 · 준비물 · 행사 날짜를 찾고, <b>원문과 한 번 더 대조</b>해서 틀릴 수 있는 곳은 노란색으로 알려 줘요. 회신 문구와 달력
          알림까지 만들어 드려요.
        </p>
      </header>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button
              key={s.label}
              onClick={() => {
                setText(s.text)
                setFile(null)
              }}
              className="rounded-full border border-stone-300 px-3 py-1 text-sm hover:bg-stone-100"
            >
              예시: {s.label}
            </button>
          ))}
        </div>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setFile(null)
          }}
          placeholder="가정통신문 글을 붙여 넣으세요. (e알리미·학교 앱에서 복사)"
          className="h-56 w-full resize-y rounded-xl border border-stone-300 p-3 text-sm leading-relaxed focus:outline-orange-500"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="cursor-pointer text-sm text-stone-600">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                setText("")
              }}
            />
            <span className="rounded-lg border border-dashed border-stone-400 px-3 py-2 hover:bg-stone-50">
              📷 {file ? file.name : "사진이나 PDF로 올리기"}
            </span>
          </label>
          <button
            onClick={analyze}
            disabled={state.kind === "loading" || (!text.trim() && !file)}
            className="rounded-xl bg-orange-600 px-5 py-2.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
          >
            {state.kind === "loading" ? "읽는 중…" : "할 일 뽑기"}
          </button>
        </div>
        <p className="mt-3 text-xs text-stone-500">올린 통신문은 저장하지 않아요. 자녀 이름은 이 화면에만 남고 서버로 가지 않아요.</p>
      </section>

      {state.kind === "error" && <p className="mt-6 rounded-xl bg-red-50 p-4 text-red-800">{state.message}</p>}

      {analysis && (
        <div className="mt-8 space-y-4">
          <div>
            <h2 className="text-xl font-bold">{analysis.extracted.title}</h2>
            <p className="mt-1 text-stone-600">{analysis.extracted.summary}</p>
            <p className="mt-2 text-sm">
              {analysis.warnings === 0 ? (
                <span className="text-emerald-700">모든 날짜와 금액을 원문에서 찾았어요.</span>
              ) : (
                <span className="font-medium text-amber-800">⚠ 원문과 다시 봐야 할 곳이 {analysis.warnings}개 있어요.</span>
              )}
              {analysis.source === "file" && <span className="ml-2 text-stone-500">(사진·PDF는 읽은 글자와 대조했어요)</span>}
            </p>
          </div>

          <Card title="회신">
            {analysis.reply.needed ? (
              <div className="space-y-1">
                <p className="text-lg font-semibold">
                  {analysis.reply.deadline ? `${md(analysis.reply.deadline)}까지 회신` : "회신 필요 (마감일 없음)"}
                  {analysis.reply.method && <span className="ml-2 text-sm font-normal text-stone-500">{analysis.reply.method}</span>}
                </p>
                <Badge check={analysis.reply.check} />
              </div>
            ) : (
              <p className="text-stone-500">회신할 것 없어요.</p>
            )}
          </Card>

          {(analysis.payments.length > 0 || analysis.paymentWindow.start) && (
            <Card title="낼 돈">
              <ul className="space-y-2">
                {analysis.payments.map((p, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold">{won(p.amountKrw)}</span>
                    <span className="text-stone-600">{p.label}</span>
                    <Badge check={p.check} />
                  </li>
                ))}
              </ul>
              {analysis.paymentWindow.start && (
                <div className="mt-3 border-t border-stone-100 pt-3">
                  <p>
                    납부 {md(analysis.paymentWindow.start)}
                    {analysis.paymentWindow.end && ` ~ ${md(analysis.paymentWindow.end)}`}
                    {analysis.paymentWindow.method && <span className="ml-2 text-sm text-stone-500">{analysis.paymentWindow.method}</span>}
                  </p>
                  <Badge check={analysis.paymentWindow.check} />
                </div>
              )}
            </Card>
          )}

          {analysis.events.length > 0 && (
            <Card title="날짜">
              <ul className="space-y-2">
                {analysis.events.map((e, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {md(e.start)}
                      {e.end && e.end !== e.start && ` ~ ${md(e.end)}`}
                    </span>
                    <span className="text-stone-600">{e.label}</span>
                    <Badge check={e.check} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {analysis.items.length > 0 && (
            <Card title="준비물">
              <ul className="flex flex-wrap gap-2">
                {analysis.items.map((it, i) => (
                  <li key={i} className={`rounded-full px-3 py-1 text-sm ${it.check.status === "ok" ? "bg-stone-100" : "bg-amber-50 text-amber-800"}`}>
                    {it.item}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {events.length > 0 && (
            <button onClick={downloadIcs} className="w-full rounded-xl border border-stone-300 bg-white py-3 font-medium hover:bg-stone-100">
              📅 달력에 넣기 ({events.length}개, 하루 전 알림)
            </button>
          )}

          <Card title="회신 문구">
            <div className="mb-3 grid gap-2 sm:grid-cols-2">
              <input value={child} onChange={(e) => setChild(e.target.value)} placeholder="자녀 이름 (선택, 서버로 안 보냄)" className="rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              {analysis.extracted.choices.length > 0 ? (
                <select value={choice} onChange={(e) => setChoice(e.target.value)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm">
                  <option value="">선택지 고르기</option>
                  {analysis.extracted.choices.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              ) : (
                <input value={choice} onChange={(e) => setChoice(e.target.value)} placeholder="회신 내용 (예: 참가)" className="rounded-lg border border-stone-300 px-3 py-2 text-sm" />
              )}
            </div>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="덧붙일 말 (선택)" className="mb-3 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm" />
            <pre className="whitespace-pre-wrap rounded-xl bg-stone-50 p-4 text-sm leading-relaxed">{reply}</pre>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(reply)
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              }}
              className="mt-3 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white"
            >
              {copied ? "복사했어요" : "복사하기"}
            </button>
          </Card>
        </div>
      )}

      <footer className="mt-12 text-center text-xs text-stone-400">
        공개 가정통신문 30장으로 잰 정확도는 저장소 README에 있어요 · AWS Amplify + Amazon Bedrock
      </footer>
    </main>
  )
}
