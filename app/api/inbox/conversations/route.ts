export const dynamic = 'force-dynamic'
import { type NextRequest, NextResponse } from "next/server"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { requireSessionUser } from "@/lib/auth"
import { profileId } from "@/lib/profile-id"

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100

function pageLimit(value: string | null): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIMIT
  return Math.min(MAX_LIMIT, Math.floor(parsed))
}

function decodeCursor(value: string | null): { at: string; id: string } | null {
  if (!value) return null
  const split = value.lastIndexOf("|")
  if (split <= 0) return null
  const at = value.slice(0, split)
  const id = value.slice(split + 1)
  if (!at || !id) return null
  return { at, id }
}

function encodeCursor(row: { last_message_at?: string | null; id?: string | null }): string | null {
  if (!row?.id || !row.last_message_at) return null
  return `${row.last_message_at}|${row.id}`
}

export async function GET(request: NextRequest) {
    try {
        const result = await requireSessionUser(request)
        if (result.response) return result.response
        const { user: account, igUser } = result
        const igUserId = profileId(igUser?.id || account.id)
        const limit = pageLimit(request.nextUrl.searchParams.get("limit"))
        const cursor = decodeCursor(request.nextUrl.searchParams.get("cursor"))

        const supabase = await getSupabaseBypassClient()
        const conversations = await loadPage(supabase, igUserId, limit, cursor)
        if (conversations.error) throw conversations.error
        const page = conversations.rows

        const recipientIds = page.map((c: any) => c.recipient_id).filter(Boolean)
        const pausedSet = new Set<string>()

        if (recipientIds.length > 0) {
            const { data: pausedContacts } = await supabase
                .from("contacts")
                .select("external_id, channel, bot_paused")
                .eq("user_id", igUserId)
                .eq("bot_paused", true)
                .in("external_id", recipientIds)

            if (pausedContacts) {
                for (const cnt of pausedContacts) {
                    pausedSet.add(cnt.external_id)
                    if (cnt.channel) pausedSet.add(`${cnt.channel}:${cnt.external_id}`)
                }
            }
        }

        const enriched = page.map((c: any) => ({
            ...c,
            user_id: c.user_id == null ? c.user_id : profileId(c.user_id),
            last_message_preview: c.last_message_preview || null,
            bot_paused: Boolean(
                c.bot_paused ||
                pausedSet.has(c.recipient_id) ||
                (c.platform && pausedSet.has(`${c.platform}:${c.recipient_id}`))
            ),
        }))

        const nextCursor = conversations.hasMore ? encodeCursor(enriched[enriched.length - 1]) : null
        return NextResponse.json({ conversations: enriched, nextCursor })
    } catch (error) {
        console.error("[Inbox] Conversations GET error:", error)
        return NextResponse.json({ error: "Failed to fetch conversations" }, { status: 500 })
    }
}

async function loadPage(supabase: any, userId: string, limit: number, cursor: { at: string; id: string } | null) {
  const base = () => supabase.from("conversations").select("*").eq("user_id", userId)
  if (!cursor) {
    const { data, error } = await base()
      .order("last_message_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(limit + 1)
    if (error) return { error, rows: [] as any[], hasMore: false }
    const rows = data || []
    return { error: null, rows: rows.slice(0, limit), hasMore: rows.length > limit }
  }

  const older = await base()
    .lt("last_message_at", cursor.at)
    .order("last_message_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1)
  if (older.error) return { error: older.error, rows: [] as any[], hasMore: false }
  const sameTime = await base()
    .eq("last_message_at", cursor.at)
    .lt("id", cursor.id)
    .order("id", { ascending: false })
    .limit(limit + 1)
  if (sameTime.error) return { error: sameTime.error, rows: [] as any[], hasMore: false }

  const merged = [...(sameTime.data || []), ...(older.data || [])]
  merged.sort((a: any, b: any) => {
    const at = String(a.last_message_at || "")
    const bt = String(b.last_message_at || "")
    if (at !== bt) return at < bt ? 1 : -1
    return String(a.id) < String(b.id) ? 1 : -1
  })
  return { error: null, rows: merged.slice(0, limit), hasMore: merged.length > limit }
}
