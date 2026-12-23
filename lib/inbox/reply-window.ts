import { HUMAN_AGENT_WINDOW_MS, STANDARD_WINDOW_MS } from "@/lib/channels/window"

/** Below this much time left, a conversation counts as closing soon. */
export const CLOSING_SOON_MS = 4 * 60 * 60 * 1000

export interface ReplyWindowInput {
  platform?: string | null
  status?: string | null
  last_inbound_at?: string | null
  last_message_at?: string | null
  /** Direction of the newest message, when the API could read it. */
  last_message_direction?: "in" | "out" | null
}

export interface ReplyWindow {
  /**
   * open: automatic and manual replies both work.
   * closing: same, with less than CLOSING_SOON_MS left.
   * human_only: past 24 hours, only a person can still answer (Meta's 7-day human agent rule).
   */
  state: "open" | "closing" | "human_only"
  /** Until the current state ends. */
  msLeft: number
  /** Share of the current window that is left, 0 to 1. */
  left: number
}

const META_CHANNELS = new Set(["instagram", "messenger", "facebook"])

/** The customer wrote last, so someone still owes them an answer. */
export function awaitsReply(c: ReplyWindowInput): boolean {
  if ((c.status || "open") !== "open") return false
  if (c.last_message_direction) return c.last_message_direction === "in"
  const inbound = Date.parse(c.last_inbound_at || "")
  const last = Date.parse(c.last_message_at || "")
  return Number.isFinite(inbound) && (!Number.isFinite(last) || inbound >= last)
}

/**
 * How long is left to answer a waiting customer. Null when nothing is owed, the
 * channel has no window (Telegram, website chat), or the window has fully closed.
 */
export function replyWindow(c: ReplyWindowInput, now: number): ReplyWindow | null {
  if (!awaitsReply(c) || !META_CHANNELS.has((c.platform || "instagram").toLowerCase())) return null
  const inbound = Date.parse(c.last_inbound_at || "")
  if (!Number.isFinite(inbound)) return null
  const age = Math.max(0, now - inbound)
  if (age < STANDARD_WINDOW_MS) {
    const msLeft = STANDARD_WINDOW_MS - age
    return { state: msLeft <= CLOSING_SOON_MS ? "closing" : "open", msLeft, left: msLeft / STANDARD_WINDOW_MS }
  }
  if (age < HUMAN_AGENT_WINDOW_MS) {
    const msLeft = HUMAN_AGENT_WINDOW_MS - age
    return { state: "human_only", msLeft, left: msLeft / (HUMAN_AGENT_WINDOW_MS - STANDARD_WINDOW_MS) }
  }
  return null
}

/** Waiting conversations with a live window: closest 24-hour deadline first, then the human-only ones. */
export function byDeadline<T extends ReplyWindowInput>(list: T[], now: number): Array<{ item: T; window: ReplyWindow }> {
  return list
    .flatMap((item) => {
      const window = replyWindow(item, now)
      return window ? [{ item, window }] : []
    })
    .sort((a, b) => Number(a.window.state === "human_only") - Number(b.window.state === "human_only") || a.window.msLeft - b.window.msLeft)
}

/** "3h 20m", "45m", "5d", in the page's language. */
export function formatLeft(ms: number, ar = false): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000))
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)}${ar ? " ي" : "d"}`
  if (hours >= 1) return `${hours}${ar ? " س" : "h"}${minutes % 60 ? ` ${minutes % 60}${ar ? " د" : "m"}` : ""}`
  return `${minutes}${ar ? " د" : "m"}`
}
