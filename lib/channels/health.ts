/**
 * Asks each provider whether a connected channel can actually receive
 * messages. "Connected" in our tables only means a token was saved.
 * Nothing returned here contains a token.
 */
import { FACEBOOK_GRAPH_BASE, INSTAGRAM_GRAPH_BASE } from "@/lib/graph"

export type ChannelKey = "instagram" | "messenger" | "telegram" | "webchat"

export type ChannelProblem =
  | "not_connected"
  | "token_rejected"
  | "not_subscribed"
  | "wrong_webhook"
  | "delivery_error"
  | "no_domains"
  | "check_failed"

export interface ChannelHealth {
  channel: ChannelKey
  problem: ChannelProblem | null
  /** The provider's own words, when it gave any. */
  detail?: string
}

export interface ChannelInputs {
  instagramToken: string | null
  facebook: { pageId: string; token: string } | null
  telegram: { botId: string; token: string } | null
  widgets: Array<{ allowed_domains?: string[] | null }>
}

/** `needed` covers direct messages and comments: keyword replies on posts depend on the second. */
async function metaSubscription(channel: ChannelKey, url: string, token: string, needed: string[], fetchImpl: typeof fetch): Promise<ChannelHealth> {
  try {
    const response = await fetchImpl(`${url}?access_token=${encodeURIComponent(token)}`, { cache: "no-store" })
    const json: any = await response.json().catch(() => null)
    if (!response.ok || !json) {
      return { channel, problem: "token_rejected", detail: String(json?.error?.message || `HTTP ${response.status}`).slice(0, 200) }
    }
    const fields = (json.data || []).flatMap((app: any) => app.subscribed_fields || [])
    const missing = needed.filter((field) => !fields.includes(field))
    return missing.length ? { channel, problem: "not_subscribed", detail: missing.join(", ") } : { channel, problem: null }
  } catch {
    return { channel, problem: "check_failed" }
  }
}

async function telegramWebhook(bot: { botId: string; token: string }, fetchImpl: typeof fetch): Promise<ChannelHealth> {
  const channel = "telegram" as const
  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${bot.token}/getWebhookInfo`, { cache: "no-store" })
    const json: any = await response.json().catch(() => null)
    if (!json?.ok) return { channel, problem: "token_rejected", detail: String(json?.description || `HTTP ${response.status}`).slice(0, 200) }
    // The url is never returned to the browser: old registrations carry the token in it.
    const url = String(json.result?.url || "")
    if (!url.includes("/api/telegram/webhook/")) return { channel, problem: "wrong_webhook" }
    if (json.result.pending_update_count > 0 && json.result.last_error_message) {
      return { channel, problem: "delivery_error", detail: String(json.result.last_error_message).slice(0, 200) }
    }
    return { channel, problem: null }
  } catch {
    return { channel, problem: "check_failed" }
  }
}

export async function checkChannels(inputs: ChannelInputs, fetchImpl: typeof fetch = fetch): Promise<ChannelHealth[]> {
  const missing = (channel: ChannelKey): ChannelHealth => ({ channel, problem: "not_connected" })
  return Promise.all([
    inputs.instagramToken
      ? metaSubscription("instagram", `${INSTAGRAM_GRAPH_BASE}/me/subscribed_apps`, inputs.instagramToken, ["messages", "comments"], fetchImpl)
      : missing("instagram"),
    inputs.facebook
      ? metaSubscription("messenger", `${FACEBOOK_GRAPH_BASE}/${inputs.facebook.pageId}/subscribed_apps`, inputs.facebook.token, ["messages", "feed"], fetchImpl)
      : missing("messenger"),
    inputs.telegram ? telegramWebhook(inputs.telegram, fetchImpl) : missing("telegram"),
    !inputs.widgets.length
      ? missing("webchat")
      : {
          channel: "webchat" as const,
          problem: inputs.widgets.some((widget) => widget.allowed_domains?.length) ? null : ("no_domains" as const),
        },
  ])
}
