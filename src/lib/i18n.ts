import type { Check, ErrorCode } from "./types"

// Screen text for parents who read Korean less easily. Only the notice's own words (title, labels,
// items) go to a model for translation; everything here, and every date and amount, is drawn by code
// from checked values, so a translation can never change a deadline or a fee.

export const LANGS = ["ko", "en", "vi", "zh", "tl", "ja", "ru", "th"] as const
export type Lang = (typeof LANGS)[number]

export const LANG_NAMES: Record<Lang, string> = {
  ko: "한국어",
  en: "English",
  vi: "Tiếng Việt",
  zh: "简体中文",
  tl: "Filipino",
  ja: "日本語",
  ru: "Русский",
  th: "ภาษาไทย",
}

// The model is told the language by its English name.
export const LANG_ENGLISH: Record<Lang, string> = {
  ko: "Korean",
  en: "English",
  vi: "Vietnamese",
  zh: "Simplified Chinese",
  tl: "Filipino (Tagalog)",
  ja: "Japanese",
  ru: "Russian",
  th: "Thai",
}

// Thai defaults to the Buddhist calendar; a Korean notice uses the Gregorian year.
const LOCALE: Record<Lang, string> = {
  ko: "ko-KR",
  en: "en-US",
  vi: "vi-VN",
  zh: "zh-CN",
  tl: "fil-PH",
  ja: "ja-JP",
  ru: "ru-RU",
  th: "th-TH-u-ca-gregory",
}

export const isLang = (v: unknown): v is Lang => typeof v === "string" && (LANGS as readonly string[]).includes(v)

const KO_WEEKDAYS = "일월화수목금토"

const utc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function fmtDate(iso: string, lang: Lang): string {
  const date = utc(iso)
  if (lang === "ko") return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일(${KO_WEEKDAYS[date.getUTCDay()]})`
  return new Intl.DateTimeFormat(LOCALE[lang], { year: "numeric", month: "short", day: "numeric", weekday: "short", timeZone: "UTC" }).format(date)
}

export function fmtRange(start: string, end: string | null, lang: Lang): string {
  return end && end !== start ? `${fmtDate(start, lang)} ~ ${fmtDate(end, lang)}` : fmtDate(start, lang)
}

export function fmtWon(n: number, lang: Lang): string {
  if (lang === "ko") return `${n.toLocaleString("ko-KR")}원`
  return new Intl.NumberFormat(LOCALE[lang], { style: "currency", currency: "KRW" }).format(n)
}

function weekdayName(index: number, lang: Lang): string {
  if (lang === "ko") return `${KO_WEEKDAYS[index]}요일`
  // 2023-01-01 was a Sunday.
  return new Intl.DateTimeFormat(LOCALE[lang], { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + index)))
}

function monthDay(month: number, day: number, lang: Lang): string {
  if (lang === "ko") return `${month}월 ${day}일`
  return new Intl.DateTimeFormat(LOCALE[lang], { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2024, month - 1, day)))
}

type GlossInput = { child: boolean; title: string; choice: string; payRange: string | null; note: string }

export type Dict = {
  tagline: string
  accuracyLink: string
  intro: string
  tabRead: string
  tabBoard: string
  langLabel: string
  samplePrefix: string
  // One label per entry in SAMPLES, in the same order. null keeps the Korean label.
  sampleLabels: readonly [string, string, string] | null
  placeholder: string
  upload: string
  analyze: string
  reading: string
  privacy: string
  allFound: string
  someWarn: (n: number) => string
  checkedAgainstFile: string
  reply: string
  replyBy: (date: string) => string
  replyNoDeadline: string
  noReply: string
  money: string
  pay: (range: string) => string
  dates: string
  items: string
  addCalendar: (n: number) => string
  replyDraft: string
  childName: string
  pickChoice: string
  replyContent: string
  addNote: string
  copy: string
  copied: string
  draftStaysKorean: string
  original: string
  originalHint: string
  originalFromPhoto: string
  showInOriginal: string
  notInText: string
  translating: string
  translateFailed: string
  translationKeptKorean: string
  koreanSummary: string
  boardEmpty: string
  boardHint: string
  overdue: (days: number) => string
  checkDate: string
  today: string
  dday: (days: number) => string
  noDate: string
  doneSection: (n: number) => string
  replyTodo: string
  payTodo: string
  openNotice: string
  deleteNotice: string
  deleted: string
  undo: string
  childFor: string
  allChildren: string
  probably: (date: string) => string
  exampleTitle: string
  exampleHint: string
  preRead: string
  exportAll: (n: number) => string
  savedNotices: (n: number) => string
  check: (c: Check) => string
  errors: Record<ErrorCode, string>
  gloss: (g: GlossInput) => string[]
}

const ko: Dict = {
  tagline: "가정통신문, 할 일만 뽑아 드려요",
  accuracyLink: "공개 가정통신문 30장으로 잰 정확도",
  intro: "회신 마감 · 낼 돈 · 준비물 · 행사 날짜를 찾고, 원문과 한 번 더 대조해서 틀릴 수 있는 곳은 노란색으로 알려 줘요. 회신 문구와 달력 알림까지 만들어 드려요.",
  tabRead: "통신문 읽기",
  tabBoard: "내 할 일",
  langLabel: "언어",
  samplePrefix: "예시",
  sampleLabels: null,
  placeholder: "가정통신문 글을 붙여 넣으세요. (e알리미·학교 앱에서 복사)",
  upload: "사진·PDF·한글 파일 올리기",
  analyze: "할 일 뽑기",
  reading: "읽는 중…",
  privacy: "통신문은 서버에 저장하지 않고 이 기기에만 남아요. 자녀 이름은 서버로 가지 않아요.",
  allFound: "모든 날짜와 금액을 원문에서 찾았어요.",
  someWarn: (n) => `⚠ 원문과 다시 봐야 할 곳이 ${n}개 있어요.`,
  checkedAgainstFile: "(파일에서 읽은 글자와 대조했어요)",
  reply: "회신",
  replyBy: (d) => `${d}까지 회신`,
  replyNoDeadline: "회신 필요 (마감일 없음)",
  noReply: "회신할 것 없어요.",
  money: "낼 돈",
  pay: (r) => `납부 ${r}`,
  dates: "날짜",
  items: "준비물",
  addCalendar: (n) => `📅 달력에 넣기 (${n}개, 하루 전 알림)`,
  replyDraft: "회신 문구",
  childName: "자녀 이름 (선택, 서버로 안 보냄)",
  pickChoice: "선택지 고르기",
  replyContent: "회신 내용 (예: 참가)",
  addNote: "덧붙일 말 (선택)",
  copy: "복사하기",
  copied: "복사했어요",
  draftStaysKorean: "",
  original: "원문",
  originalHint: "항목 옆 '원문'을 누르면 근거 문장에 밑줄이 쳐져요.",
  originalFromPhoto: "AI가 사진에서 읽은 글자예요. 사진과 다르면 사진이 맞아요.",
  showInOriginal: "원문",
  notInText: "이 근거는 원문에서 찾지 못했어요.",
  translating: "번역하는 중…",
  translateFailed: "번역하지 못해서 한국어로 보여 드려요.",
  translationKeptKorean: "",
  koreanSummary: "",
  boardEmpty: "아직 읽은 통신문이 없어요.",
  boardHint: "통신문을 읽으면 회신 마감·납부·행사가 여기에 날짜순으로 모여요.",
  overdue: (d) => `${d}일 지남`,
  checkDate: "날짜 확인 필요",
  today: "오늘",
  dday: (d) => `D-${d}`,
  noDate: "날짜 없음",
  doneSection: (n) => `끝낸 일 ${n}개`,
  replyTodo: "회신",
  payTodo: "납부",
  openNotice: "통신문 보기",
  deleteNotice: "삭제",
  deleted: "통신문을 지웠어요.",
  undo: "되돌리기",
  childFor: "어느 아이 거예요? (선택, 이 기기에만 저장)",
  allChildren: "전체",
  probably: (d) => `맞는 날짜는 아마 ${d}`,
  exampleTitle: "예시: 이렇게 읽어 드려요",
  exampleHint: "아래는 예시 통신문을 읽은 결과예요. 위에서 예시를 고르거나 내 통신문을 넣어 보세요.",
  preRead: "이 예시는 앱과 같은 코드로 미리 읽어 둬서 바로 열려요. 직접 넣은 통신문은 지금 새로 읽어요.",
  exportAll: (n) => `📅 남은 일 전부 달력에 넣기 (${n}개)`,
  savedNotices: (n) => `저장된 통신문 ${n}장`,
  check: (c) => {
    switch (c.reason) {
      case "found":
        return c.weekday === null ? "원문에서 확인" : `원문에서 확인 (${weekdayName(c.weekday, "ko")}까지 일치)`
      case "found-dotted":
        return "원문에서 확인 (쉼표 대신 마침표로 적힌 금액)"
      case "found-elsewhere":
        return "원문 다른 곳에서 확인"
      case "nothing-to-check":
        return "확인할 것 없음"
      case "date-missing":
        return `통신문에서 ${c.month}월 ${c.day}일을 찾지 못했어요. 원문을 확인해 주세요.`
      case "weekday-mismatch":
        return `통신문에는 ${weekdayName(c.printed, "ko")}로 적혀 있는데 ${fmtDate(c.iso, "ko")}이에요.${c.fitsYear ? ` ${c.fitsYear}년이라면 맞아요.` : ""}`
      case "year-mismatch":
        return `통신문에는 ${c.printedYear}년으로 인쇄돼 있어요.${c.likelyTypo ? " 요일과 작성일로 보면 오타일 수 있어요." : ""}`
      case "amount-missing":
        return `통신문에서 ${fmtWon(c.amount, "ko")}을 찾지 못했어요.`
      case "reply-without-deadline":
        return "회신은 필요한데 마감일이 적혀 있지 않아요. 담임 선생님께 확인해 보세요."
      case "evidence-missing":
        return "근거 문장을 원문에서 찾지 못했어요."
      case "before-notice":
        return `통신문 작성일(${fmtDate(c.notice, "ko")})보다 앞선 날짜예요. 날짜를 다시 확인해 주세요.`
      case "end-before-start":
        return "끝나는 날이 시작하는 날보다 앞서요. 날짜를 다시 확인해 주세요."
      default: {
        const _exhaustive: never = c
        return String(_exhaustive)
      }
    }
  },
  errors: {
    "bad-request": "요청을 읽지 못했어요. 통신문 글이나 파일을 넣어 주세요.",
    "too-short": "글이 너무 짧아요. 통신문 전체를 붙여 넣어 주세요.",
    "text-too-long": "글이 너무 길어요. 통신문 한 장 분량만 넣어 주세요.",
    "file-too-big": "파일이 3.5MB보다 커요. 사진을 조금 작게 찍어 주세요.",
    "locked": "암호가 걸렸거나 배포용으로 잠긴 한글 파일이에요. 화면을 찍어서 사진으로 올려 주세요.",
    "unsupported": "사진(JPG·PNG), PDF, 한글(HWP·HWPX) 파일만 읽을 수 있어요.",
    "daily-limit": "오늘 실시간 데모 사용량이 다 찼어요. 위의 예시는 계속 열 수 있어요. 내 통신문은 내일 다시 넣어 주세요.",
    "unreadable-photo": "사진에서 글자를 읽지 못했어요. 통신문이 화면에 꽉 차게, 밝은 곳에서 다시 찍어 주세요.",
    "server": "통신문을 읽다가 문제가 생겼어요. 잠시 후 다시 해 주세요.",
    "network": "인터넷 연결을 확인해 주세요.",
    "bad-result": "결과를 읽지 못했어요. 다시 해 주세요.",
  },
  gloss: () => [],
}

// One table per language for the checks keeps every variant visible in one place.
type CheckWords = {
  found: string
  weekdayMatches: (weekday: string) => string
  dotted: string
  elsewhere: string
  nothing: string
  dateMissing: (md: string) => string
  weekdayMismatch: (printed: string, date: string, fitsYear: number | null) => string
  yearMismatch: (year: number, typo: boolean) => string
  amountMissing: (amount: string) => string
  replyNoDeadline: string
  evidenceMissing: string
  beforeNotice: (notice: string) => string
  endBeforeStart: string
}

function checkText(w: CheckWords, lang: Lang) {
  return (c: Check): string => {
    switch (c.reason) {
      case "found":
        return c.weekday === null ? w.found : w.weekdayMatches(weekdayName(c.weekday, lang))
      case "found-dotted":
        return w.dotted
      case "found-elsewhere":
        return w.elsewhere
      case "nothing-to-check":
        return w.nothing
      case "date-missing":
        return w.dateMissing(monthDay(c.month, c.day, lang))
      case "weekday-mismatch":
        return w.weekdayMismatch(weekdayName(c.printed, lang), fmtDate(c.iso, lang), c.fitsYear)
      case "year-mismatch":
        return w.yearMismatch(c.printedYear, c.likelyTypo)
      case "amount-missing":
        return w.amountMissing(fmtWon(c.amount, lang))
      case "reply-without-deadline":
        return w.replyNoDeadline
      case "evidence-missing":
        return w.evidenceMissing
      case "before-notice":
        return w.beforeNotice(fmtDate(c.notice, lang))
      case "end-before-start":
        return w.endBeforeStart
      default: {
        const _exhaustive: never = c
        return String(_exhaustive)
      }
    }
  }
}

const en: Dict = {
  tagline: "Can't read your child's school notice? Get a checked to-do list in your language.",
  accuracyLink: "Accuracy measured on 30 public school notices",
  intro: "Finds reply deadlines, fees, things to bring and event dates, then checks each one against the original notice and marks in yellow anything that may be wrong. It also drafts the reply and calendar reminders.",
  tabRead: "Read a notice",
  tabBoard: "My to-dos",
  langLabel: "Language",
  samplePrefix: "Sample",
  sampleLabels: ["Spot the mistake (year typo)", "Field trip (reply + fee)", "After-school classes (pick one)"],
  placeholder: "Paste the school notice text here (copy it from the school app).",
  upload: "Upload a photo, PDF or HWP file",
  analyze: "Find my to-dos",
  reading: "Reading…",
  privacy: "Notices stay on this device, not on the server. Your child's name never leaves this screen.",
  allFound: "Every date and amount was found in the notice.",
  someWarn: (n) => `⚠ ${n} ${n === 1 ? "thing needs" : "things need"} a second look in the original.`,
  checkedAgainstFile: "(checked against the text read from the file)",
  reply: "Reply",
  replyBy: (d) => `Reply by ${d}`,
  replyNoDeadline: "Reply needed (no deadline given)",
  noReply: "Nothing to send back.",
  money: "Money to pay",
  pay: (r) => `Payment: ${r}`,
  dates: "Dates",
  items: "Things to bring",
  addCalendar: (n) => `📅 Add to calendar (${n}, reminder the day before)`,
  replyDraft: "Reply message",
  childName: "Child's name (optional, never sent)",
  pickChoice: "Choose an option",
  replyContent: "Your answer (e.g. 참가 = will attend)",
  addNote: "Anything to add (optional)",
  copy: "Copy",
  copied: "Copied",
  draftStaysKorean: "The message stays in Korean for the teacher. It says:",
  original: "Original notice",
  originalHint: "Tap “Source” next to an item to underline the sentence it came from.",
  originalFromPhoto: "This is the text the AI read from your photo. If it differs, the photo is right.",
  showInOriginal: "Source",
  notInText: "This sentence could not be found in the original.",
  translating: "Translating…",
  translateFailed: "Translation failed, so this is shown in Korean.",
  translationKeptKorean: "A number changed in translation, so the Korean is shown.",
  koreanSummary: "Korean summary",
  boardEmpty: "No notices yet.",
  boardHint: "Read a notice and its replies, payments and events gather here by date.",
  overdue: (d) => `${d} ${d === 1 ? "day" : "days"} late`,
  checkDate: "Check the date",
  today: "Today",
  dday: (d) => `in ${d} ${d === 1 ? "day" : "days"}`,
  noDate: "No date",
  doneSection: (n) => `Done (${n})`,
  replyTodo: "Reply",
  payTodo: "Pay",
  openNotice: "Open notice",
  deleteNotice: "Delete",
  deleted: "Notice deleted.",
  undo: "Undo",
  childFor: "Which child? (optional, stays on this device)",
  allChildren: "All",
  probably: (d) => `Probably ${d}`,
  exampleTitle: "Example: what you get",
  exampleHint: "This is a sample notice, already read. Pick a sample above or paste your own.",
  preRead: "This sample was read ahead of time by the same code, so it opens instantly. A notice you paste is read live.",
  exportAll: (n) => `📅 Add all open to-dos to calendar (${n})`,
  savedNotices: (n) => `${n} saved ${n === 1 ? "notice" : "notices"}`,
  check: checkText(
    {
      found: "Found in the notice",
      weekdayMatches: (w) => `Found in the notice (${w} matches too)`,
      dotted: "Found in the notice (written with a period instead of a comma)",
      elsewhere: "Found elsewhere in the notice",
      nothing: "Nothing to check",
      dateMissing: (md) => `${md} was not found in the notice. Please check the original.`,
      weekdayMismatch: (p, d, y) => `The notice says ${p}, but the date is ${d}.${y ? ` It fits the year ${y}.` : ""}`,
      yearMismatch: (y, t) => `The notice prints the year ${y}.${t ? " From the weekday and the notice date, it may be a typo." : ""}`,
      amountMissing: (a) => `${a} was not found in the notice.`,
      replyNoDeadline: "A reply is needed, but no deadline is written. Ask the homeroom teacher.",
      evidenceMissing: "The source sentence was not found in the notice.",
      beforeNotice: (n) => `This date is before the notice was written (${n}). Please check it.`,
      endBeforeStart: "The end date is before the start date. Please check it.",
    },
    "en",
  ),
  errors: {
    "bad-request": "The request could not be read. Paste the notice text or add a file.",
    "too-short": "That is too short. Paste the whole notice.",
    "text-too-long": "That is too long. Paste one notice only.",
    "file-too-big": "The file is larger than 3.5 MB. Take a smaller photo.",
    "locked": "This HWP file is locked. Take a screenshot and upload it as a photo.",
    "unsupported": "Only photos (JPG, PNG), PDF and HWP/HWPX files can be read.",
    "daily-limit": "Today's live demo limit is used up. The samples above still open. Please try your own notice tomorrow.",
    "unreadable-photo": "No text could be read from the photo. Fill the screen with the notice and take it in good light.",
    "server": "Something went wrong while reading the notice. Please try again in a moment.",
    "network": "Check your internet connection.",
    "bad-result": "The result could not be read. Please try again.",
  },
  gloss: (g) => [
    g.child ? "Hello, teacher. I am the parent of [your child]." : "Hello, teacher. I am a parent.",
    `I received the notice “${g.title}”.`,
    ...(g.choice ? [`My answer: ${g.choice}.`] : []),
    ...(g.payRange ? [`I will pay during the payment period, ${g.payRange}.`] : []),
    ...(g.note ? [`(your note) ${g.note}`] : []),
    "Thank you.",
  ],
}

const vi: Dict = {
  tagline: "Khó đọc thông báo của trường? Nhận danh sách việc cần làm đã kiểm tra, bằng tiếng của bạn.",
  accuracyLink: "Độ chính xác đo trên 30 thông báo công khai",
  intro: "Tìm hạn trả lời, tiền cần đóng, đồ cần mang và ngày sự kiện, rồi đối chiếu từng mục với bản gốc và tô vàng chỗ có thể sai. Ứng dụng còn soạn sẵn tin trả lời và nhắc lịch.",
  tabRead: "Đọc thông báo",
  tabBoard: "Việc cần làm",
  langLabel: "Ngôn ngữ",
  samplePrefix: "Ví dụ",
  sampleLabels: ["Lỗi năm (demo kiểm tra)", "Dã ngoại (phản hồi + phí)", "Lớp sau giờ học (chọn một)"],
  placeholder: "Dán nội dung thông báo của trường vào đây (sao chép từ ứng dụng của trường).",
  upload: "Tải lên ảnh, PDF hoặc tệp HWP",
  analyze: "Tìm việc cần làm",
  reading: "Đang đọc…",
  privacy: "Thông báo chỉ lưu trên thiết bị này, không lưu trên máy chủ. Tên con không rời khỏi màn hình này.",
  allFound: "Đã tìm thấy mọi ngày và số tiền trong thông báo.",
  someWarn: (n) => `⚠ Có ${n} chỗ cần xem lại trong bản gốc.`,
  checkedAgainstFile: "(đã đối chiếu với chữ đọc từ tệp)",
  reply: "Trả lời",
  replyBy: (d) => `Trả lời trước ${d}`,
  replyNoDeadline: "Cần trả lời (không ghi hạn)",
  noReply: "Không cần gửi lại gì.",
  money: "Tiền cần đóng",
  pay: (r) => `Đóng tiền: ${r}`,
  dates: "Ngày",
  items: "Đồ cần mang",
  addCalendar: (n) => `📅 Thêm vào lịch (${n}, nhắc trước một ngày)`,
  replyDraft: "Tin nhắn trả lời",
  childName: "Tên con (không bắt buộc, không gửi đi)",
  pickChoice: "Chọn một mục",
  replyContent: "Câu trả lời (vd: 참가 = tham gia)",
  addNote: "Ghi thêm (không bắt buộc)",
  copy: "Sao chép",
  copied: "Đã sao chép",
  draftStaysKorean: "Tin nhắn được giữ bằng tiếng Hàn để gửi giáo viên. Nội dung là:",
  original: "Bản gốc",
  originalHint: "Bấm “Nguồn” bên cạnh một mục để gạch chân câu gốc.",
  originalFromPhoto: "Đây là chữ AI đọc từ ảnh. Nếu khác, hãy tin theo ảnh.",
  showInOriginal: "Nguồn",
  notInText: "Không tìm thấy câu này trong bản gốc.",
  translating: "Đang dịch…",
  translateFailed: "Không dịch được nên hiển thị bằng tiếng Hàn.",
  translationKeptKorean: "Một con số bị thay đổi khi dịch nên hiển thị tiếng Hàn.",
  koreanSummary: "Tóm tắt bằng tiếng Hàn",
  boardEmpty: "Chưa có thông báo nào.",
  boardHint: "Khi đọc thông báo, các việc trả lời, đóng tiền, sự kiện sẽ được xếp ở đây theo ngày.",
  overdue: (d) => `Trễ ${d} ngày`,
  checkDate: "Kiểm tra ngày",
  today: "Hôm nay",
  dday: (d) => `Còn ${d} ngày`,
  noDate: "Không có ngày",
  doneSection: (n) => `Đã xong (${n})`,
  replyTodo: "Trả lời",
  payTodo: "Đóng tiền",
  openNotice: "Xem thông báo",
  deleteNotice: "Xóa",
  deleted: "Đã xóa thông báo.",
  undo: "Hoàn tác",
  childFor: "Của con nào? (không bắt buộc, chỉ lưu trên máy này)",
  allChildren: "Tất cả",
  probably: (d) => `Có lẽ là ${d}`,
  exampleTitle: "Ví dụ: kết quả trông như thế này",
  exampleHint: "Đây là một thông báo mẫu đã được đọc. Chọn mẫu ở trên hoặc dán thông báo của bạn.",
  preRead: "Mẫu này đã được đọc trước bằng cùng mã nên mở ngay. Thông báo bạn dán vào sẽ được đọc trực tiếp.",
  exportAll: (n) => `📅 Thêm mọi việc còn lại vào lịch (${n})`,
  savedNotices: (n) => `${n} thông báo đã lưu`,
  check: checkText(
    {
      found: "Có trong thông báo",
      weekdayMatches: (w) => `Có trong thông báo (khớp cả ${w})`,
      dotted: "Có trong thông báo (số tiền viết bằng dấu chấm thay dấu phẩy)",
      elsewhere: "Có ở chỗ khác trong thông báo",
      nothing: "Không có gì để kiểm tra",
      dateMissing: (md) => `Không tìm thấy ngày ${md} trong thông báo. Hãy xem bản gốc.`,
      weekdayMismatch: (p, d, y) => `Thông báo ghi ${p}, nhưng ngày đó là ${d}.${y ? ` Nếu là năm ${y} thì đúng.` : ""}`,
      yearMismatch: (y, t) => `Thông báo in năm ${y}.${t ? " Theo thứ trong tuần và ngày viết, có thể là lỗi in." : ""}`,
      amountMissing: (a) => `Không tìm thấy ${a} trong thông báo.`,
      replyNoDeadline: "Cần trả lời nhưng không ghi hạn. Hãy hỏi giáo viên chủ nhiệm.",
      evidenceMissing: "Không tìm thấy câu gốc trong thông báo.",
      beforeNotice: (n) => `Ngày này sớm hơn ngày viết thông báo (${n}). Vui lòng kiểm tra lại.`,
      endBeforeStart: "Ngày kết thúc sớm hơn ngày bắt đầu. Vui lòng kiểm tra lại.",
    },
    "vi",
  ),
  errors: {
    "bad-request": "Không đọc được yêu cầu. Hãy dán nội dung thông báo hoặc thêm tệp.",
    "too-short": "Nội dung quá ngắn. Hãy dán toàn bộ thông báo.",
    "text-too-long": "Nội dung quá dài. Chỉ dán một thông báo.",
    "file-too-big": "Tệp lớn hơn 3,5 MB. Hãy chụp ảnh nhỏ hơn.",
    "locked": "Tệp HWP này bị khóa. Hãy chụp màn hình và tải lên dưới dạng ảnh.",
    "unsupported": "Chỉ đọc được ảnh (JPG, PNG), PDF và tệp HWP/HWPX.",
    "daily-limit": "Hôm nay đã dùng hết lượt thử trực tiếp. Các mẫu ở trên vẫn mở được. Vui lòng thử thông báo của bạn vào ngày mai.",
    "unreadable-photo": "Không đọc được chữ trong ảnh. Hãy chụp thông báo đầy màn hình, ở nơi đủ sáng.",
    "server": "Đã có lỗi khi đọc thông báo. Vui lòng thử lại sau ít phút.",
    "network": "Hãy kiểm tra kết nối internet.",
    "bad-result": "Không đọc được kết quả. Vui lòng thử lại.",
  },
  gloss: (g) => [
    g.child ? "Chào cô/thầy. Tôi là phụ huynh của [tên con]." : "Chào cô/thầy. Tôi là phụ huynh.",
    `Tôi đã nhận thông báo “${g.title}”.`,
    ...(g.choice ? [`Tôi trả lời: ${g.choice}.`] : []),
    ...(g.payRange ? [`Tôi sẽ đóng tiền trong thời hạn ${g.payRange}.`] : []),
    ...(g.note ? [`(ghi chú của bạn) ${g.note}`] : []),
    "Cảm ơn cô/thầy.",
  ],
}

const zh: Dict = {
  tagline: "看不懂孩子的学校通知？用你的语言，得到核对过的待办清单。",
  accuracyLink: "基于30份公开学校通知的准确率",
  intro: "找出回执截止日、要交的钱、要带的东西和活动日期，再逐项与通知原文核对，可能有误的地方用黄色标出。还会帮你写好回复并加入日历提醒。",
  tabRead: "看通知",
  tabBoard: "我的待办",
  langLabel: "语言",
  samplePrefix: "示例",
  sampleLabels: ["年份笔误（核对演示）", "实地体验学习（回执+缴费）", "课后班报名（多选一）"],
  placeholder: "把学校通知的文字粘贴到这里（从学校应用中复制）。",
  upload: "上传照片、PDF 或 HWP 文件",
  analyze: "找出要做的事",
  reading: "正在读取…",
  privacy: "通知只保存在这台设备上，不存到服务器。孩子的名字不会离开这个页面。",
  allFound: "所有日期和金额都在通知原文中找到了。",
  someWarn: (n) => `⚠ 有 ${n} 处需要对照原文再看一下。`,
  checkedAgainstFile: "（已与文件中读取的文字核对）",
  reply: "回执",
  replyBy: (d) => `${d} 前回复`,
  replyNoDeadline: "需要回复（未写截止日期）",
  noReply: "不需要回复。",
  money: "要交的钱",
  pay: (r) => `缴费：${r}`,
  dates: "日期",
  items: "要带的东西",
  addCalendar: (n) => `📅 加入日历（${n} 项，提前一天提醒）`,
  replyDraft: "回复内容",
  childName: "孩子名字（可选，不会发送）",
  pickChoice: "选择一项",
  replyContent: "回复内容（例：참가 = 参加）",
  addNote: "补充说明（可选）",
  copy: "复制",
  copied: "已复制",
  draftStaysKorean: "回复用韩语写给老师，意思是：",
  original: "通知原文",
  originalHint: "点项目旁边的“原文”，会在原句下划线。",
  originalFromPhoto: "这是 AI 从照片中读出的文字。如有不同，以照片为准。",
  showInOriginal: "原文",
  notInText: "在原文中没有找到这句话。",
  translating: "正在翻译…",
  translateFailed: "翻译失败，以韩语显示。",
  translationKeptKorean: "翻译中数字有变化，因此显示韩语原文。",
  koreanSummary: "韩语摘要",
  boardEmpty: "还没有通知。",
  boardHint: "读过的通知中的回执、缴费、活动会按日期汇总在这里。",
  overdue: (d) => `已过 ${d} 天`,
  checkDate: "请核对日期",
  today: "今天",
  dday: (d) => `还有 ${d} 天`,
  noDate: "无日期",
  doneSection: (n) => `已完成（${n}）`,
  replyTodo: "回执",
  payTodo: "缴费",
  openNotice: "查看通知",
  deleteNotice: "删除",
  deleted: "已删除通知。",
  undo: "撤销",
  childFor: "是哪个孩子的？（可选，只存在这台设备上）",
  allChildren: "全部",
  probably: (d) => `可能是 ${d}`,
  exampleTitle: "示例：结果是这样的",
  exampleHint: "这是一份已读好的示例通知。可以在上方选示例，或粘贴你自己的通知。",
  preRead: "这个示例已用同一套程序提前读好，所以能立即打开。你粘贴的通知会实时读取。",
  exportAll: (n) => `📅 把所有未完成事项加入日历（${n}）`,
  savedNotices: (n) => `已保存 ${n} 份通知`,
  check: checkText(
    {
      found: "已在原文中找到",
      weekdayMatches: (w) => `已在原文中找到（${w}也一致）`,
      dotted: "已在原文中找到（金额用句点代替逗号）",
      elsewhere: "在原文其他地方找到",
      nothing: "无需核对",
      dateMissing: (md) => `原文中没有找到${md}。请查看原文。`,
      weekdayMismatch: (p, d, y) => `通知上写的是${p}，但这一天是${d}。${y ? `如果是 ${y} 年则正确。` : ""}`,
      yearMismatch: (y, t) => `通知上印的是 ${y} 年。${t ? "从星期和发文日期看，可能是印错了。" : ""}`,
      amountMissing: (a) => `原文中没有找到 ${a}。`,
      replyNoDeadline: "需要回复，但没有写截止日期。请问班主任。",
      evidenceMissing: "原文中没有找到依据句子。",
      beforeNotice: (n) => `这个日期早于通知的发布日期（${n}）。请再确认一下。`,
      endBeforeStart: "结束日期早于开始日期。请再确认一下。",
    },
    "zh",
  ),
  errors: {
    "bad-request": "无法读取请求。请粘贴通知内容或上传文件。",
    "too-short": "内容太短。请粘贴完整的通知。",
    "text-too-long": "内容太长。请只粘贴一份通知。",
    "file-too-big": "文件超过 3.5 MB。请拍一张小一点的照片。",
    "locked": "这个 HWP 文件已加密。请截图后以照片上传。",
    "unsupported": "只能读取照片（JPG、PNG）、PDF 和 HWP/HWPX 文件。",
    "daily-limit": "今天的实时试用次数已用完。上方的示例仍可打开。请明天再试你自己的通知。",
    "unreadable-photo": "无法从照片中读出文字。请让通知占满画面，在光线充足处拍摄。",
    "server": "读取通知时出了问题。请稍后再试。",
    "network": "请检查网络连接。",
    "bad-result": "无法读取结果。请再试一次。",
  },
  gloss: (g) => [
    g.child ? "老师您好，我是［孩子名字］的家长。" : "老师您好，我是学生家长。",
    `已收到《${g.title}》通知。`,
    ...(g.choice ? [`我的回复：${g.choice}。`] : []),
    ...(g.payRange ? [`我会在缴费期间（${g.payRange}）准备好费用。`] : []),
    ...(g.note ? [`（您的补充）${g.note}`] : []),
    "谢谢。",
  ],
}

const tl: Dict = {
  tagline: "Hirap basahin ang abiso ng paaralan? Kumuha ng nasuring listahan ng gagawin sa sarili mong wika.",
  accuracyLink: "Katumpakan sa 30 pampublikong abiso ng paaralan",
  intro: "Hinahanap ang deadline ng sagot, babayaran, dadalhin at petsa ng event, saka sinusuri ang bawat isa laban sa orihinal na abiso at minamarkahan ng dilaw ang maaaring mali. Gumagawa rin ng sagot at paalala sa calendar.",
  tabRead: "Basahin ang abiso",
  tabBoard: "Mga gagawin",
  langLabel: "Wika",
  samplePrefix: "Halimbawa",
  sampleLabels: ["Maling taon (demo ng pagsuri)", "Field trip (sagot + bayad)", "After-school na klase (pumili ng isa)"],
  placeholder: "I-paste dito ang teksto ng abiso ng paaralan (kopyahin mula sa app ng paaralan).",
  upload: "Mag-upload ng larawan, PDF o HWP file",
  analyze: "Hanapin ang mga gagawin",
  reading: "Binabasa…",
  privacy: "Nasa device na ito lang ang mga abiso, wala sa server. Hindi umaalis sa screen na ito ang pangalan ng anak mo.",
  allFound: "Nakita sa abiso ang lahat ng petsa at halaga.",
  someWarn: (n) => `⚠ May ${n} bahagi na dapat tingnang muli sa orihinal.`,
  checkedAgainstFile: "(sinuri laban sa tekstong nabasa mula sa file)",
  reply: "Sagot",
  replyBy: (d) => `Sumagot bago ang ${d}`,
  replyNoDeadline: "Kailangang sumagot (walang nakasulat na deadline)",
  noReply: "Walang kailangang ibalik.",
  money: "Babayaran",
  pay: (r) => `Bayad: ${r}`,
  dates: "Mga petsa",
  items: "Mga dadalhin",
  addCalendar: (n) => `📅 Idagdag sa calendar (${n}, paalala isang araw bago)`,
  replyDraft: "Mensaheng sagot",
  childName: "Pangalan ng anak (opsyonal, hindi ipinapadala)",
  pickChoice: "Pumili ng opsyon",
  replyContent: "Sagot mo (hal. 참가 = sasali)",
  addNote: "Idagdag pa (opsyonal)",
  copy: "Kopyahin",
  copied: "Nakopya na",
  draftStaysKorean: "Nananatiling Korean ang mensahe para sa guro. Ang sinasabi nito:",
  original: "Orihinal na abiso",
  originalHint: "Pindutin ang “Pinagmulan” sa tabi ng item para salungguhitan ang pangungusap.",
  originalFromPhoto: "Ito ang tekstong nabasa ng AI mula sa larawan. Kung iba, ang larawan ang tama.",
  showInOriginal: "Pinagmulan",
  notInText: "Hindi nakita ang pangungusap na ito sa orihinal.",
  translating: "Isinasalin…",
  translateFailed: "Hindi naisalin, kaya Korean ang ipinapakita.",
  translationKeptKorean: "May numerong nagbago sa salin, kaya Korean ang ipinapakita.",
  koreanSummary: "Buod sa Korean",
  boardEmpty: "Wala pang abiso.",
  boardHint: "Kapag nagbasa ka ng abiso, dito titipunin ayon sa petsa ang mga sagot, bayad at event.",
  overdue: (d) => `${d} araw nang lampas`,
  checkDate: "Suriin ang petsa",
  today: "Ngayon",
  dday: (d) => `${d} araw pa`,
  noDate: "Walang petsa",
  doneSection: (n) => `Tapos na (${n})`,
  replyTodo: "Sumagot",
  payTodo: "Magbayad",
  openNotice: "Buksan ang abiso",
  deleteNotice: "Burahin",
  deleted: "Nabura ang abiso.",
  undo: "Ibalik",
  childFor: "Para kaninong anak? (opsyonal, sa device lang na ito)",
  allChildren: "Lahat",
  probably: (d) => `Malamang ${d}`,
  exampleTitle: "Halimbawa: ganito ang makukuha mo",
  exampleHint: "Isang halimbawang abiso ito na nabasa na. Pumili ng halimbawa sa itaas o i-paste ang sa iyo.",
  preRead: "Nabasa na nang maaga ang halimbawang ito gamit ang parehong code, kaya agad itong bumubukas. Ang abisong i-paste mo ay babasahin nang live.",
  exportAll: (n) => `📅 Idagdag sa calendar ang lahat ng natitira (${n})`,
  savedNotices: (n) => `${n} naka-save na abiso`,
  check: checkText(
    {
      found: "Nakita sa abiso",
      weekdayMatches: (w) => `Nakita sa abiso (tugma rin ang ${w})`,
      dotted: "Nakita sa abiso (tuldok ang gamit sa halip na kuwit)",
      elsewhere: "Nakita sa ibang bahagi ng abiso",
      nothing: "Walang susuriin",
      dateMissing: (md) => `Hindi nakita ang ${md} sa abiso. Pakitingnan ang orihinal.`,
      weekdayMismatch: (p, d, y) => `${p} ang nakasulat sa abiso, pero ang petsa ay ${d}.${y ? ` Tama kung taong ${y}.` : ""}`,
      yearMismatch: (y, t) => `Taong ${y} ang nakalimbag sa abiso.${t ? " Batay sa araw at petsa ng abiso, baka mali ang limbag." : ""}`,
      amountMissing: (a) => `Hindi nakita ang ${a} sa abiso.`,
      replyNoDeadline: "Kailangang sumagot pero walang deadline. Tanungin ang adviser.",
      evidenceMissing: "Hindi nakita sa abiso ang pinagmulang pangungusap.",
      beforeNotice: (n) => `Mas maaga ang petsang ito kaysa sa petsa ng abiso (${n}). Pakisuri ito.`,
      endBeforeStart: "Mas maaga ang huling araw kaysa sa unang araw. Pakisuri ito.",
    },
    "tl",
  ),
  errors: {
    "bad-request": "Hindi mabasa ang kahilingan. I-paste ang abiso o maglagay ng file.",
    "too-short": "Masyadong maikli. I-paste ang buong abiso.",
    "text-too-long": "Masyadong mahaba. Isang abiso lang ang i-paste.",
    "file-too-big": "Mas malaki sa 3.5 MB ang file. Kumuha ng mas maliit na larawan.",
    "locked": "Naka-lock ang HWP file na ito. Kumuha ng screenshot at i-upload bilang larawan.",
    "unsupported": "Larawan (JPG, PNG), PDF at HWP/HWPX file lang ang mababasa.",
    "daily-limit": "Ubos na ang live demo ngayong araw. Bumubukas pa rin ang mga halimbawa sa itaas. Subukan ang sarili mong abiso bukas.",
    "unreadable-photo": "Walang mabasang teksto sa larawan. Punuin ng abiso ang screen at kumuha sa maliwanag na lugar.",
    "server": "Nagkaproblema sa pagbasa ng abiso. Subukan ulit mamaya.",
    "network": "Suriin ang koneksyon sa internet.",
    "bad-result": "Hindi mabasa ang resulta. Subukan ulit.",
  },
  gloss: (g) => [
    g.child ? "Magandang araw po, guro. Ako po ang magulang ni [anak]." : "Magandang araw po, guro. Ako po ay magulang.",
    `Natanggap ko po ang abisong “${g.title}”.`,
    ...(g.choice ? [`Ang sagot ko po: ${g.choice}.`] : []),
    ...(g.payRange ? [`Magbabayad po ako sa panahon ng bayaran, ${g.payRange}.`] : []),
    ...(g.note ? [`(dagdag mo) ${g.note}`] : []),
    "Salamat po.",
  ],
}

const ja: Dict = {
  tagline: "学校のお知らせが読みにくい？あなたの言葉で、確認済みのやることリストに。",
  accuracyLink: "公開されている学校のお知らせ30件で測った精度",
  intro: "返信の締め切り・支払うお金・持ち物・行事の日付を見つけ、ひとつずつ原文と照らし合わせて、間違っているかもしれない所を黄色で知らせます。返信文とカレンダーの通知も作ります。",
  tabRead: "お知らせを読む",
  tabBoard: "やること",
  langLabel: "言語",
  samplePrefix: "例",
  sampleLabels: ["年の誤記（チェックのデモ）", "校外学習（返信・支払い）", "放課後教室（選んで申込）"],
  placeholder: "学校のお知らせの文章をここに貼り付けてください（学校アプリからコピー）。",
  upload: "写真・PDF・HWPファイルをアップロード",
  analyze: "やることを探す",
  reading: "読み取り中…",
  privacy: "お知らせはサーバーではなく、この端末だけに保存されます。お子さんの名前はこの画面の外に出ません。",
  allFound: "すべての日付と金額を原文で確認できました。",
  someWarn: (n) => `⚠ 原文でもう一度確認したい箇所が${n}つあります。`,
  checkedAgainstFile: "（ファイルから読み取った文字と照合しました）",
  reply: "返信",
  replyBy: (d) => `${d}までに返信`,
  replyNoDeadline: "返信が必要（締め切りの記載なし）",
  noReply: "返信するものはありません。",
  money: "支払うお金",
  pay: (r) => `支払い：${r}`,
  dates: "日付",
  items: "持ち物",
  addCalendar: (n) => `📅 カレンダーに追加（${n}件、前日に通知）`,
  replyDraft: "返信文",
  childName: "お子さんの名前（任意、送信されません）",
  pickChoice: "選択肢を選ぶ",
  replyContent: "返信内容（例：참가 = 参加）",
  addNote: "ひとこと（任意）",
  copy: "コピー",
  copied: "コピーしました",
  draftStaysKorean: "返信文は先生向けに韓国語のままです。内容は：",
  original: "原文",
  originalHint: "項目の横の「原文」を押すと、根拠の文に下線が引かれます。",
  originalFromPhoto: "AIが写真から読み取った文字です。違う場合は写真が正しいです。",
  showInOriginal: "原文",
  notInText: "この文は原文で見つかりませんでした。",
  translating: "翻訳中…",
  translateFailed: "翻訳できなかったため、韓国語で表示しています。",
  translationKeptKorean: "翻訳で数字が変わったため、韓国語で表示しています。",
  koreanSummary: "韓国語の要約",
  boardEmpty: "まだお知らせがありません。",
  boardHint: "お知らせを読むと、返信・支払い・行事が日付順にここに集まります。",
  overdue: (d) => `${d}日過ぎ`,
  checkDate: "日付を確認",
  today: "今日",
  dday: (d) => `あと${d}日`,
  noDate: "日付なし",
  doneSection: (n) => `完了（${n}）`,
  replyTodo: "返信",
  payTodo: "支払い",
  openNotice: "お知らせを見る",
  deleteNotice: "削除",
  deleted: "お知らせを削除しました。",
  undo: "元に戻す",
  childFor: "どのお子さんの分？（任意、この端末だけに保存）",
  allChildren: "すべて",
  probably: (d) => `おそらく ${d}`,
  exampleTitle: "例：このように読み取ります",
  exampleHint: "これは読み取り済みのサンプルです。上の例を選ぶか、お手元のお知らせを貼り付けてください。",
  preRead: "このサンプルは同じプログラムで事前に読み取ってあるので、すぐに開きます。貼り付けたお知らせはその場で読み取ります。",
  exportAll: (n) => `📅 残りのやることをすべてカレンダーに追加（${n}）`,
  savedNotices: (n) => `保存したお知らせ ${n}件`,
  check: checkText(
    {
      found: "原文で確認",
      weekdayMatches: (w) => `原文で確認（${w}も一致）`,
      dotted: "原文で確認（カンマの代わりにピリオドで書かれた金額）",
      elsewhere: "原文の別の箇所で確認",
      nothing: "確認するものなし",
      dateMissing: (md) => `お知らせに${md}が見つかりません。原文を確認してください。`,
      weekdayMismatch: (p, d, y) => `お知らせには${p}とありますが、${d}です。${y ? `${y}年なら合っています。` : ""}`,
      yearMismatch: (y, t) => `お知らせには${y}年と印刷されています。${t ? "曜日と作成日から見ると誤植かもしれません。" : ""}`,
      amountMissing: (a) => `お知らせに${a}が見つかりません。`,
      replyNoDeadline: "返信が必要ですが、締め切りが書かれていません。担任の先生に確認してください。",
      evidenceMissing: "根拠の文がお知らせに見つかりません。",
      beforeNotice: (n) => `お知らせの作成日（${n}）より前の日付です。もう一度確認してください。`,
      endBeforeStart: "終わりの日が始まりの日より前です。もう一度確認してください。",
    },
    "ja",
  ),
  errors: {
    "bad-request": "リクエストを読み取れませんでした。お知らせの文を貼るか、ファイルを追加してください。",
    "too-short": "文が短すぎます。お知らせ全体を貼ってください。",
    "text-too-long": "文が長すぎます。お知らせ1枚分だけ貼ってください。",
    "file-too-big": "ファイルが3.5MBを超えています。小さめの写真を撮ってください。",
    "locked": "このHWPファイルはロックされています。画面を撮って写真としてアップロードしてください。",
    "unsupported": "読み取れるのは写真（JPG・PNG）、PDF、HWP/HWPXファイルだけです。",
    "daily-limit": "今日のライブデモ利用回数を使い切りました。上のサンプルは引き続き開けます。お手元のお知らせは明日お試しください。",
    "unreadable-photo": "写真から文字を読み取れませんでした。お知らせを画面いっぱいに、明るい場所で撮ってください。",
    "server": "お知らせの読み取り中に問題が起きました。少し待ってからもう一度お試しください。",
    "network": "インターネット接続を確認してください。",
    "bad-result": "結果を読み取れませんでした。もう一度お試しください。",
  },
  gloss: (g) => [
    g.child ? "先生、こんにちは。［お子さんの名前］の保護者です。" : "先生、こんにちは。保護者です。",
    `「${g.title}」のお知らせを受け取りました。`,
    ...(g.choice ? [`返信：${g.choice}。`] : []),
    ...(g.payRange ? [`費用は支払い期間（${g.payRange}）に合わせて準備します。`] : []),
    ...(g.note ? [`（あなたのひとこと）${g.note}`] : []),
    "よろしくお願いします。",
  ],
}

const ru: Dict = {
  tagline: "Трудно читать школьные объявления? Получите проверенный список дел на своём языке.",
  accuracyLink: "Точность на 30 открытых школьных объявлениях",
  intro: "Находит сроки ответа, суммы к оплате, что взять с собой и даты событий, сверяет каждый пункт с оригиналом и выделяет жёлтым то, что может быть неверно. Также готовит ответ и напоминания в календаре.",
  tabRead: "Прочитать объявление",
  tabBoard: "Мои дела",
  langLabel: "Язык",
  samplePrefix: "Пример",
  sampleLabels: ["Опечатка в годе (демо проверки)", "Экскурсия (ответ + оплата)", "Кружки после уроков (выбор)"],
  placeholder: "Вставьте сюда текст объявления школы (скопируйте из школьного приложения).",
  upload: "Загрузить фото, PDF или файл HWP",
  analyze: "Найти мои дела",
  reading: "Читаю…",
  privacy: "Объявления хранятся только на этом устройстве, а не на сервере. Имя ребёнка не покидает этот экран.",
  allFound: "Все даты и суммы найдены в объявлении.",
  someWarn: (n) => `⚠ Мест, которые стоит сверить с оригиналом: ${n}.`,
  checkedAgainstFile: "(сверено с текстом, прочитанным из файла)",
  reply: "Ответ",
  replyBy: (d) => `Ответить до ${d}`,
  replyNoDeadline: "Нужен ответ (срок не указан)",
  noReply: "Отвечать ничего не нужно.",
  money: "К оплате",
  pay: (r) => `Оплата: ${r}`,
  dates: "Даты",
  items: "Что взять с собой",
  addCalendar: (n) => `📅 Добавить в календарь (${n}, напоминание за день)`,
  replyDraft: "Текст ответа",
  childName: "Имя ребёнка (необязательно, не отправляется)",
  pickChoice: "Выберите вариант",
  replyContent: "Ваш ответ (напр. 참가 = участвуем)",
  addNote: "Добавить (необязательно)",
  copy: "Копировать",
  copied: "Скопировано",
  draftStaysKorean: "Ответ остаётся на корейском для учителя. В нём сказано:",
  original: "Оригинал",
  originalHint: "Нажмите «Источник» рядом с пунктом, чтобы подчеркнуть исходное предложение.",
  originalFromPhoto: "Это текст, который ИИ прочитал с фото. Если есть расхождение, верно фото.",
  showInOriginal: "Источник",
  notInText: "Это предложение не найдено в оригинале.",
  translating: "Перевожу…",
  translateFailed: "Не удалось перевести, показано на корейском.",
  translationKeptKorean: "При переводе изменилось число, поэтому показан корейский текст.",
  koreanSummary: "Краткое содержание на корейском",
  boardEmpty: "Объявлений пока нет.",
  boardHint: "Ответы, оплаты и события из прочитанных объявлений собираются здесь по датам.",
  overdue: (d) => `просрочено на ${d} дн.`,
  checkDate: "Проверьте дату",
  today: "Сегодня",
  dday: (d) => `через ${d} дн.`,
  noDate: "Без даты",
  doneSection: (n) => `Сделано (${n})`,
  replyTodo: "Ответить",
  payTodo: "Оплатить",
  openNotice: "Открыть объявление",
  deleteNotice: "Удалить",
  deleted: "Уведомление удалено.",
  undo: "Отменить",
  childFor: "Для какого ребёнка? (необязательно, хранится только на этом устройстве)",
  allChildren: "Все",
  probably: (d) => `Скорее всего, ${d}`,
  exampleTitle: "Пример: вот что вы получите",
  exampleHint: "Это уже прочитанное образцовое уведомление. Выберите пример выше или вставьте своё.",
  preRead: "Этот пример заранее прочитан тем же кодом, поэтому открывается сразу. Вставленное вами уведомление читается в реальном времени.",
  exportAll: (n) => `📅 Добавить все оставшиеся дела в календарь (${n})`,
  savedNotices: (n) => `Сохранено объявлений: ${n}`,
  check: checkText(
    {
      found: "Найдено в объявлении",
      weekdayMatches: (w) => `Найдено в объявлении (день недели — ${w} — тоже совпадает)`,
      dotted: "Найдено в объявлении (сумма записана с точкой вместо запятой)",
      elsewhere: "Найдено в другом месте объявления",
      nothing: "Проверять нечего",
      dateMissing: (md) => `Дата ${md} не найдена в объявлении. Проверьте оригинал.`,
      weekdayMismatch: (p, d, y) => `В объявлении указан день недели ${p}, но это ${d}.${y ? ` Для ${y} года всё сходится.` : ""}`,
      yearMismatch: (y, t) => `В объявлении напечатан ${y} год.${t ? " Судя по дню недели и дате объявления, это может быть опечатка." : ""}`,
      amountMissing: (a) => `Сумма ${a} не найдена в объявлении.`,
      replyNoDeadline: "Нужен ответ, но срок не указан. Уточните у классного руководителя.",
      evidenceMissing: "Исходное предложение не найдено в объявлении.",
      beforeNotice: (n) => `Эта дата раньше даты объявления (${n}). Пожалуйста, проверьте.`,
      endBeforeStart: "Дата окончания раньше даты начала. Пожалуйста, проверьте.",
    },
    "ru",
  ),
  errors: {
    "bad-request": "Не удалось прочитать запрос. Вставьте текст объявления или добавьте файл.",
    "too-short": "Слишком коротко. Вставьте объявление целиком.",
    "text-too-long": "Слишком длинно. Вставьте только одно объявление.",
    "file-too-big": "Файл больше 3,5 МБ. Сделайте фото поменьше.",
    "locked": "Этот файл HWP заблокирован. Сделайте снимок экрана и загрузите его как фото.",
    "unsupported": "Читаются только фото (JPG, PNG), PDF и файлы HWP/HWPX.",
    "daily-limit": "Дневной лимит живого демо исчерпан. Примеры выше по-прежнему открываются. Своё уведомление попробуйте завтра.",
    "unreadable-photo": "Не удалось прочитать текст на фото. Снимите объявление на весь экран при хорошем свете.",
    "server": "При чтении объявления произошла ошибка. Попробуйте ещё раз чуть позже.",
    "network": "Проверьте подключение к интернету.",
    "bad-result": "Не удалось прочитать результат. Попробуйте ещё раз.",
  },
  gloss: (g) => [
    g.child ? "Здравствуйте! Я родитель [имя ребёнка]." : "Здравствуйте! Я родитель ученика.",
    `Объявление «${g.title}» получил(а).`,
    ...(g.choice ? [`Мой ответ: ${g.choice}.`] : []),
    ...(g.payRange ? [`Оплачу в срок оплаты: ${g.payRange}.`] : []),
    ...(g.note ? [`(ваше примечание) ${g.note}`] : []),
    "Спасибо.",
  ],
}

const th: Dict = {
  tagline: "อ่านประกาศโรงเรียนของลูกไม่ออก? รับรายการสิ่งที่ต้องทำที่ตรวจแล้ว เป็นภาษาของคุณ",
  accuracyLink: "ความแม่นยำวัดจากประกาศโรงเรียนสาธารณะ 30 ฉบับ",
  intro: "ค้นหากำหนดตอบกลับ เงินที่ต้องจ่าย ของที่ต้องเตรียม และวันกิจกรรม แล้วตรวจแต่ละรายการกับต้นฉบับ จุดที่อาจผิดจะเป็นสีเหลือง พร้อมร่างข้อความตอบกลับและการเตือนในปฏิทิน",
  tabRead: "อ่านประกาศ",
  tabBoard: "สิ่งที่ต้องทำ",
  langLabel: "ภาษา",
  samplePrefix: "ตัวอย่าง",
  sampleLabels: ["ปีพิมพ์ผิด (สาธิตการตรวจ)", "ทัศนศึกษา (ตอบกลับ + ค่าใช้จ่าย)", "คลาสหลังเลิกเรียน (เลือกหนึ่ง)"],
  placeholder: "วางข้อความประกาศของโรงเรียนที่นี่ (คัดลอกจากแอปของโรงเรียน)",
  upload: "อัปโหลดรูปภาพ PDF หรือไฟล์ HWP",
  analyze: "หาสิ่งที่ต้องทำ",
  reading: "กำลังอ่าน…",
  privacy: "ประกาศเก็บไว้ในเครื่องนี้เท่านั้น ไม่เก็บบนเซิร์ฟเวอร์ ชื่อลูกไม่ออกไปจากหน้านี้",
  allFound: "พบวันที่และจำนวนเงินทั้งหมดในประกาศ",
  someWarn: (n) => `⚠ มี ${n} จุดที่ควรตรวจกับต้นฉบับอีกครั้ง`,
  checkedAgainstFile: "(ตรวจกับข้อความที่อ่านจากไฟล์แล้ว)",
  reply: "ตอบกลับ",
  replyBy: (d) => `ตอบกลับภายใน ${d}`,
  replyNoDeadline: "ต้องตอบกลับ (ไม่ได้ระบุกำหนด)",
  noReply: "ไม่ต้องส่งอะไรกลับ",
  money: "เงินที่ต้องจ่าย",
  pay: (r) => `ชำระเงิน: ${r}`,
  dates: "วันที่",
  items: "ของที่ต้องเตรียม",
  addCalendar: (n) => `📅 เพิ่มในปฏิทิน (${n} รายการ เตือนล่วงหน้า 1 วัน)`,
  replyDraft: "ข้อความตอบกลับ",
  childName: "ชื่อลูก (ไม่บังคับ ไม่ถูกส่งออกไป)",
  pickChoice: "เลือกตัวเลือก",
  replyContent: "คำตอบ (เช่น 참가 = เข้าร่วม)",
  addNote: "ข้อความเพิ่มเติม (ไม่บังคับ)",
  copy: "คัดลอก",
  copied: "คัดลอกแล้ว",
  draftStaysKorean: "ข้อความตอบกลับเป็นภาษาเกาหลีสำหรับครู ความหมายคือ:",
  original: "ต้นฉบับ",
  originalHint: "กด “ที่มา” ข้างรายการเพื่อขีดเส้นใต้ประโยคต้นฉบับ",
  originalFromPhoto: "นี่คือข้อความที่ AI อ่านจากรูป ถ้าไม่ตรงกัน ให้ยึดตามรูป",
  showInOriginal: "ที่มา",
  notInText: "ไม่พบประโยคนี้ในต้นฉบับ",
  translating: "กำลังแปล…",
  translateFailed: "แปลไม่ได้ จึงแสดงเป็นภาษาเกาหลี",
  translationKeptKorean: "ตัวเลขเปลี่ยนไประหว่างแปล จึงแสดงภาษาเกาหลี",
  koreanSummary: "สรุปภาษาเกาหลี",
  boardEmpty: "ยังไม่มีประกาศ",
  boardHint: "เมื่ออ่านประกาศ การตอบกลับ การชำระเงิน และกิจกรรมจะรวมไว้ที่นี่ตามวันที่",
  overdue: (d) => `เลยมา ${d} วัน`,
  checkDate: "ตรวจสอบวันที่",
  today: "วันนี้",
  dday: (d) => `อีก ${d} วัน`,
  noDate: "ไม่มีวันที่",
  doneSection: (n) => `เสร็จแล้ว (${n})`,
  replyTodo: "ตอบกลับ",
  payTodo: "ชำระเงิน",
  openNotice: "ดูประกาศ",
  deleteNotice: "ลบ",
  deleted: "ลบประกาศแล้ว",
  undo: "เลิกทำ",
  childFor: "ของลูกคนไหน? (ไม่บังคับ เก็บไว้ในเครื่องนี้เท่านั้น)",
  allChildren: "ทั้งหมด",
  probably: (d) => `น่าจะเป็น ${d}`,
  exampleTitle: "ตัวอย่าง: ผลลัพธ์จะเป็นแบบนี้",
  exampleHint: "นี่คือประกาศตัวอย่างที่อ่านแล้ว เลือกตัวอย่างด้านบนหรือวางประกาศของคุณเอง",
  preRead: "ตัวอย่างนี้อ่านไว้ล่วงหน้าด้วยโค้ดเดียวกัน จึงเปิดได้ทันที ประกาศที่คุณวางจะถูกอ่านแบบสด",
  exportAll: (n) => `📅 เพิ่มสิ่งที่เหลือทั้งหมดในปฏิทิน (${n})`,
  savedNotices: (n) => `ประกาศที่บันทึกไว้ ${n} ฉบับ`,
  check: checkText(
    {
      found: "พบในประกาศ",
      weekdayMatches: (w) => `พบในประกาศ (${w}ตรงกันด้วย)`,
      dotted: "พบในประกาศ (จำนวนเงินใช้จุดแทนจุลภาค)",
      elsewhere: "พบในส่วนอื่นของประกาศ",
      nothing: "ไม่มีอะไรต้องตรวจ",
      dateMissing: (md) => `ไม่พบวันที่ ${md} ในประกาศ โปรดดูต้นฉบับ`,
      weekdayMismatch: (p, d, y) => `ประกาศเขียนว่า${p} แต่วันนั้นคือ ${d}${y ? ` ถ้าเป็นปี ${y} จะถูกต้อง` : ""}`,
      yearMismatch: (y, t) => `ประกาศพิมพ์ปี ${y}${t ? " ดูจากวันในสัปดาห์และวันที่ออกประกาศ อาจพิมพ์ผิด" : ""}`,
      amountMissing: (a) => `ไม่พบ ${a} ในประกาศ`,
      replyNoDeadline: "ต้องตอบกลับแต่ไม่ได้ระบุกำหนด โปรดถามครูประจำชั้น",
      evidenceMissing: "ไม่พบประโยคต้นฉบับในประกาศ",
      beforeNotice: (n) => `วันที่นี้อยู่ก่อนวันที่ออกประกาศ (${n}) โปรดตรวจสอบอีกครั้ง`,
      endBeforeStart: "วันสิ้นสุดอยู่ก่อนวันเริ่มต้น โปรดตรวจสอบอีกครั้ง",
    },
    "th",
  ),
  errors: {
    "bad-request": "อ่านคำขอไม่ได้ วางข้อความประกาศหรือเพิ่มไฟล์",
    "too-short": "ข้อความสั้นเกินไป วางประกาศทั้งฉบับ",
    "text-too-long": "ข้อความยาวเกินไป วางประกาศแค่ฉบับเดียว",
    "file-too-big": "ไฟล์ใหญ่กว่า 3.5 MB ถ่ายรูปให้เล็กลง",
    "locked": "ไฟล์ HWP นี้ถูกล็อก ถ่ายภาพหน้าจอแล้วอัปโหลดเป็นรูป",
    "unsupported": "อ่านได้เฉพาะรูป (JPG, PNG), PDF และไฟล์ HWP/HWPX",
    "daily-limit": "ใช้เดโมสดครบจำนวนของวันนี้แล้ว ตัวอย่างด้านบนยังเปิดได้ ลองประกาศของคุณใหม่พรุ่งนี้",
    "unreadable-photo": "อ่านตัวอักษรจากรูปไม่ได้ ถ่ายประกาศให้เต็มจอในที่สว่าง",
    "server": "เกิดปัญหาระหว่างอ่านประกาศ ลองใหม่อีกครั้งในอีกสักครู่",
    "network": "ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต",
    "bad-result": "อ่านผลลัพธ์ไม่ได้ ลองใหม่อีกครั้ง",
  },
  gloss: (g) => [
    g.child ? "สวัสดีค่ะ/ครับคุณครู ผู้ปกครองของ [ชื่อลูก] ค่ะ/ครับ" : "สวัสดีค่ะ/ครับคุณครู ผู้ปกครองค่ะ/ครับ",
    `ได้รับประกาศ “${g.title}” แล้ว`,
    ...(g.choice ? [`ขอตอบว่า: ${g.choice}`] : []),
    ...(g.payRange ? [`จะเตรียมค่าใช้จ่ายให้ทันช่วงชำระเงิน ${g.payRange}`] : []),
    ...(g.note ? [`(ข้อความของคุณ) ${g.note}`] : []),
    "ขอบคุณค่ะ/ครับ",
  ],
}

export const DICT: Record<Lang, Dict> = { ko, en, vi, zh, tl, ja, ru, th }
