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

/**
 * Merge a Page's feed posts and its Reels (a separate Graph edge, video_reels)
 * into one newest-first list without duplicates.
 */
export function mergeFacebookContent(rawPosts: any[], rawReels: any[], pageName: string): FacebookContentItem[] {
  const seen = new Set<string>()
  const items: FacebookContentItem[] = [
    ...rawReels.map((r) => ({
      id: String(r.id),
      caption: r.description || "",
      image_url: r.picture || null,
      thumbnail_url: r.picture || null,
      permalink: r.permalink_url || null,
      timestamp: r.created_time || null,
      media_type: "VIDEO" as const,
      author_name: pageName,
    })),
    ...rawPosts.map((p) => ({
      id: String(p.id),
      caption: p.message || "",
      image_url: p.full_picture || null,
      thumbnail_url: p.full_picture || null,
      permalink: p.permalink_url || null,
      timestamp: p.created_time || null,
      media_type: "POST" as const,
      author_name: pageName,
    })),
  ]
  return items
    .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)))
    .sort((x, y) => (Date.parse(y.timestamp || "") || 0) - (Date.parse(x.timestamp || "") || 0))
}
