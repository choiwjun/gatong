# 가통 비서 (Gatong): school notices into a to-do list

Korean schools send parents a steady stream of 가정통신문 (home letters): field trips, after-school sign-ups, lunch fees, consent forms. Each one hides a few things a parent must act on: a reply deadline, an amount and a payment window, items to bring, event dates. They arrive as PDFs, HWP files, phone photos or app messages, and the action items are easy to miss.

Gatong reads one notice and shows only what the parent has to do. Then it **checks every date and amount against the original text** and marks anything it could not confirm in yellow, so the parent knows exactly where to look twice.

Live demo (preview): https://preview-eivb--gatong.amplify.app

## What it does

- Paste the text, or upload a photo or PDF of the notice.
- The extracted fields are **reply** (needed or not, deadline, how), **payments** (one per option when the price depends on a choice), **payment window**, **events** and **items to bring**.
- Each date and amount shows a badge:
  - ✓ when the evidence sentence and the value were found in the source and the printed weekday matches.
  - ⚠ when something does not add up, for example `통신문에는 (화)요일로 적혀 있는데 2025년 11월 17일은 월요일이에요. 2026년이라면 맞아요.` ("The notice prints Tuesday, but 17 Nov 2025 is a Monday. In 2026 it would match.") That is a real kind of typo in school letters, and the "연도 오타" sample shows it.
- One click downloads an `.ics` file with the deadlines and events, each with a reminder the day before.
- A reply draft is built from the checked fields only. The child's name stays in the browser and is never sent.

## How it works

```
browser ──(text, or file as base64)──▶ /api/analyze (Next.js route on Amplify compute)
                                         │
                                         ├─ PDF with a text layer → read the text on the server (unpdf)
                                         ├─ photo or scanned PDF → sent to the model as an image/document
                                         ▼
                                   Amazon Bedrock · Nova 2 Lite (Converse API, forced tool call)
                                         │  JSON matching a zod schema, each field with an evidence quote
                                         ▼
                                   verify.ts (plain code, no model)
                                         ├─ evidence quote is in the source?
                                         ├─ the amount is printed in the source? (handles 18.500원)
                                         └─ the date is printed, and the printed weekday fits the year?
                                         ▼
                                   result cards + ok/warn badges
```

Design choices:

- **The model proposes and code verifies.** The model must quote its evidence. `src/lib/verify.ts` checks quotes, amounts and weekdays with ordinary string and date code, so a confident-sounding mistake still shows up as ⚠.
- **School PDFs are read, not "looked at".** Most school PDFs carry a text layer. Reading it directly is exact. When the model read table-heavy PDFs itself, it misread words and sometimes repeated a table cell until it ran out of tokens. Photos and scans still go to the model, and it returns a transcript that the checks run against.
- **Uploads are sent as base64 text.** The hosting firewall's managed rules flagged the raw bytes of 6 of 13 public PDFs as attacks (HTTP 403). Base64 cannot contain the characters those rules match.
- **Abuse limits.** Every public request calls a paid model, so the route has a per-IP and a daily ceiling (`PER_IP_LIMIT`, `DAILY_LIMIT`).

Built with Next.js 16 (App Router), TypeScript, Tailwind, zod 4, the AWS SDK v3 Bedrock Runtime client, and **AWS Amplify Gen 3** hosting with a Bedrock integration (`aws amplifygen3 integration connect bedrock --arn <Nova 2 Lite inference profile>`). That integration injects `BEDROCK_REGION` and `BEDROCK_MODEL_ID` and scopes the app's IAM session to that model.

## Accuracy: 30 real public notices

We collected 30 notices that schools posted publicly on their homepages (10 elementary, 10 middle and 10 high school notices from 19 schools). We read each one by hand and wrote the expected answers into `eval/answers.csv`. `eval/sources.csv` lists where each notice came from. The notice files themselves are not in this repository; download them from those URLs to rerun the evaluation.

Model: `us.amazon.nova-2-lite-v1:0`, temperature 0. Run on 2026-12-12.

| Field | Text input (30) | Original file: PDF / photo (16) |
|---|---|---|
| Reply needed (Y/N) | 29/30 | 14/16 |
| Reply deadline | 27/30 | 15/16 |
| Amounts (exact set) | 26/30 | 13/16 |
| Payment start date | 30/30 | 14/16 |
| All four fields right | 24/30 | 10/16 |

A field counts as right only when it equals the hand-made answer exactly, and an empty answer must also be empty. Per-notice results are in `eval/results-v3-text.json` and `eval/results-v3-files.json`. Earlier runs (`results-v1.json` and `results-v2.json`) show the first prompt scoring 9/30 on amounts. The two causes were listing free items as 0원 and inventing deadlines, and both are fixed in the prompt and code.

Known misses:
- An amount given only as a unit price (per meal, per unit) is sometimes missed.
- A notice that lists several fees, such as textbook fees in a handbook, can pull in amounts that the parent does not pay.
- A deadline written as a phrase ("by the end of the month") is sometimes turned into a date.
- Photos and scans are harder: the model's reading of small or tilted Korean text has errors, and the checks then show ⚠.

Rerun it:

```bash
npx tsx eval/run-eval.mts <notices-dir> eval/answers.csv eval/results.json           # text files NN.txt
npx tsx eval/run-eval.mts <notices-dir> eval/answers.csv eval/results-files.json --files  # original NN.pdf / NN.jpg
```

## Cost of running

We measured 7 notices: about 2,250–4,100 input tokens and 330–930 output tokens per notice. At the Nova 2 Lite on-demand rate that third-party price trackers list for the US cross-region profile (about $0.33 per 1M input and $2.75 per 1M output tokens; check the [Bedrock pricing page](https://aws.amazon.com/bedrock/pricing/) for current rates), one notice costs roughly **$0.002–0.004**. With the default daily cap of 300 requests, the model cost stays below about $1.20 per day. Hosting is on the Amplify Basic plan.

## Privacy

- Notices are processed in memory and not stored.
- The prompt tells the model not to output names or phone numbers.
- The child's name for the reply draft never leaves the browser.
- The demo samples (햇살초등학교, 햇살중학교) are fictional.
- The evaluation set holds only expected answers and links to public pages.

## Run it yourself

```bash
npm ci
AWS_PROFILE=<profile with Bedrock access> npm run dev   # http://localhost:3000
```

Without `BEDROCK_MODEL_ID` the app uses `us.amazon.nova-2-lite-v1:0` in `us-east-1`.

Deploy on Amplify Gen 3:

```bash
aws amplifygen3 create --name gatong
aws amplifygen3 integration connect bedrock --name notice_ai --app gatong --env preview --env production \
  --arn arn:aws:bedrock:us-east-1:<account>:inference-profile/us.amazon.nova-2-lite-v1:0
aws amplifygen3 deploy            # preview
```

## Limits

- HWP/HWPX files are not read directly. Save as PDF or take a photo.
- One notice per request, up to 3.5 MB.
- The checks can confirm that a date or amount is printed in the notice. They cannot tell whether the model picked the right one for the right purpose, which is what the evaluation above measures.

## License

MIT, see [LICENSE](LICENSE).
