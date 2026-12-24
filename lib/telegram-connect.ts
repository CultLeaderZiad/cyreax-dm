import { BRAND } from "@/lib/brand"
import { assertChannelConnect, limitPayload, PlanLimitError } from "@/lib/billing/enforce"
import { getBotInfo, setWebhook } from "@/lib/telegram-api"
import { telegramWebhookSecret, telegramWebhookUrl } from "@/lib/telegram-webhook"
import { TELEGRAM_TOKEN_HELP, TELEGRAM_TOKEN_PATTERN } from "@/lib/telegram-token"
import { sealAccessToken } from "@/lib/token-crypto"

export { TELEGRAM_TOKEN_HELP, TELEGRAM_TOKEN_PATTERN }

export type TelegramConnectResult =
  | { ok: true; bot: { id: string; name: string; username: string }; webhookSubscribed: boolean }
  | { ok: false; status: number; error: string; limit?: unknown }

/** Turns Telegram's raw error text into something a customer can act on. */
export function friendlyTelegramError(raw: string | undefined): string {
  const text = String(raw || "")
  if (/unauthorized|not found|404|401/i.test(text)) {
    return "Telegram rejected this token. Copy it again from @BotFather: send /mybots, pick your bot, then API Token."
  }
  if (/fetch failed|network|ENOTFOUND|ECONN|ETIMEDOUT|timeout/i.test(text)) {
    return "We could not reach Telegram. Wait a minute and try again."
  }
  return `Telegram said: ${text || "unknown error"}`
}

export function resolveAppUrl(forwardedOrigin: string): { url: string; local: boolean } {
  const raw = process.env.NEXT_PUBLIC_APP_URL || forwardedOrigin || BRAND.appUrl
  let url = raw.trim().replace(/^['"]+|['"]+$/g, "").replace(/\/+$/, "")
  if (!url.startsWith("http://") && !url.startsWith("https://")) url = `https://${url}`
  // Telegram refuses plain-HTTP webhooks, so a local dev URL cannot be registered.
  return { url, local: url.includes("localhost") || url.startsWith("http://") }
}

/**
 * Checks a bot token with Telegram, registers the webhook and saves the sealed
 * token, so the bot answers as soon as this returns. Used by the dashboard
 * "Connect Telegram" dialog and by the onboarding form.
 */
export async function connectTelegramBot(
  supabase: any,
  input: { account: any; profileId: number | string; botToken: string; forwardedOrigin?: string },
): Promise<TelegramConnectResult> {
  const botToken = input.botToken.trim()
  if (!TELEGRAM_TOKEN_PATTERN.test(botToken)) return { ok: false, status: 400, error: TELEGRAM_TOKEN_HELP }

  const info = await getBotInfo(botToken)
  if (!info.ok || !info.bot) return { ok: false, status: 400, error: friendlyTelegramError(info.error) }
  const bot = info.bot

  try {
    await assertChannelConnect(supabase, input.account, { platform: "telegram", pageId: String(bot.id) })
  } catch (error) {
    if (error instanceof PlanLimitError) return { ok: false, status: 402, error: error.message, limit: limitPayload(error) }
    throw error
  }

  const app = resolveAppUrl(input.forwardedOrigin || "")
  let webhookSubscribed = false
  if (app.local) {
    console.warn(`[Telegram Connect] Skipping webhook registration for local development: ${app.url}`)
  } else {
    const registered = await setWebhook(botToken, telegramWebhookUrl(app.url, String(bot.id)), telegramWebhookSecret(botToken))
    if (!registered.ok) {
      return { ok: false, status: 502, error: `Telegram would not accept our webhook address: ${registered.error || "unknown error"}. Try again in a minute.` }
    }
    webhookSubscribed = true
  }

  const pageId = String(bot.id)
  const row: Record<string, unknown> = {
    user_id: input.profileId,
    account_id: input.account.id,
    platform: "telegram",
    page_id: pageId,
    external_account_id: pageId,
    access_token: sealAccessToken(botToken),
    metadata: {
      name: bot.first_name,
      username: bot.username,
      is_bot: bot.is_bot,
      webhook_subscribed: webhookSubscribed,
      webhook_secret_v2: webhookSubscribed,
    },
  }

  const existing = await supabase.from("platform_connections").select("id").eq("platform", "telegram").eq("page_id", pageId).maybeSingle()
  const save = (data: Record<string, unknown>) =>
    existing.data ? supabase.from("platform_connections").update(data).eq("id", existing.data.id) : supabase.from("platform_connections").insert(data)

  let { error } = await save(row)
  if (error && /account_id/i.test(error.message || "")) {
    const { account_id: _ignored, ...withoutAccount } = row
    error = (await save(withoutAccount)).error
  }
  if (error) {
    console.error("[Telegram Connect] Failed to save connection:", error)
    return { ok: false, status: 500, error: "Failed to save connection to database" }
  }

  return { ok: true, bot: { id: pageId, name: bot.first_name, username: bot.username }, webhookSubscribed }
}
