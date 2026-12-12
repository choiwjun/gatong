import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "가통 비서 · 가정통신문을 할 일로",
  description: "가정통신문을 넣으면 회신 마감, 낼 돈, 준비물, 행사 날짜를 뽑고 원문과 대조해 확인한 뒤 회신 문구까지 만들어 줍니다.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full bg-stone-50 text-stone-900">{children}</body>
    </html>
  )
}
