export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { requireSessionUser } from "@/lib/auth"
import { openAccessToken } from "@/lib/token-crypto"

/**
 * GET /api/inbox/avatar?c=<conversation id>
 *
 * Telegram keeps profile pictures behind the bot token, so the picture is
 * fetched here and streamed back. The token never reaches the browser and the
 * stored value (tg:<file_id>) is not a usable URL on its own.
 */
export async function GET(request: NextRequest) {
  const result = await requireSessionUser(request)
  if (result.response) return result.response
  const { user: account, igUser } = result
  const userId = igUser?.id || account.id
  const conversationId = request.nextUrl.searchParams.get("c") || ""
  if (!conversationId) return new NextResponse(null, { status: 400 })

  const supabase = await getSupabaseBypassClient()
  const conv = await supabase
    .from("conversations")
    .select("id, platform, recipient_avatar_url, channel_account_id")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .maybeSingle()
  const found = conv.data as { platform?: string | null; recipient_avatar_url?: string | null; channel_account_id?: string | null } | null
  const stored = String(found?.recipient_avatar_url || "")
  if (!found || found.platform !== "telegram" || !stored.startsWith("tg:")) return new NextResponse(null, { status: 404 })

  const connections = await supabase.from("platform_connections").select("access_token, page_id").eq("user_id", userId).eq("platform", "telegram").limit(10)
  const rows = (connections.data || []) as Array<{ access_token?: string | null; page_id?: string | null }>
  const row = rows.find((r) => found.channel_account_id && String(r.page_id) === String(found.channel_account_id)) || rows[0]
  const token = openAccessToken(row?.access_token)
  if (!token) return new NextResponse(null, { status: 404 })

  const info = await fetch(`https://api.telegram.org/bot${token}/getFile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: stored.slice(3) }),
  }).then((r) => r.json()).catch(() => null)
  const path = info?.ok ? String(info.result?.file_path || "") : ""
  if (!path) return new NextResponse(null, { status: 404 })

  const file = await fetch(`https://api.telegram.org/file/bot${token}/${path}`).catch(() => null)
  if (!file?.ok || !file.body) return new NextResponse(null, { status: 404 })
  return new NextResponse(file.body, {
    headers: {
      "Content-Type": file.headers.get("content-type") || "image/jpeg",
      "Cache-Control": "private, max-age=3600",
    },
  })
}
