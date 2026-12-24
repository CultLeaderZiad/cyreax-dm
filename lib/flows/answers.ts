import { keywordMatches } from "@/lib/webhook-utils"

/** One thing the customer can answer with: a button, or words they type themselves. */
export interface FlowAnswer {
  title: string
  payload: string
  url?: string
  /** Comma separated words that count as this answer when typed. */
  keywords?: string
  /** No button is shown; only the typed words lead here. */
  typedOnly?: boolean
}

export function readAnswers(value: unknown): FlowAnswer[] {
  if (!Array.isArray(value)) return []
  const answers: FlowAnswer[] = []
  for (const item of value) {
    if (!item || typeof item !== "object") continue
    const row = item as Record<string, unknown>
    const title = String(row.title || "").trim()
    if (!title) continue
    answers.push({
      title,
      payload: String(row.payload || title),
      url: row.url ? String(row.url) : undefined,
      keywords: row.keywords ? String(row.keywords) : undefined,
      typedOnly: row.typedOnly === true || undefined,
    })
  }
  return answers
}

/** Which answer a typed message means, or null when it matches none of them. */
export function matchTypedAnswer(data: Record<string, unknown> | undefined, text: string): string | null {
  if (!data || !text.trim()) return null
  const answers = [...readAnswers(data.buttons), ...readAnswers(data.quickReplies)].filter((answer) => !answer.url)
  const said = text.trim().toLowerCase()
  const exact = answers.find((answer) => answer.title.toLowerCase() === said)
  if (exact) return exact.payload
  const byWord = answers.find((answer) => keywordMatches([answer.title, answer.keywords].filter(Boolean).join(","), text))
  return byWord ? byWord.payload : null
}
