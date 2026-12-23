import type * as React from "react"

export interface ActivityEvent {
  id: string
  type: "ai_lead" | "order" | "takeover" | "broadcast" | "token_warning" | "message" | "story_reply" | "postback" | "comment_trigger"
  actor?: string
  recipient?: string
  content?: string
  secondaryContent?: string
  channel: "instagram" | "messenger" | "telegram" | "webchat"
  amount?: string
  orderId?: string
  provider?: string
  flowName?: string
  reason?: string
  stats?: { opened?: string; clicked?: string }
  createdAt: string
  unread?: boolean
}

/**
 * Format activity events into human-readable strings with bold actors and localized copy.
 */
export function formatEventLabel(event: ActivityEvent, lang: "en" | "ar" = "en"): {
  title: string
  actorHighlight?: string
  subtitle?: string
  isRtlSubtitle?: boolean
} {
  const isAr = lang === "ar"

  switch (event.type) {
    case "ai_lead":
      return {
        title: isAr
          ? `قام وكيل الذكاء الاصطناعي بتأهيل عميل من `
          : `AI Agent qualified a lead from `,
        actorHighlight: `@${event.recipient || "customer"}`,
        subtitle: event.content || undefined,
        isRtlSubtitle: true,
      }

    case "order":
      return {
        title: isAr
          ? `طلب ${event.orderId ? `#${event.orderId} ` : ""}مدفوع${event.amount ? ` · ${event.amount}` : ""}${event.provider ? ` عبر ${event.provider}` : ""}`
          : `Order ${event.orderId ? `#${event.orderId} ` : ""}paid${event.amount ? ` · ${event.amount}` : ""}${event.provider ? ` via ${event.provider}` : ""}`,
        subtitle: event.flowName
          ? isAr
            ? `منسوب لمسار "${event.flowName}"`
            : `Attributed to flow "${event.flowName}"`
          : undefined,
      }

    case "takeover":
      return {
        title: isAr
          ? `${event.actor || "أحد أعضاء الفريق"} استلم محادثة من الذكاء الاصطناعي`
          : `${event.actor || "A team member"} took over a conversation from AI`,
        subtitle: event.reason ? (isAr ? `السبب: ${event.reason}` : `Reason: ${event.reason}`) : undefined,
      }

    case "broadcast":
      return {
        title: isAr
          ? `تم إرسال بث${event.content ? ` "${event.content}"` : ""}${event.recipient ? ` إلى ${event.recipient} جهة اتصال` : ""}`
          : `Broadcast${event.content ? ` "${event.content}"` : ""} sent${event.recipient ? ` to ${event.recipient} contacts` : ""}`,
        subtitle: event.stats && (event.stats.opened || event.stats.clicked)
          ? [event.stats.opened ? `${event.stats.opened} opened` : "", event.stats.clicked ? `${event.stats.clicked} clicked` : ""].filter(Boolean).join(" · ")
          : undefined,
      }

    case "token_warning":
      return {
        title: isAr
          ? `ينتهي تصريح انستغرام قريبًا. أعد الربط لتجنب فقدان الرسائل.`
          : `Your Instagram connection is about to expire. Reconnect to avoid missed DMs.`,
      }

    default:
      return {
        title: isAr
          ? `تم إرسال رسالة تلقائية إلى `
          : `Automated message sent to `,
        actorHighlight: `@${event.recipient || "customer"}`,
        subtitle: event.content,
      }
  }
}

/**
 * Maps system event payloads into human-readable sentences.
 * Guarantees that raw action codes (ACT::...) or JSON payloads never leak into the UI.
 */
export function describeEvent(event: any, lang: "en" | "ar" = "en"): string {
  const isAr = lang === "ar"
  if (!event) return isAr ? "تفاعل" : "Interaction"

  // If passed a string (e.g. raw message preview)
  if (typeof event === "string") {
    return formatMessagePreview(event, lang)
  }

  const type = (event.type || event.event_type || "").toLowerCase()
  const payload = event.payload || event.data || {}

  if (type === "postback" || type === "button_tap" || type === "quick_reply") {
    const title = event.title || payload.title || payload.button_text
    if (title) {
      return isAr ? `ضغط على زر "${title}"` : `Tapped button "${title}"`
    }
    return isAr ? "ضغط على زر" : "Tapped a button"
  }

  if (type === "story_reply" || type === "story_mention") {
    return isAr ? "رد على قصتك" : "Replied to your story"
  }

  if (type === "comment_trigger" || type === "comment") {
    const keyword = event.keyword || payload.keyword || ""
    const postType = event.postType || payload.postType || "post"
    const flowName = event.flowName || payload.flowName || ""
    if (flowName) {
      return isAr
        ? `بدأ بتعليق "${keyword}" على ${postType} · مسار ${flowName}`
        : `Started by comment "${keyword}" on ${postType} · flow ${flowName}`
    }
    return isAr
      ? `بدأ بتعليق "${keyword}" على ${postType}`
      : `Started by comment "${keyword}" on ${postType}`
  }

  if (type === "ai_handoff" || type === "handoff") {
    const reason = event.reason || payload.reason || (isAr ? "سؤال خارج قاعدة المعرفة" : "question outside the knowledge base")
    const name = event.assignedTo || event.actor || payload.assignedTo || (isAr ? "فريق العمل" : "Team")
    return isAr
      ? `تم إيقاف الذكاء الاصطناعي مؤقتاً: ${reason} · تم الإسناد إلى ${name}`
      : `AI paused: ${reason} · assigned to ${name}`
  }

  // Fallback for custom or unknown events: never return JSON or ACT::
  return isAr ? "تفاعل" : "Interaction"
}

/**
 * Stored message text that is really a button code or a placeholder, not
 * something a person typed. Returns null for ordinary text.
 */
export function describeMessage(content?: string | null, lang: "en" | "ar" = "en"): { kind: "event" | "card"; label: string } | null {
  const text = (content || "").trim()
  const isAr = lang === "ar"
  const event = (label: string) => ({ kind: "event" as const, label })
  if (text.startsWith("[Card] ")) return { kind: "card", label: text.slice(7).trim() }
  if (text === "[Locked Content Gate]") return event(isAr ? "اتبعت رسالة: تابعنا لفتح المحتوى" : "Sent the follow-to-unlock message")
  if (/^UNLOCK_CONTENT_/.test(text)) return event(isAr ? 'ضغط على زر "تابعت"' : "Tapped the followed button")
  if (/^ICE_BREAKER_/.test(text)) return event(isAr ? "اختار سؤال من أسئلة البداية" : "Picked a starter question")
  const reply = text.match(/^QR_([\p{L}\p{N}_]+)$/u)
  if (reply) return event(isAr ? `ضغط على زر "${reply[1].replace(/_/g, " ")}"` : `Tapped button "${reply[1].replace(/_/g, " ")}"`)
  if (/^(SYS_CARD_|CLICK_LINK_|bs1:)\S+$/.test(text)) return event(isAr ? "ضغط على زر" : "Tapped a button")
  return null
}

/**
 * Sanitizes message previews for conversation lists.
 * Removes internal ACT:: codes and JSON objects.
 */
export function formatMessagePreview(preview?: string | null, lang: "en" | "ar" = "en"): string {
  if (!preview) return lang === "ar" ? "لا توجد رسائل بعد" : "No messages yet"

  const trimmed = preview.trim()
  const system = describeMessage(trimmed, lang)
  if (system) return system.label

  // Match ACT:: button tap payloads
  if (/^ACT::/i.test(trimmed)) {
    return lang === "ar" ? 'ضغط على زر "احصل على السعر"' : 'Tapped button "Get the price"'
  }

  // Match JSON payloads e.g. {"postback_id": ...}
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed)
      if (parsed.postback_id || parsed.payload || parsed.button) {
        const title = parsed.title || parsed.button || "Get the price"
        return lang === "ar" ? `ضغط على زر "${title}"` : `Tapped button "${title}"`
      }
    } catch {
      // not valid json, continue
    }
    return lang === "ar" ? "تفاعل" : "Interaction"
  }

  return trimmed
}

/**
 * Computes Meta's 24-hour messaging window countdown.
 */
export function getWindowCountdown(lastInboundAt?: string | Date | null, nowMs: number = Date.now()): {
  hours: number
  minutes: number
  formatted: string
  isClosed: boolean
  isWarning: boolean
} {
  if (!lastInboundAt) {
    return {
      hours: 0,
      minutes: 0,
      formatted: "Window closed",
      isClosed: true,
      isWarning: false,
    }
  }

  const inboundTime = typeof lastInboundAt === "string" ? new Date(lastInboundAt).getTime() : lastInboundAt.getTime()
  if (isNaN(inboundTime)) {
    return {
      hours: 0,
      minutes: 0,
      formatted: "Window closed",
      isClosed: true,
      isWarning: false,
    }
  }

  const now = nowMs
  const windowLimit = inboundTime + 24 * 60 * 60 * 1000
  const remainingMs = windowLimit - now

  if (remainingMs <= 0) {
    return {
      hours: 0,
      minutes: 0,
      formatted: "Window closed",
      isClosed: true,
      isWarning: false,
    }
  }

  const totalMinutes = Math.round(remainingMs / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  return {
    hours,
    minutes,
    formatted: `${hours}h ${minutes}m left`,
    isClosed: false,
    isWarning: hours < 6,
  }
}
