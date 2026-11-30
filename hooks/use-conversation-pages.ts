"use client"

import { useCallback, useEffect, useState } from "react"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { parseConversationPage } from "@/lib/inbox/conversation-page"

export function useConversationPages(enabled: boolean) {
  const [cursor, setCursor] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<any[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)

  const key = enabled
    ? `/api/inbox/conversations?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`
    : null
  const { data, isLoading } = useSWR(key, fetcher)

  useEffect(() => {
    if (!data) return
    const parsed = parseConversationPage(data)
    setNextCursor(parsed.nextCursor)
    setLoaded((current) => {
      if (!cursor) return parsed.conversations
      const ids = new Set(current.map((row) => row.id))
      const fresh = parsed.conversations.filter((row) => row?.id && !ids.has(row.id))
      return fresh.length ? [...current, ...fresh] : current
    })
  }, [data, cursor])

  const loadMore = useCallback(() => {
    if (nextCursor) setCursor(nextCursor)
  }, [nextCursor])

  return {
    conversations: loaded,
    isLoading: isLoading && loaded.length === 0,
    hasMore: Boolean(nextCursor),
    loadMore,
  }
}
