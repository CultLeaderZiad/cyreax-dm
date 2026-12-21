import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { decideAgentTurn, parseModelPayload } = await import("../lib/ai-agent/decide.ts")
const { DEFAULT_AGENT_SETTINGS: settings } = await import("../lib/ai-agent/guardrails.ts")

const chunk = (content: string, similarity = 0.9) => ({ id: "1", content, similarity })
const down = (message: string, content: string, similarity?: number) =>
  decideAgentTurn({ message, settings, retrieved: [chunk(content, similarity)], modelText: null })

describe("agent replies when the model gives nothing usable", () => {
  it("hands off instead of calling the question off topic", () => {
    const decision = down("I want a refund", "Q: What sizes do you have?\nA: M and L.", 0.07)
    assert.equal(decision.handoff, true)
    assert.equal(decision.handoffReason, "ai_unavailable")
    assert.doesNotMatch(decision.reply, /M and L|products, services/)
  })
  it("never sends a note or a loosely related answer", () => {
    assert.doesNotMatch(down("do you have a discount", "Internal note: do not discount.").reply, /Internal/)
    assert.equal(down("can you do refunds", "Q: Do you ship to Alexandria?\nA: Yes.").handoff, true)
  })
  it("uses the saved answer when the question clearly matches", () => {
    const decision = down("do you ship to Alexandria?", "Q: Do you ship to Alexandria?\nA: Yes, 2-3 days.")
    assert.equal(decision.reply, "Yes, 2-3 days.")
    assert.equal(decision.handoff, false)
  })
  it("does not forward cut-off JSON", () => {
    assert.equal(parseModelPayload('{"reply":"Hello there, we have').reply, undefined)
    assert.equal(parseModelPayload('```json\n{"reply":"Hi').reply, undefined)
    assert.equal(parseModelPayload("Plain answer").reply, "Plain answer")
  })
})
