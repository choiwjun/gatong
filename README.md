# 가통 비서 (Gatong): school notices into a to-do list

Korean schools send parents a steady stream of 가정통신문 (home letters): field trips, after-school sign-ups, lunch fees, consent forms. Each one hides a few things a parent must act on: a reply deadline, an amount and a payment window, items to bring, event dates. They arrive as PDFs, HWP files, phone photos or app messages, and the action items are easy to miss.

Gatong reads one notice and shows only what the parent has to do. Then it **checks every date and amount against the original text** and marks anything it could not confirm in yellow, so the parent knows exactly where to look twice.

Live demo (preview): https://preview-eivb--gatong.amplify.app

![Gatong reading a sample notice: the to-do cards, a year-typo warning, the source sentence underlined, the same result in Vietnamese and the to-do list](docs/demo.gif)

*The notice in this recording is a sample we wrote, not a real school letter.*

**Try it in one minute:** open the live demo and pick a language. On a first visit, the first sample ("Spot the mistake") is shown already read: the consultation week is printed as 2026, but its weekdays only fit 2027, so the date card shows a yellow ⚠. Tap 📄 to see the sentence in the original. Then tap the field trip sample, press **Find my to-dos** (the samples are read ahead of time, so the result opens at once) and open **My to-dos**. To see a live model call, paste any Korean notice, or edit one character of a sample.

## Who it is for

An illustrative example, not a real user: a mother who moved from Hanoi two years ago has a son in fourth grade. Every week his school sends a notice in Korean, sometimes as a 한글 file her phone cannot open. She can read the dates, but not whether a reply is needed, how much to pay or until when. A translation app gives her a paragraph of loose Vietnamese, and she cannot tell whether "4월 8일" survived it. Gatong gives her the field trip in Vietnamese cards: reply by Thursday 8 April, pay ₩18,500 from 13 to 15 April, bring a packed lunch. Each card has a ✓ that says the date was found in the original, or a yellow ⚠ that tells her to ask the teacher about that one line.

More than 200,000 students from immigrant families attend Korean elementary, middle and high schools: 202,208 on 1 April 2025, about 4% of all students ([2025 basic education statistics, as reported](https://www.hankyung.com/article/2025082884431)). Their parents get the same notices as everyone else.

## What it does

- Paste the text, or upload the notice as a 한글 file (HWP or HWPX), a PDF or a photo.
- The extracted fields are **reply** (needed or not, deadline, how), **payments** (one per option when the price depends on a choice; two options with the same price are shown once), **payment window**, **events** and **items to bring**.
- Each date and amount shows a badge:
  - ✓ when the evidence sentence and the value were found in the source and the printed weekday matches.
  - ⚠ when something does not add up. The "연도 오타" sample prints `2026. 4. 12.(월)` in a letter written in March 2027. 12 April 2026 is a Sunday and 12 April 2027 is a Monday, so the card shows the 2027 date with `통신문에는 2026년으로 인쇄돼 있어요. 요일과 작성일로 보면 오타일 수 있어요.` ("The notice prints the year 2026. From the weekday and the notice date, it may be a typo."). Last year's number left in a template is a real kind of mistake in school letters. A printed weekday that fits no nearby year gets its own ⚠, with the date it probably means.
- **Tap 📄 next to any fact to see where it came from.** The original notice is shown under the results with every quoted sentence underlined, and the tapped one is highlighted and scrolled into view.
- **My to-dos** collects every saved notice into one list, sorted by due date: D-day badges, a checkbox to mark each one done, and one `.ics` file for everything still open. A past date that failed the check says "check the date" instead of "late", because it is more likely a typo than a missed deadline. Notices are saved only in this browser.
- **8 languages** for parents who do not read Korean well: Korean, English, Vietnamese, Chinese, Filipino, Japanese, Russian and Thai. See [Translation](#translation) for what is translated and what is not.
- One click downloads an `.ics` file with the deadlines and events, each with a reminder the day before.
- A reply draft is built from the checked fields only. The child's name stays in the browser and is never sent.
- **One list for several children.** Each saved notice can be labeled with a child's name (kept only in this browser), and My to-dos can be filtered by child.
- Deleting a notice can be undone for a few seconds, and switching the language translates the titles of notices saved earlier.
- A first visit shows a finished example in the reader's language, so the result is visible before anything is pasted.
- **The three samples open instantly.** They were read and translated ahead of time by the same code (`scripts/make-samples.mts`, output in `src/lib/samples-read.json`), so every visitor sees the same result, with no wait and no model cost. The screen says so. A pasted notice, or a sample with one character changed, goes to the model live.

## How it works

```
browser ──(text, or file as base64)──▶ /api/analyze (Next.js route on Amplify compute)
                                         │
                                         ├─ HWP / HWPX → read the text on the server (src/lib/hwp.ts)
                                         ├─ PDF with a text layer → read the text on the server (unpdf)
                                         ├─ photo or scanned PDF → a separate model call copies the text
                                         │    (two readings at once, the first complete one wins)
                                         ▼
                                   Amazon Bedrock · Nova 2 Lite (Converse API, forced tool call)
                                         │  JSON matching a zod schema, each field with an evidence quote
                                         ▼
                                   verify.ts (plain code, no model)
                                         ├─ evidence quote is in the source?
                                         ├─ the amount is printed in the source? (handles 18.500원)
                                         ├─ the date is printed (both ends of a period), and the printed weekday fits the year?
                                         └─ the dates fit together? (deadline not before the notice, end not before start)
                                         ▼
                                   result cards + ok/warn badges
```

Design choices:

- **The model proposes and code verifies.** The model must quote its evidence. `src/lib/verify.ts` checks quotes, amounts and weekdays with ordinary string and date code, so a confident-sounding mistake still shows up as ⚠.
- **한글 files are read directly.** Most schools post notices as HWP. Parents cannot open these on a phone without an app, and a photo of the page loses accuracy. `src/lib/hwp.ts` reads HWP 5.0 (a compound file of UTF-16 text records, including table cells) and HWPX (zipped XML) into plain text. Distribution-locked HWP files get a clear message asking for a PDF or photo.
- **School PDFs are read, not "looked at".** Most school PDFs carry a text layer. Reading it directly is exact. When the model read table-heavy PDFs itself, it misread words and sometimes repeated a table cell until it ran out of tokens.
- **Photos are copied first, then read like text.** A photo or scan goes to the model in its own call that only copies the text, with no extraction rules in sight. The extraction then runs on that copy exactly as on pasted text, and the 📄 view shows the copy with a note that the photo wins if they differ. An earlier version did both in one call, and the model sometimes copied its own instructions into the "original". About one scan reading in five loops on a table cell, so two readings start at once and the first complete one is used.
- **Facts are checked against each other, not only against the text.** A reply deadline or payment date before the notice's printed date, or a period that ends before it starts, gets ⚠ even when each date is printed. A suggested year for a weekday typo must not fall months before the notice was written.
- **Uploads are sent as base64 text.** The hosting firewall's managed rules flagged the raw bytes of 6 of 13 public PDFs as attacks (HTTP 403). Base64 cannot contain the characters those rules match.
- **Every fact keeps its quote.** `src/lib/locate.ts` finds each quote in the original text even when spacing or middle dots differ, so the 📄 button can point at the exact sentence. A quote that cannot be found is reported, never guessed.
- **The summary cannot carry a wrong date.** The one-line summary is free text, so code removes any date or amount from it (`plainSummary` in `verify.ts`). Dates and amounts appear only in the checked cards.
- **Abuse limits.** Every public request calls a paid model, so the route has a per-IP and a daily ceiling (`PER_IP_LIMIT`, default 60, and `DAILY_LIMIT`, default 300; a photo counts 3). When the day's ceiling is reached, the screen says so in the reader's language and the built-in samples keep working. The IP comes from the `CloudFront-Viewer-Address` header, which CloudFront sets itself, not from `X-Forwarded-For`, whose first entry a client can fake.
- **Security headers.** `next.config.ts` sets a Content Security Policy that allows only the app's own origin (no third-party scripts, no framing), HSTS, `nosniff` and a strict referrer policy.

### Translation

A wrong date in a translated notice is worse than no translation. So translation is kept away from the facts:

- **Dates and amounts are never translated by the model.** They are stored as ISO dates and integers and drawn by code in the reader's language (`Intl.DateTimeFormat`, `Intl.NumberFormat`), so a translation cannot change a deadline or a fee.
- **Only the notice's own words go to the model:** title, summary, labels for fees and events, items to bring, and reply choices (`src/lib/words.ts`). The full notice is not sent again.
- **Number guard.** Every translated string must keep the numbers of the Korean string: each amount as often as in the Korean, and each day and month number at least once. A year may be dropped from a date. Numbers in Chinese characters (四, 十二) and separators such as `18 500` or `18.500` are normalized first. A string that fails falls back to Korean, and the screen says so.
- **The Korean stays visible.** Each translated label shows the Korean in small gray text, the Korean summary is one tap away, and the model is told to add the Korean name of a place in parentheses, so a parent can show the screen to a teacher.
- **The reply to the teacher stays in Korean.** The reader sees what it says in their own language below it.
- Check messages, buttons and badges are written by hand for each language (`src/lib/i18n.ts`), not generated.

Built with Next.js 16 (App Router), TypeScript, Tailwind, zod 4, the AWS SDK v3 Bedrock Runtime client, and **AWS Amplify Gen 3** hosting with a Bedrock integration (`aws amplifygen3 integration connect bedrock --arn <Nova 2 Lite inference profile>`). That integration injects `BEDROCK_REGION` and `BEDROCK_MODEL_ID` and scopes the app's IAM session to that model.

## Accuracy

30 real public notices. We collected 30 notices that schools posted publicly on their homepages (10 elementary, 10 middle and 10 high school notices from 19 schools). The AI agent that built this app read each one and wrote the expected answers into `eval/answers.csv`. No person has checked that answer key. `eval/sources.csv` lists where each notice came from. The notice files themselves are not in this repository; download them from those URLs to rerun the evaluation.

The prompt was tuned on these same 30 notices, so they are not a separate test set. Ten new notices are [below](#10-new-notices): all four fields were right on 7 of 10.

Model: `us.amazon.nova-2-lite-v1:0`, temperature 0. Run on 2026-12-19 with the current prompt, one run per mode.

| Field | Pasted text (30) | Original file as posted (30) |
|---|---|---|
| Reply needed (Y/N) | 30/30 | 28/30 |
| Reply deadline | 28/30 | 28/30 |
| Amounts (exact set) | 26/30 | 26/30 |
| Payment start date | 30/30 | 30/30 |
| All four fields right | 24/30 | 23/30 |

The original files are 14 HWP/HWPX, 13 PDF, 2 phone photos and 1 scanned PDF. All three photos and scans get every field right since the text-copy step was split out; before that, one photo missed its fee and payment date.

A field counts as right only when it equals the answer key exactly, and an empty answer must also be empty. Per-notice results are in `eval/results-v7-text.json` and `eval/results-v7-files.json`. The prompt before it (`results-v6-*`, 2026-12-12) also got all four fields right on 24 and 23 notices. Runs are not fully repeatable even at temperature 0: the runs before that (`results-v5-*` and `results-v6-*`) differ on two file fields, and notice 13 got a made-up reply deadline in one of four runs. Earlier runs (`results-v1.json` to `results-v4-*.json`) show the first prompt scoring 9/30 on amounts. The causes were listing free items as 0원, inventing deadlines, and treating a payment deadline as a reply deadline, and all three are fixed in the prompt and code.

Known misses:
- An amount given only as a unit price (per meal, per unit) is sometimes missed.
- A notice that lists several fees, such as textbook fees in a handbook, can pull in amounts that the parent does not pay.
- A deadline written as a phrase ("by the end of the month") is sometimes turned into a date.
- Photos and scans are harder: the copied text has small misreadings (a school name, a word in a table), so a quote may not match exactly and shows ⚠. The checks on a photo compare against the model's copy, not the paper, which the 📄 view says.

### 10 new notices

On 2026-12-19 we scored 10 more notices that were not used for tuning (4 elementary, 3 middle and 3 high school, from 10 schools that are not in the first set). The rules for picking them were written down before opening the notice lists. The AI agent that built this app read each original and wrote the expected answers before any run. No person has checked them. Each mode ran once on commit `ca75ad3`, and these are the first scores.

| Field | Pasted text (10) | Original file (10) |
|---|---|---|
| Reply needed (Y/N) | 9/10 | 9/10 |
| Reply deadline | 10/10 | 10/10 |
| Amounts (exact set) | 8/10 | 8/10 |
| Payment start date | 9/10 | 8/10 |
| All four fields right | 7/10 | 7/10 |

What went wrong:
- **Money the parent does not pay** was listed as a fee: costs in a settlement report (H01, pasted text only, with no warning), prize money on a poster (H02, photo only) and support payments (H03, both).
- **A wrong payment date** came with it in H02 and H03.
- **A survey for parents** was read as needing no reply (H05, both).

**After the fix.** We then changed the prompt and the code because of these misses. The model now names what each amount is (a fee, a prize, support money, an income limit or a settled cost) and the code keeps only fees. A survey for parents now counts as a reply. On the same 10 notices, all four fields were then right on 10 of 10 in both modes. That is a value after looking at these 10, so it is not a test score. 7 of 10 stays the score for new notices. The answers were not changed.

After the first runs we also fixed a bug in the HWPX reader: highlight marks and fixed-width spaces leaked into the text as XML tags. The three HWPX notices of the first set were run again after the fix and kept their scores. The table above was not rerun.

Answers, sources and per-notice results: `eval/answers-holdout10.csv`, `eval/sources-holdout10.csv`, `eval/results-holdout10-text.json`, `eval/results-holdout10-files.json` (first scores), `eval/results-holdout10-after-fix-text.json`, `eval/results-holdout10-after-fix-files.json` (after the fix).

Rerun it:

```bash
npx tsx eval/run-eval.mts <notices-dir> eval/answers.csv eval/results.json           # text files NN.txt
npx tsx eval/run-eval.mts <notices-dir> eval/answers.csv eval/results-files.json --files  # original NN.hwp / .hwpx / .pdf / .jpg
```

## Built with the AWS Agent Toolkit

The app was built by an AI coding agent with the **AWS Amplify skill (`aws-amplify` v3) from the Agent Toolkit for AWS**, installed with `aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code`. The agent used it for the Gen 3 settings in `amplify.jsonc`, the keyless Bedrock integration (`aws amplifygen3 integration connect bedrock`) and every `preview` deploy. The skill also kept production for a person: the agent may deploy `preview`, but waits for the owner's yes before `deploy -e production`. The install record and each step are in [docs/agent-toolkit.md](docs/agent-toolkit.md).

## Cost of running

- **Hosting:** the Amplify Gen 3 Basic plan, which is free.
- **Model price:** Nova 2 Lite in us-east-1 is $0.33 per 1M input tokens and $2.75 per 1M output tokens (AWS Price List API, December 2026; see the [Bedrock pricing page](https://aws.amazon.com/bedrock/pricing/) for current rates).
- **Measured use:** CloudWatch counted 118 calls during testing on 2026-12-12, with 282,231 input and 47,027 output tokens. That is about 2,400 input and 400 output tokens per call, or about **$0.002 per call** ($0.22 for all 118).
- **Calls per notice:** reading pasted text or a 한글/PDF file is one call. A photo or scan is up to three. Showing a notice in another language is one more. The built-in samples cost nothing.
- **Ceiling:** a daily cap of 300 calls keeps the demo near $0.60 a day per server instance at that average. The counter lives in each instance's memory, so it is a soft guard, not a hard budget limit.

## Privacy

- The server processes notices in memory and does not store them.
- Saved notices and to-dos live in this browser's local storage. Deleting a notice removes it and its to-dos.
- Translation sends only the extracted words (title, summary, labels), not the notice.
- The prompt tells the model not to output names or phone numbers.
- The child's name for the reply draft never leaves the browser.
- The demo samples (햇살초등학교, 햇살중학교) are fictional.
- The evaluation set holds only expected answers and links to public pages.

## Run it yourself

```bash
npm ci
AWS_PROFILE=<profile with Bedrock access> npm run dev   # http://localhost:3000
npm test                                                # date and amount checks, no model call
```

Without `BEDROCK_MODEL_ID` the app uses `us.amazon.nova-2-lite-v1:0` in `us-east-1`. After a change to the prompt or the samples, rebuild the pre-read samples with `npx tsx scripts/make-samples.mts` (same profile).

Deploy on Amplify Gen 3:

```bash
aws amplifygen3 create --name gatong
aws amplifygen3 integration connect bedrock --name notice_ai --app gatong --env preview --env production \
  --arn arn:aws:bedrock:us-east-1:<account>:inference-profile/us.amazon.nova-2-lite-v1:0
aws amplifygen3 deploy            # preview
```

## Limits

- Distribution-locked HWP files cannot be read. Save as PDF or take a photo.
- Saved notices stay on one device; there is no account or sync.
- Translations come from a small, fast model. Names of places can come out oddly, which is why the Korean is always shown next to them.
- One notice per request, up to 3.5 MB. Large photos are shrunk in the browser before upload.
- The same fee printed in the text and in a table is kept once, so two options with exactly the same price show as one. None of the 30 evaluation notices has two options at the same price.
- The checks can confirm that a date or amount is printed in the notice. They cannot tell whether the model picked the right one for the right purpose, which is what the evaluation above measures. In the pasted-text run, 4 of the 6 notices with a wrong field showed no ⚠ (4 of 7 with the original files): the wrong amount or date was printed elsewhere in the notice, or a printed amount was missed.

## License

MIT, see [LICENSE](LICENSE).
