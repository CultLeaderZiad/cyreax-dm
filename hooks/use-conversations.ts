"use client"

import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import type { Conversation } from "@/types/db"

/** The inbox list, under one key so the navigation, overview and inbox share a single request. */
export function useConversations(enabled = true) {
  const { data, error, isLoading } = useSWR<Conversation[]>(enabled ? "/api/inbox/conversations" : null, fetcher, {
    refreshInterval: 60_000,
    dedupingInterval: 10_000,
  })
  return { conversations: Array.isArray(data) ? data : EMPTY, error, isLoading }
}

const EMPTY: Conversation[] = []
