export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { forbidBelow, requireSessionUser } from "@/lib/auth"
import { deliverContent } from "@/lib/channels/deliver"
import { createTelegramAdapter } from "@/lib/channels/adapters"
import { accountMayAutomate } from "@/lib/channels/pipeline"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { setWebhook } from "@/lib/telegram-api"
import { resolveAppUrl } from "@/lib/telegram-connect"
import { newTestCode, telegramStatus } from "@/lib/telegram-test"
import { telegramWebhookSecret, telegramWebhookUrl } from "@/lib/telegram-webhook"
import { openAccessToken } from "@/lib/token-crypto"

async function open(request: NextRequest) {
  const session = await requireSessionUser(request)
  if (session.response) return { response: session.response }
  const supabase = await getSupabaseBypassClient()
  const { data } = session.igUser?.id
    ? await supabase.from("platform_connections").select("*").eq("user_id", session.igUser.id).eq("platform", "telegram").limit(1)
    : { data: [] }
  const connection = data?.[0] || null
  let token: string | null = null
  try {
    token = connection ? openAccessToken(connection.access_token) || null : null
  } catch {
    token = null
  }
  const forwarded = request.headers.get("x-forwarded-proto") === "https" ? request.headers.get("x-forwarded-host") : null
  return { session, supabase, connection, token, app: resolveAppUrl(forwarded ? `https://${forwarded}` : "") }
}

/** Can the connected bot receive and answer messages right now? */
export async function GET(request: NextRequest) {
  const ctx = await open(request)
  if ("response" in ctx && ctx.response) return ctx.response
  const { supabase, connection, token, app, session } = ctx as Exclude<typeof ctx, { response: any }>
  const active = await accountMayAutomate(supabase, session.user as any)
  return NextResponse.json(await telegramStatus(connection, token, app.url, active))
}

/**
 * link:   a one-time link that opens the bot for the owner's check
 * repair: tells Telegram our address again
 * send:   sends a draft reply to the owner's own chat with the bot
 */
export async function POST(request: NextRequest) {
  const ctx = await open(request)
  if ("response" in ctx && ctx.response) return ctx.response
  const { supabase, connection, token, app, session } = ctx as Exclude<typeof ctx, { response: any }>
  const body = await request.json().catch(() => ({}))
  const denied = forbidBelow(session.user.workspace_role, body.action === "repair" ? "admin" : "member")
  if (denied) return denied
  if (!connection || !token) return NextResponse.json({ error: "not_connected" }, { status: 409 })
  const metadata = connection.metadata || {}
  const save = (patch: Record<string, unknown>) => supabase.from("platform_connections").update({ metadata: { ...metadata, ...patch } }).eq("id", connection.id)

  if (body.action === "link") {
    const code = newTestCode()
    const { error } = await save({ test_code: code, test_code_at: new Date().toISOString() })
    if (error) return NextResponse.json({ error: "failed" }, { status: 500 })
    return NextResponse.json({ link: `https://t.me/${metadata.username}?start=${code}` })
  }

  if (body.action === "repair") {
    if (app.local) return NextResponse.json({ error: "local" }, { status: 400 })
    const result = await setWebhook(token, telegramWebhookUrl(app.url, String(connection.page_id)), telegramWebhookSecret(token))
    if (!result.ok) return NextResponse.json({ error: "failed", detail: result.error }, { status: 502 })
    await save({ webhook_subscribed: true, webhook_secret_v2: true })
    return NextResponse.json({ ok: true })
  }

  if (body.action === "send") {
    if (!metadata.test_chat_id) return NextResponse.json({ error: "no_chat" }, { status: 409 })
    if (!body.content || typeof body.content !== "object") return NextResponse.json({ error: "empty" }, { status: 400 })
    try {
      const sent = await deliverContent(createTelegramAdapter(), { accessToken: token, recipientId: metadata.test_chat_id }, body.content)
      if (!sent.ok) return NextResponse.json({ error: "empty" }, { status: 400 })
      return NextResponse.json({ ok: true })
    } catch (error) {
      return NextResponse.json({ error: "failed", detail: String((error as Error).message).slice(0, 200) }, { status: 502 })
    }
  }
  return NextResponse.json({ error: "unknown_action" }, { status: 400 })
}
