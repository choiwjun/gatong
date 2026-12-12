import { SavedNoticeSchema, type SavedNotice } from "./board"
import raw from "./example.json"

// The year-typo sample, read and translated ahead of time (scripts/make-example.mts), so a first visit
// shows what the app does without a model call.
export const EXAMPLE: SavedNotice = SavedNoticeSchema.parse(raw)
