import { z } from "zod"
import { SavedNoticeSchema, type SavedNotice } from "./board"
import raw from "./samples-read.json"
import { SAMPLES } from "./samples"

// The built-in samples, read and translated ahead of time by the same code the live app runs
// (scripts/make-samples.mts). A first visit shows the first one finished, and tapping a sample opens it
// instantly: no model call, nothing counted against the demo limit, the same result for every visitor.
const PRE_READ = z.array(SavedNoticeSchema).length(SAMPLES.length).parse(raw)

export const EXAMPLE: SavedNotice = { ...PRE_READ[0], id: "example" }

// Only an untouched sample counts; one edited character sends the text to the model like any notice.
export const preReadFor = (text: string): SavedNotice | null => PRE_READ.find((n) => n.analysis.sourceText.trim() === text.trim()) ?? null
