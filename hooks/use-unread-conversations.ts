"use client"

import { useConversations } from "@/hooks/use-conversations"

/** Open conversations with a customer message nobody has read. */
export function useUnreadConversations(): number {
  const { conversations } = useConversations()
  return conversations.filter((c) => c.unread && (c.status || "open") === "open").length
}
