export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { requireSessionUser } from "@/lib/auth"
import { checkChannels } from "@/lib/channels/health"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { isPlaceholderToken, openAccessToken } from "@/lib/token-crypto"

/** Live connection check for every channel of the current workspace. */
export async function GET(request: NextRequest) {
  const session = await requireSessionUser(request)
  if (session.response) return session.response
  const profileId = session.igUser?.id
  const supabase = await getSupabaseBypassClient()

  const [connections, widgets, conversations] = profileId
    ? await Promise.all([
        supabase.from("platform_connections").select("platform, page_id, access_token").eq("user_id", profileId),
        supabase.from("webchat_widgets").select("allowed_domains").eq("user_id", profileId),
        supabase.from("conversations").select("platform, last_message_at").eq("user_id", profileId).order("last_message_at", { ascending: false }).limit(500),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }]

  const connection = (platform: string) => {
    const row: any = (connections.data || []).find((item: any) => item.platform === platform)
    const token = row ? openAccessToken(row.access_token) : null
    return row && token && !isPlaceholderToken(token) ? { id: String(row.page_id), token } : null
  }
  const facebook = connection("facebook") || connection("messenger")
  const telegram = connection("telegram")
  // requireSessionUser already decrypted this one.
  const instagram = session.igUser?.access_token

  const channels = await checkChannels({
    instagramToken: instagram && !isPlaceholderToken(instagram) ? instagram : null,
    facebook: facebook && { pageId: facebook.id, token: facebook.token },
    telegram: telegram && { botId: telegram.id, token: telegram.token },
    widgets: widgets.data || [],
  })

  const lastMessage: Record<string, string> = {}
  for (const row of (conversations.data || []) as any[]) {
    const key = row.platform === "facebook" ? "messenger" : row.platform || "instagram"
    if (!lastMessage[key] && row.last_message_at) lastMessage[key] = row.last_message_at
  }

  return NextResponse.json({ channels: channels.map((item) => ({ ...item, lastMessageAt: lastMessage[item.channel] || null })) })
}
