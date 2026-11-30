import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { default: robots } = await import("../app/robots.ts")

describe("robots.txt", () => {
  it("allows marketing pages and disallows the dashboard and the API", () => {
    const rule = robots().rules
    const entry = Array.isArray(rule) ? rule[0] : rule
    assert.equal(entry.userAgent, "*")
    assert.deepEqual(entry.allow, "/")
    assert.deepEqual(entry.disallow, ["/dashboard", "/api"])
  })
})
