import { evaluateMessagingWindow, HUMAN_AGENT_WINDOW_MS, STANDARD_WINDOW_MS } from "@/lib/channels/window"

/**
 * The only Messenger and Instagram message tag Meta still accepts.
 * On 27 April 2026, `ACCOUNT_UPDATE`, `CONFIRMED_EVENT_UPDATE`, and
 * `POST_PURCHASE_UPDATE` started returning error 100.
 * https://developers.facebook.com/docs/messenger-platform/send-messages/
 */
export const BROADCAST_MESSAGE_TAGS = ["HUMAN_AGENT"] as const

export type BroadcastMessageTag = (typeof BROADCAST_MESSAGE_TAGS)[number]

export type ComplianceReason =
  | "opted_out"
  | "outside_window"
  | "tag_required"
  | "invalid_tag"
  | "channel_unsupported"
  | "bot_paused"

export interface SendDecision {
  allowed: boolean
  reason?: ComplianceReason
  messagingType?: "RESPONSE" | "MESSAGE_TAG"
  tag?: "HUMAN_AGENT" | BroadcastMessageTag
}

export function channelWindow(channel: string): { windowMs: number | null; supportsHumanAgent: boolean } {
  switch (channel) {
    case "instagram":
    case "messenger":
    case "facebook":
      return { windowMs: STANDARD_WINDOW_MS, supportsHumanAgent: true }
    default:
      return { windowMs: null, supportsHumanAgent: false }
  }
}

export function isBroadcastTag(value: string | null | undefined): value is BroadcastMessageTag {
  return Boolean(value && (BROADCAST_MESSAGE_TAGS as readonly string[]).includes(value))
}

/**
 * A flow step answering an inbound event, or a follow-up after a delay.
 * Instagram and Messenger may use the Human Agent tag through 7 days. Telegram and website chat have no window.
 */
export function flowSendAllowed(input: {
  channel: string
  now: number
  lastInboundAt: string | null
  inboundJustNow?: boolean
  optedIn: boolean
}): SendDecision {
  const channel = input.channel
  if (channel === "telegram" || channel === "webchat" || channel === "bio") {
    return { allowed: true }
  }
  const policy = channelWindow(channel)
  const verdict = evaluateMessagingWindow({
    windowMs: policy.windowMs,
    supportsHumanAgent: policy.supportsHumanAgent,
    lastInboundAt: input.lastInboundAt,
    now: input.now,
    inboundJustNow: input.inboundJustNow,
  })

  if (verdict.status === "open" || verdict.status === "not_applicable") {
    return { allowed: true, messagingType: verdict.messagingType }
  }
  if (verdict.status === "human_agent") {
    return { allowed: true, messagingType: "MESSAGE_TAG", tag: "HUMAN_AGENT" }
  }
  return { allowed: false, reason: "outside_window" }
}

/**
 * Broadcasts are stricter than flow replies.
 * Instagram and Messenger send inside 24h. From 24 hours through 7 days the
 * only supported tag is HUMAN_AGENT. Retired tags are invalid.
 * Telegram and website chat send freely. Opted-out contacts are skipped everywhere.
 */
export function evaluateBroadcastCompliance(input: {
  channel: string
  now: number
  lastInboundAt: string | null
  optedIn: boolean
  optedOut: boolean
  messageTag?: string | null
}): SendDecision {
  if (input.optedOut) return { allowed: false, reason: "opted_out" }
  const channel = input.channel
  if (channel === "telegram" || channel === "webchat" || channel === "bio") return { allowed: true }

  if (channel === "instagram" || channel === "messenger" || channel === "facebook") {
    const verdict = evaluateMessagingWindow({
      windowMs: STANDARD_WINDOW_MS,
      supportsHumanAgent: true,
      lastInboundAt: input.lastInboundAt,
      now: input.now,
    })
    if (verdict.status === "open") return { allowed: true, messagingType: "RESPONSE" }
    const tag = (input.messageTag || "").trim()
    if (!tag) return { allowed: false, reason: verdict.status === "human_agent" ? "tag_required" : "outside_window" }
    if (!isBroadcastTag(tag)) return { allowed: false, reason: "invalid_tag" }
    if (verdict.status !== "human_agent") return { allowed: false, reason: "outside_window" }
    return { allowed: true, messagingType: "MESSAGE_TAG", tag: "HUMAN_AGENT" }
  }

  return { allowed: false, reason: "channel_unsupported" }
}

export { HUMAN_AGENT_WINDOW_MS, STANDARD_WINDOW_MS }
