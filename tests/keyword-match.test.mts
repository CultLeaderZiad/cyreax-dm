import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { keywordMatches } from "../lib/webhook-utils.ts"
import { graphOutcome } from "../lib/channels/http.ts"
import { isMetaAuthError } from "../lib/instagram-token.ts"

describe("keyword matching", () => {
  it("matches Arabic keywords, with or without the question mark", () => {
    assert.ok(keywordMatches("بكام؟", "بكام؟"))
    assert.ok(keywordMatches("بكام؟", "بكام"))
    assert.ok(keywordMatches("السعر", "عايز السعر لو سمحت"))
    assert.ok(!keywordMatches("سعر", "اسعار"))
  })

  it("matches Telegram commands and keeps whole words for English", () => {
    assert.ok(keywordMatches("/start,menu", "/start"))
    assert.ok(keywordMatches("hey, hi", "Hi there"))
    assert.ok(!keywordMatches("hi", "this"))
  })
})

describe("rejected token", () => {
  it("is recognised in the outcome a send returns", () => {
    const outcome = graphOutcome({ error: { code: 190, message: "Error validating access token" } })
    assert.ok(isMetaAuthError(outcome))
  })
})
