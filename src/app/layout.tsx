import type { Metadata } from "next"
import "./globals.css"

const description =
  "Paste or upload a Korean school notice (가정통신문). Gatong lists the reply deadline, fees, things to bring and event dates in 8 languages, checks every date and amount against the original, and drafts the reply. 가정통신문을 넣으면 회신 마감, 낼 돈, 준비물, 행사 날짜를 뽑고 원문과 대조해 확인한 뒤 회신 문구까지 만들어 줍니다."

export const metadata: Metadata = {
  title: "가통 비서 Gatong · Korean school notices, turned into checked to-dos",
  description,
  openGraph: { title: "Gatong (가통 비서)", description, type: "website" },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full bg-stone-50 text-stone-900">
        <noscript>
          <p lang="en" className="mx-auto max-w-3xl px-4 pt-6 text-sm">
            Gatong reads a Korean school notice and lists the reply deadline, fees, things to bring and event dates in 8 languages, each checked against the original letter. It needs JavaScript to run.
          </p>
        </noscript>
        {children}
      </body>
    </html>
  )
}
