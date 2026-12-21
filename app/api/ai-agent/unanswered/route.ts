export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { workspaceSession, isMissingTable } from "@/lib/flows/session"
import { groupUnanswered, type AnswerLogRow } from "@/lib/ai-agent/unanswered"

const WINDOW_DAYS = 30

export async function GET(request: NextRequest) {
  const session = await workspaceSession(request)
  if ("response" in session && session.response) return session.response
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString()

  const logs = await session.supabase
    .from("ai_answer_logs")
    .select("question, handoff, handoff_reason, created_at")
    .eq("user_id", session.userId)
    .eq("handoff", true)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(500)
  if (logs.error) {
    if (isMissingTable(logs.error)) return NextResponse.json({ questions: [], migration_required: true })
    return NextResponse.json({ error: "Failed to load questions" }, { status: 500 })
  }

  // A question with a saved FAQ is answered, so it drops off the list.
  const faqs = await session.supabase
    .from("knowledge_sources")
    .select("title")
    .eq("user_id", session.userId)
    .eq("kind", "faq")
  const answeredTitles = ((faqs.data as { title: string }[] | null) || []).map((f) => f.title)

  const questions = groupUnanswered((logs.data as AnswerLogRow[]) || [], answeredTitles)
  return NextResponse.json({ questions, windowDays: WINDOW_DAYS })
}
