export const dynamic = 'force-dynamic'
import { type NextRequest, NextResponse } from "next/server"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { requireSessionUser } from "@/lib/auth"
import { openAccessToken } from "@/lib/token-crypto"
import { FACEBOOK_GRAPH_BASE } from "@/lib/graph"
import { mergeFacebookContent, pickFacebookPage } from "@/lib/facebook-pages"

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireSessionUser(request)
    if (authResult.response) return authResult.response
    const { user: account, igUser } = authResult

    const supabase = await getSupabaseBypassClient()

    // 1. List the Facebook Pages this workspace connected. The connect flow also
    // stores a row for the person's own profile (metadata.is_user_profile) that
    // has no posts to read, so it must never be picked as the page.
    const select = "id, access_token, page_id, metadata, connected_at"
    let rows: any[] = []
    if (igUser) {
      const { data } = await supabase
        .from("platform_connections")
        .select(select)
        .eq("user_id", igUser.id)
        .in("platform", ["facebook", "messenger"])
        .order("connected_at", { ascending: false })
      rows = data || []
    }

    // Fallback: connections may be keyed by account UUID (older flows write
    // account_id). NEVER filter user_id with account.id — user_id is BIGINT
    // and a UUID value makes PostgREST return 400 "invalid input syntax for
    // type bigint", which used to wipe every connection from the UI.
    if (rows.length === 0 && account) {
      const { data } = await supabase
        .from("platform_connections")
        .select(select)
        .eq("account_id", account.id)
        .in("platform", ["facebook", "messenger"])
        .order("connected_at", { ascending: false })
      rows = data || []
    }

    const picked = pickFacebookPage(rows, request.nextUrl.searchParams.get("page_id"))
    const { pages, page } = picked
    const conn = picked.row

    if (!conn || !page) {
      return NextResponse.json({
        data: [],
        pages: [],
        page: null,
        warning: "No connected Facebook Page found. Connect a Page in Connected Platforms.",
      })
    }

    const { page_id } = conn
    const access_token = openAccessToken(conn.access_token)
    if (!access_token) {
      return NextResponse.json({
        data: [],
        pages,
        page,
        warning: "This Page needs to be reconnected in Connected Platforms.",
      })
    }

    // 2. Fetch the Page's posts and its Reels. Reels are a separate Graph edge
    // (video_reels): a Page that only publishes Reels has an empty /posts.
    const token = encodeURIComponent(access_token)
    const base = `${FACEBOOK_GRAPH_BASE}/${encodeURIComponent(page_id)}`
    const call = async (edge: string, fields: string) => {
      const res = await fetch(`${base}/${edge}?fields=${fields}&limit=30&access_token=${token}`, { cache: "no-store" })
      return res.json().catch(() => ({ error: { message: "Invalid response from Facebook" } }))
    }
    const [postsData, reelsData] = await Promise.all([
      call("posts", "id,message,created_time,full_picture,permalink_url,attachments{media_type,unshimmed_url,target{id}}"),
      call("video_reels", "id,description,created_time,permalink_url,picture"),
    ])

    // Only fail when neither edge worked; one edge failing (for example a Page
    // with no Reels access) must not hide the other one.
    const failure = postsData.error && reelsData.error ? postsData.error : null
    if (failure) {
      console.error("[FB Posts] Graph API Error:", failure)
      if (failure.code === 190) {
        return NextResponse.json(
          { error: "Facebook access token expired. Please reconnect your Facebook Page in Connected Platforms.", pages, page },
          { status: 401 }
        )
      }
      if ([10, 200, 283].includes(Number(failure.code))) {
        return NextResponse.json(
          { error: `Cyreax cannot read posts of "${page.name}". Reconnect the Page and allow the post-reading permission.`, pages, page },
          { status: 403 }
        )
      }
      return NextResponse.json({ error: failure.message || "Failed to fetch Facebook posts", pages, page }, { status: 500 })
    }

    const rawPosts = Array.isArray(postsData.data) ? postsData.data : []
    const rawReels = Array.isArray(reelsData.data) ? reelsData.data : []
    const posts = mergeFacebookContent(rawPosts, rawReels, page.name)

    return NextResponse.json({ data: posts, pages, page })
  } catch (error: any) {
    console.error("[FB Posts] Server Error:", error)
    return NextResponse.json({ error: error?.message || "Server error fetching Facebook posts" }, { status: 500 })
  }
}
