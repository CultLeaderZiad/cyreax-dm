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
