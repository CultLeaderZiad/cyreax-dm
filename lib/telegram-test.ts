import { randomBytes } from "crypto"
import { sendTelegramMessage } from "@/lib/telegram-api"
import { telegramWebhookUrl } from "@/lib/telegram-webhook"

/**
 * The owner's own check that a bot works: they open the bot from a one-time
 * link and press Start. That message has to travel the same road as a
 * customer's (Telegram, our webhook, the queue), so an answer proves all of it.
 * The chat is remembered, because a bot cannot write to someone first.
 */
const CODE_MINUTES = 60

export type TelegramProblem = "not_connected" | "token_rejected" | "wrong_webhook" | "delivery_error" | "plan_expired" | "unreachable"

export interface TelegramStatus {
  bot: string | null
  problem: TelegramProblem | null
  /** Telegram's own words about the last failed delivery. */
  detail?: string
  /** The owner has pressed Start, so a test reply has somewhere to go. */
  chatReady: boolean
  testedAt: string | null
}

export function newTestCode(): string {
  return `test_${randomBytes(9).toString("base64url")}`
}

/** Handles the owner's "Start" press. Returns false for every other message. */
export async function finishTelegramTest(supabase: any, connection: any, token: string, update: any, locale: "en" | "ar", now = Date.now()): Promise<boolean> {
  const code = String(update?.message?.text || "").match(/^\/start (test_[A-Za-z0-9_-]+)$/)?.[1]
  if (!code) return false
  const metadata = connection.metadata || {}
  const chatId = update.message.chat?.id
  const known = metadata.test_code === code && now - Date.parse(metadata.test_code_at || "") < CODE_MINUTES * 60_000
  if (!known || !chatId || update.message.chat?.type !== "private") return true
  await sendTelegramMessage(
    token,
    chatId,
    locale === "ar" ? "البوت شغال، والرسايل بتوصل. ارجع للموقع وكمّل." : "Your bot works and messages arrive. You can go back to the website.",
  )
  await supabase
    .from("platform_connections")
    .update({ metadata: { ...metadata, test_code: null, test_code_at: null, test_chat_id: String(chatId), tested_at: new Date(now).toISOString() } })
    .eq("id", connection.id)
  return true
}

export async function telegramStatus(connection: any, token: string | null, appUrl: string, planActive: boolean, fetchImpl: typeof fetch = fetch): Promise<TelegramStatus> {
  const metadata = connection?.metadata || {}
  const base = { bot: metadata.username || null, chatReady: Boolean(metadata.test_chat_id), testedAt: metadata.tested_at || null }
  if (!connection) return { ...base, problem: "not_connected" }
  if (!token) return { ...base, problem: "token_rejected" }
  let info: any
  try {
    info = await (await fetchImpl(`https://api.telegram.org/bot${token}/getWebhookInfo`, { cache: "no-store" })).json()
  } catch {
    return { ...base, problem: "unreachable" }
  }
  if (!info?.ok) return { ...base, problem: "token_rejected", detail: String(info?.description || "").slice(0, 200) }
  // The registered url is never returned: an old registration carries the token in it.
  if (info.result?.url !== telegramWebhookUrl(appUrl, String(connection.page_id))) return { ...base, problem: "wrong_webhook" }
  if (info.result.pending_update_count > 0 && info.result.last_error_message) {
    return { ...base, problem: "delivery_error", detail: String(info.result.last_error_message).slice(0, 200) }
  }
  return { ...base, problem: planActive ? null : "plan_expired" }
}
