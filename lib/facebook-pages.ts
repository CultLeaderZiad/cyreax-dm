export interface FacebookConnectionRow {
  page_id?: string | null
  access_token?: string | null
  metadata?: { name?: string; is_user_profile?: boolean } | null
}

export interface FacebookPageOption {
  id: string
  name: string
}

/**
 * Pick which connected Facebook Page to read posts from.
 * Rows must be newest first. The person's own profile row (written by the
 * connect flow next to the Pages) has no posts and is never a candidate.
 */
export function pickFacebookPage<T extends FacebookConnectionRow>(
  rows: T[],
  requestedPageId?: string | null,
): { pages: FacebookPageOption[]; row: T | null; page: FacebookPageOption | null } {
  const byPage = new Map<string, T>()
  for (const row of rows) {
    if (!row.page_id || !row.access_token) continue
    if (row.metadata?.is_user_profile) continue
    const key = String(row.page_id)
    if (!byPage.has(key)) byPage.set(key, row)
  }
  const pages = [...byPage.entries()].map(([id, row]) => ({ id, name: String(row.metadata?.name || id) }))
  if (pages.length === 0) return { pages, row: null, page: null }
  const page = pages.find((entry) => entry.id === requestedPageId) || pages[0]
  return { pages, row: byPage.get(page.id) || null, page }
}

export interface FacebookContentItem {
  id: string
  caption: string
  image_url: string | null
  thumbnail_url: string | null
  permalink: string | null
  timestamp: string | null
  media_type: "POST" | "VIDEO"
  author_name: string
}

const FACEBOOK_ORIGIN = "https://www.facebook.com"

/** Graph returns some permalinks as paths ("/reel/123"); opening those on our own domain is a 404. */
export function absoluteFacebookUrl(value: unknown, fallbackId?: string | null, kind: "reel" | "post" = "post"): string | null {
  const raw = typeof value === "string" ? value.trim() : ""
  if (/^https?:\/\//i.test(raw)) return raw
  if (raw.startsWith("/")) return `${FACEBOOK_ORIGIN}${raw}`
  if (raw) return `${FACEBOOK_ORIGIN}/${raw}`
  if (fallbackId) return kind === "reel" ? `${FACEBOOK_ORIGIN}/reel/${fallbackId}` : `${FACEBOOK_ORIGIN}/${fallbackId}`
  return null
}

/** "123_456" and "456" name the same Facebook object, so compare on the part after the Page prefix. */
export function facebookContentKey(id: unknown): string {
  const text = String(id ?? "").trim()
  const index = text.lastIndexOf("_")
  return index >= 0 ? text.slice(index + 1) : text
}

function captionKey(item: { caption: string }): string {
  return item.caption.replace(/\s+/g, " ").trim().toLowerCase()
}

/**
 * Merge a Page's feed posts and its Reels (a separate Graph edge, video_reels)
 * into one newest-first list. A Reel also shows up in the feed as a post, so
 * the same item is dropped when it matches on id, on the media the post
 * attaches, or on identical caption published within two minutes.
 * The Reel entry wins because its id is the video itself.
 */
export function mergeFacebookContent(rawPosts: any[], rawReels: any[], pageName: string): FacebookContentItem[] {
  const reels: FacebookContentItem[] = rawReels.map((r) => ({
    id: String(r.id),
    caption: r.description || "",
    image_url: r.picture || null,
    thumbnail_url: r.picture || null,
    permalink: absoluteFacebookUrl(r.permalink_url, String(r.id), "reel"),
    timestamp: r.created_time || null,
    media_type: "VIDEO" as const,
    author_name: pageName,
  }))
  const posts: Array<FacebookContentItem & { targets: string[] }> = rawPosts.map((p) => ({
    id: String(p.id),
    caption: p.message || "",
    image_url: p.full_picture || null,
    thumbnail_url: p.full_picture || null,
    permalink: absoluteFacebookUrl(p.permalink_url, String(p.id), "post"),
    timestamp: p.created_time || null,
    media_type: "POST" as const,
    author_name: pageName,
    targets: (Array.isArray(p.attachments?.data) ? p.attachments.data : [])
      .map((a: any) => facebookContentKey(a?.target?.id))
      .filter(Boolean),
  }))

  const kept: FacebookContentItem[] = []
  const keys = new Set<string>()
  const add = (item: FacebookContentItem, extra: string[] = []) => {
    const own = facebookContentKey(item.id)
    if (keys.has(own) || extra.some((key) => keys.has(key))) return false
    const time = Date.parse(item.timestamp || "")
    const caption = captionKey(item)
    if (caption && Number.isFinite(time)) {
      const twin = kept.find((other) => {
        const otherTime = Date.parse(other.timestamp || "")
        return captionKey(other) === caption && Number.isFinite(otherTime) && Math.abs(otherTime - time) <= 120_000
      })
      if (twin) return false
    }
    keys.add(own)
    kept.push(item)
    return true
  }
  for (const reel of reels) add(reel)
  for (const post of posts) {
    const { targets, ...item } = post
    add(item, targets)
  }
  return kept.sort((x, y) => (Date.parse(y.timestamp || "") || 0) - (Date.parse(x.timestamp || "") || 0))
}
