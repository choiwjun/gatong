// Builds src/lib/samples-read.json: each built-in sample, read and translated once by the same code the
// live app runs. A first visit shows a finished result, and tapping a sample opens instantly, with no
// model call and the same answer every time. Rerun after a prompt or sample change:
//   AWS_PROFILE=... AWS_REGION=us-east-1 npx tsx scripts/make-samples.mts
import { writeFileSync } from "node:fs"
import { LANGS } from "../src/lib/i18n"
import { extractNotice } from "../src/lib/extract"
import { SAMPLES } from "../src/lib/samples"
import { translateWords } from "../src/lib/translate"
import { verify } from "../src/lib/verify"
import { wordsOf } from "../src/lib/words"

const read = await Promise.all(
  SAMPLES.map(async ({ text }, i) => {
    const analysis = verify({ extracted: await extractNotice({ text }), sourceText: text, readAs: "paste" })
    const words = wordsOf(analysis)
    const translations = Object.fromEntries(
      await Promise.all(LANGS.filter((l) => l !== "ko").map(async (lang) => [lang, await translateWords({ words, lang })] as const)),
    )
    return { id: `sample-${i + 1}`, savedAt: "2027-03-02T00:00:00.000Z", analysis, child: "", translations }
  }),
)
writeFileSync("src/lib/samples-read.json", JSON.stringify(read, null, 1) + "\n")
console.log(
  JSON.stringify(
    read.map(({ analysis: a, translations }) => ({
      warnings: a.warnings,
      reply: a.extracted.reply.deadline,
      payments: a.payments.map((p) => p.amountKrw),
      window: [a.paymentWindow.start, a.paymentWindow.end],
      events: a.events.map((e) => [e.start, e.end]),
      items: a.items.map((i) => i.item),
      kept: Object.fromEntries(Object.entries(translations).map(([l, t]) => [l, t.keptKorean])),
    })),
    null,
    1,
  ),
)
