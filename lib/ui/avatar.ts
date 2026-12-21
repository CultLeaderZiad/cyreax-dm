/** Turns what the API stores into something an <img> can load. Pure, so it is tested without React. */
export function avatarSrc(value: string | null | undefined, conversationId?: string | null): string | null {
  if (!value) return null
  if (value.startsWith("tg:")) return conversationId ? `/api/inbox/avatar?c=${encodeURIComponent(conversationId)}` : null
  return value.startsWith("https://") || value.startsWith("/") ? value : null
}

export function initialsOf(name: string | null | undefined, fallback = "?"): string {
  const cleaned = String(name || "").replace(/[@_.]+/g, " ").trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return cleaned ? cleaned.slice(0, 2).toUpperCase() : fallback
}
