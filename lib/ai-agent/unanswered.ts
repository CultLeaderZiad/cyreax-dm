export interface AnswerLogRow {
  question: string
  handoff: boolean
  handoff_reason?: string | null
  created_at: string
}

export interface UnansweredQuestion {
  question: string
  count: number
  lastSeen: string
  reason: string | null
}

const normalize = (q: string) => q.trim().replace(/\s+/g, " ").toLowerCase()

/**
 * Questions the agent handed off to a human, grouped by wording, most asked first.
 * A question that already has a saved FAQ with the same title is treated as answered.
 */
export function groupUnanswered(rows: AnswerLogRow[], answeredTitles: string[], limit = 20): UnansweredQuestion[] {
  const answered = new Set(answeredTitles.map(normalize))
  const groups = new Map<string, UnansweredQuestion>()
  for (const row of rows) {
    if (!row.handoff) continue
    const key = normalize(row.question || "")
    if (!key || answered.has(key)) continue
    const existing = groups.get(key)
    if (existing) {
      existing.count += 1
      if (row.created_at > existing.lastSeen) existing.lastSeen = row.created_at
      existing.reason = existing.reason || row.handoff_reason || null
    } else {
      groups.set(key, { question: row.question.trim(), count: 1, lastSeen: row.created_at, reason: row.handoff_reason || null })
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || (a.lastSeen < b.lastSeen ? 1 : -1))
    .slice(0, limit)
}
