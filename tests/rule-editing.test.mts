import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { EMPTY_RULE, hasBlank, missingStep, readRule, rulePayload, ruleSteps } = await import("../components/automations/rule.ts")

const stored = {
  id: "a1", name: "Price", platform: "instagram", trigger_source: "comment", trigger_type: "keyword", trigger_value: "price, بكام", specific_media_id: "99",
  response_content: {
    check_follow: true, reply_mode: "both", public_replies: ["Sent"], include_replies: true, delay_seconds: 5, typing_indicator: true,
    lead_capture: { require_email: false, require_name: true, require_phone: false },
    card: { title: "Dress", subtitle: "850", image_url: "https://example.org/a.jpg", card_style: "modern", buttons: [{ type: "web_url", title: "Order", url: "https://example.org" }, { type: "postback", title: "Sizes", payload: "sizes" }] },
  },
} as any

describe("automation rules", () => {
  it("saves back exactly what it opened", () => {
    const body = rulePayload(readRule(stored), "u1") as any
    assert.deepEqual(JSON.parse(JSON.stringify(body.content)), stored.response_content)
    for (const key of ["name", "platform", "trigger_source", "trigger_type", "trigger_value", "specific_media_id"]) assert.equal(body[key], stored[key], key)
  })

  it("replies to everyone when there are no words", () => {
    const comment = rulePayload({ ...EMPTY_RULE, text: "Hi" }, "u1")
    assert.deepEqual([comment.trigger_type, comment.trigger_value], ["reply_all", "ALL_COMMENTS"])
    const dm = rulePayload({ ...EMPTY_RULE, start: "dm", platform: "telegram", text: "Hi" }, "u1")
    assert.deepEqual([dm.trigger_type, dm.trigger_value], ["reply_all", "ALL"])
    const story = rulePayload({ ...EMPTY_RULE, start: "story", text: "Hi" }, "u1")
    assert.deepEqual([story.trigger_type, story.trigger_value], ["mention", "ALL_MENTIONS"])
  })

  it("only offers the steps a platform has", () => {
    assert.ok(ruleSteps({ ...EMPTY_RULE }).includes("follow"))
    assert.deepEqual(ruleSteps({ ...EMPTY_RULE, platform: "telegram", start: "dm" }), ["start", "details", "message", "more"])
  })

  it("does not save an empty or unfinished message", () => {
    assert.equal(missingStep(EMPTY_RULE), "message")
    assert.equal(missingStep({ ...EMPTY_RULE, sendMessage: false }), null)
    assert.equal(missingStep({ ...EMPTY_RULE, type: "media", mediaUrl: "http://a.b/c.jpg" }), "message")
    assert.equal(hasBlank({ ...EMPTY_RULE, text: "It costs [write the price]" }), true)
    assert.equal(hasBlank({ ...EMPTY_RULE, text: "It costs 850" }), false)
  })
})
