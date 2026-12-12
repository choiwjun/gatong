// Builds src/lib/example.json: the year-typo sample, read and translated once, so a first visit shows a
// finished result without calling the model. Rerun after a prompt change:
//   AWS_PROFILE=... AWS_REGION=us-east-1 npx tsx scripts/make-example.mts
import { writeFileSync } from "node:fs"
import { LANGS } from "../src/lib/i18n"
import { extractNotice } from "../src/lib/extract"
import { SAMPLES } from "../src/lib/samples"
import { translateWords } from "../src/lib/translate"
import { verify } from "../src/lib/verify"
import { wordsOf } from "../src/lib/words"

const text = SAMPLES[0].text
const analysis = verify({ extracted: await extractNotice({ text }), sourceText: text, readAs: "paste" })
const words = wordsOf(analysis)
const translations = Object.fromEntries(
  await Promise.all(LANGS.filter((l) => l !== "ko").map(async (lang) => [lang, await translateWords({ words, lang })] as const)),
)
const example = { id: "example", savedAt: "2027-03-31T00:00:00.000Z", analysis, child: "", translations }
writeFileSync("src/lib/example.json", JSON.stringify(example, null, 1) + "\n")
console.log(JSON.stringify({ warnings: analysis.warnings, summary: analysis.extracted.summary, items: analysis.items.map((i) => i.item), kept: Object.fromEntries(Object.entries(translations).map(([l, t]) => [l, t.keptKorean])) }, null, 1))
