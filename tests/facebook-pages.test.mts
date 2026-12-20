import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { pickFacebookPage } = await import("../lib/facebook-pages.ts")

const profile = { page_id: "u1", access_token: "t", metadata: { name: "Owner", is_user_profile: true } }
const pageA = { page_id: "a", access_token: "ta", metadata: { name: "Shop A" } }
const pageB = { page_id: "b", access_token: "tb", metadata: { name: "Shop B" } }

describe("facebook page picker", () => {
  it("never picks the profile row, even when it is the newest", () => {
    const { row, pages } = pickFacebookPage([profile, pageA, pageB])
    assert.equal(row?.page_id, "a")
    assert.deepEqual(pages.map((p) => p.id), ["a", "b"])
  })

  it("uses the requested page and falls back to the first when it is unknown", () => {
    assert.equal(pickFacebookPage([profile, pageA, pageB], "b").page?.name, "Shop B")
    assert.equal(pickFacebookPage([pageA, pageB], "zzz").page?.id, "a")
    assert.equal(pickFacebookPage([pageA, pageB], "u1").page?.id, "a")
  })

  it("lists a Page once when the facebook and messenger rows both exist", () => {
    assert.equal(pickFacebookPage([pageA, { ...pageA }, pageB]).pages.length, 2)
  })

  it("returns nothing when only the profile or token-less rows exist", () => {
    assert.equal(pickFacebookPage([profile]).row, null)
    assert.equal(pickFacebookPage([{ page_id: "a", access_token: null, metadata: {} }]).page, null)
    assert.equal(pickFacebookPage([]).pages.length, 0)
  })
})
