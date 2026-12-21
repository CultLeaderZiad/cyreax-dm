import { detectDialect, type DialectDetection } from "@/lib/ai-agent/dialect"
import { applyGuardrails, handoffLine, isSmallTalk, type AgentSettings } from "@/lib/ai-agent/guardrails"
import { extractLeadFields } from "@/lib/ai-agent/qualify"
import { computeLexicalOverlap, type RetrievedChunk } from "@/lib/ai-agent/retrieve"

export interface AgentDecision {
  reply: string
  dialect: DialectDetection["dialect"]
  gulf: DialectDetection["gulf"]
  arabizi: boolean
  confidence: number
  handoff: boolean
  handoffReason: string | null
  offTopic: boolean
  sources: Array<{ id: string; excerpt: string; similarity: number }>
  fields: Record<string, string>
}

interface ModelPayload {
  reply?: string
  confidence?: number
  handoff?: boolean
  fields?: Record<string, string>
  used_source_ids?: number[]
}

export function parseModelPayload(raw: string | null): ModelPayload {
  if (!raw) return {}
  const start = raw.indexOf("{")
  const end = raw.lastIndexOf("}")
  // A cut-off JSON answer must never reach the customer as text.
  const asText = /^\s*(```(?:json)?\s*)?\{/i.test(raw) ? {} : { reply: raw.trim() }
  if (start < 0 || end <= start) return asText
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1))
    if (!parsed || typeof parsed !== "object") return asText
    return parsed as ModelPayload
  } catch {
    return asText
  }
}

const FILLER = new Set(
  "a an the is are am do does did i you we my your me it to of in on for and or can could will would how what where when have has want please هل في من على عن الى إلى انا أنا انت عندكم عندك ممكن لو يا ما ايه إيه".split(" "),
)

/**
 * The saved answer for a question the model could not handle. Only a Q&A entry
 * whose question clearly matches: anything looser could send the wrong answer,
 * or an internal note, to a customer.
 */
function savedAnswer(message: string, top: RetrievedChunk | undefined): string {
  const match = top?.content.match(/^\s*(?:Q|س|السؤال):\s*([^\n]+)\n\s*(?:A|ج|الجواب|الإجابة):\s*([\s\S]+)$/i)
  if (!match) return ""
  const words = message
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !FILLER.has(word))
  return computeLexicalOverlap(words.join(" "), match[1]) >= 0.6 ? match[2].trim() : ""
}

/**
 * Pure turn. The caller supplies the model text and the retrieved passages.
 * Guardrails can replace the reply, force a handoff, or drop an invented price.
 */
export function decideAgentTurn(input: {
  message: string
  settings: AgentSettings
  retrieved: RetrievedChunk[]
  modelText: string | null
}): AgentDecision {
  const detection = detectDialect(input.message)
  const model = parseModelPayload(input.modelText)
  const used = new Set((model.used_source_ids || []).map((id) => Number(id)))
  const chosen = used.size
    ? input.retrieved.filter((_, index) => used.has(index + 1))
    : input.retrieved.slice(0, 3)

  let rawReply = String(model.reply || "").trim()
  let confidence = Number(model.confidence ?? 0.8)
  // No usable model reply (provider down, over quota, or broken output).
  let unanswered = false
  if (!rawReply) {
    rawReply = savedAnswer(input.message, input.retrieved[0])
    if (rawReply) confidence = 0.85
    else unanswered = !isSmallTalk(input.message)
  }

  const guarded = applyGuardrails({
    message: input.message,
    reply: rawReply,
    confidence,
    detection,
    retrieved: input.retrieved,
    settings: input.settings,
    modelHandoff: model.handoff === true,
  })
  if (unanswered && guarded.handoffReason !== "human_requested") {
    Object.assign(guarded, {
      reply: handoffLine(detection.dialect),
      handoff: true,
      handoffReason: "ai_unavailable",
      offTopic: false,
    })
  }
  const fields = extractLeadFields(input.message, model.fields || {})
  const wanted = new Set(input.settings.qualifyFields.map((field) => field.toLowerCase()))
  const captured: Record<string, string> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (wanted.size === 0 || wanted.has(key)) captured[key] = value
  }
  return {
    reply: guarded.reply,
    dialect: detection.dialect,
    gulf: detection.gulf,
    arabizi: detection.arabizi,
    confidence: guarded.confidence,
    handoff: guarded.handoff,
    handoffReason: guarded.handoffReason,
    offTopic: guarded.offTopic,
    sources: chosen.map((chunk) => ({
      id: chunk.id,
      excerpt: chunk.content.slice(0, 240),
      similarity: Number(chunk.similarity.toFixed(4)),
    })),
    fields: captured,
  }
}
