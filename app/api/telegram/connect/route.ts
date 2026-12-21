export const dynamic = 'force-dynamic'
import { type NextRequest, NextResponse } from "next/server"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { forbidBelow, requireSessionUser } from "@/lib/auth"
import { connectTelegramBot } from "@/lib/telegram-connect"
import { ensureTenantProfile } from "@/lib/tenant-user"

/**
 * POST /api/telegram/connect
 *
 * Connects a Telegram bot by validating its token, setting the webhook,
 * and securely saving the encrypted token in platform_connections.
 */
export async function POST(request: NextRequest) {
  const result = await requireSessionUser(request)
  if (result.response) return result.response
  const roleDenied = forbidBelow(result.user.workspace_role, "admin")
  if (roleDenied) return roleDenied
  const { user: account, igUser, workspace } = result

  let body: { botToken?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const { botToken } = body
  if (!botToken || typeof botToken !== "string") {
    return NextResponse.json({ error: "Missing or invalid botToken" }, { status: 400 })
  }

  const supabase = await getSupabaseBypassClient()
  let profile = igUser?.id ? igUser : null
  if (!profile) {
    try {
      profile = await ensureTenantProfile(supabase, account, "telegram_managed", workspace?.id)
    } catch (error) {
      console.error("[Telegram Connect] Could not prepare profile:", error)
      return NextResponse.json({ error: "Could not prepare an account profile" }, { status: 500 })
    }
  }

  try {
    const forwardedOrigin = request.headers.get("x-forwarded-proto") === "https" && request.headers.get("x-forwarded-host")
      ? `https://${request.headers.get("x-forwarded-host")}`
      : ""
    const result = await connectTelegramBot(supabase, { account, profileId: profile.id, botToken, forwardedOrigin })
    if (!result.ok) {
      return NextResponse.json(result.limit ? (result.limit as object) : { error: result.error }, { status: result.status })
    }
    console.log(`[Telegram Connect] Connected bot @${result.bot.username}`)
    return NextResponse.json({ success: true, bot: result.bot })
  } catch (error) {
    console.error("[Telegram Connect] Unexpected error:", error)
    return NextResponse.json({ error: "Something went wrong connecting to Telegram. Please try again." }, { status: 500 })
  }
}
