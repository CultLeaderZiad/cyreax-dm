export interface ConversationPage<T = any> {
  conversations: T[]
  nextCursor: string | null
}

/** Accepts the paginated payload and the older bare array. */
export function parseConversationPage(data: unknown): ConversationPage {
  if (Array.isArray(data)) return { conversations: data, nextCursor: null }
  if (data && typeof data === "object" && Array.isArray((data as { conversations?: unknown }).conversations)) {
    const page = data as { conversations: unknown[]; nextCursor?: string | null }
    return { conversations: page.conversations, nextCursor: page.nextCursor || null }
  }
  return { conversations: [], nextCursor: null }
}
