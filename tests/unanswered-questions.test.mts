import test from "node:test"
import assert from "node:assert/strict"
import { groupUnanswered } from "../lib/ai-agent/unanswered.ts"

const row = (question: string, handoff = true, created_at = "2026-12-20T10:00:00Z", handoff_reason: string | null = null) => ({ question, handoff, created_at, handoff_reason })

test("groups the same question and sorts by how often it was asked", () => {
  const out = groupUnanswered([row("بكام الشحن؟"), row("  بكام   الشحن؟ "), row("هل في ضمان؟"), row("بكام الشحن؟", true, "2026-12-21T09:00:00Z")], [])
  assert.deepEqual(out.map((q) => [q.question, q.count]), [["بكام الشحن؟", 3], ["هل في ضمان؟", 1]])
  assert.equal(out[0].lastSeen, "2026-12-21T09:00:00Z")
})

test("answered conversations and saved FAQs are not listed", () => {
  const out = groupUnanswered([row("Do you ship to Dubai?", false), row("Is it halal?"), row("Return policy")], ["is it HALAL?"])
  assert.deepEqual(out.map((q) => q.question), ["Return policy"])
})

test("empty input gives an empty list, never invented questions", () => {
  assert.deepEqual(groupUnanswered([], []), [])
})
