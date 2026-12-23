import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { keywordMatches } from "../lib/webhook-utils.ts"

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
