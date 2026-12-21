export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { aiErrorResponse } from "@/lib/ai-errors"
import { requireSessionUser } from "@/lib/auth"
import { generateGroqCompletion } from "@/lib/groq-client"

const MAX_CHARS = 1500

/**
 * POST /api/inbox/rewrite { text }
 *
 * Rewrites an agent's draft reply in a friendly Egyptian dialect before they
 * send it. The model may only change the wording: it is told not to add
 * promises, prices, dates or facts the agent did not write.
 */
export async function POST(request: NextRequest) {
  try {
    const result = await requireSessionUser(request)
    if (result.response) return result.response

    const body = await request.json().catch(() => null)
    const text = typeof body?.text === "string" ? body.text.trim() : ""
    if (!text) return NextResponse.json({ error: "Write a reply first." }, { status: 400 })
    if (text.length > MAX_CHARS) return NextResponse.json({ error: `Keep the reply under ${MAX_CHARS} characters.` }, { status: 400 })

    const completion = await generateGroqCompletion(result.user.id, "inbox_rewrite", {
      messages: [
        {
          role: "system",
          content:
            "You rewrite a customer-support reply in friendly, natural Egyptian Arabic (Egyptian colloquial). " +
            "Keep the meaning exactly. Do NOT add promises, prices, delivery times, discounts or any fact that is not in the original. " +
            "Keep names, numbers, links and emojis unchanged. If the reply is in another language, keep that language and only make it warmer. " +
            "Return ONLY the rewritten reply, with no quotes and no explanation.",
        },
        { role: "user", content: text },
      ] as any,
      temperature: 0.4,
      max_tokens: 400,
    })

    const rewritten = (completion || "").trim().replace(/^["'`]+|["'`]+$/g, "").trim()
    if (!rewritten) {
      return NextResponse.json({ error: "Could not rewrite right now. Try again in a moment." }, { status: 503 })
    }
    return NextResponse.json({ text: rewritten })
  } catch (error) {
    const response = aiErrorResponse(error)
    if (response) return response
    console.error("[inbox/rewrite] failed:", error)
    return NextResponse.json({ error: "Could not rewrite right now. Try again in a moment." }, { status: 500 })
  }
}
