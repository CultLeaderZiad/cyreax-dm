import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { pickFacebookPage, mergeFacebookContent, absoluteFacebookUrl, facebookContentKey } = await import("../lib/facebook-pages.ts")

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

describe("facebook posts and reels", () => {
  it("returns Reels for a Page that has no feed posts", () => {
    const items = mergeFacebookContent([], [{ id: "r1", description: "UGC ads", created_time: "2026-12-01T10:00:00+0000", picture: "https://x/r1.jpg" }], "Cyreax")
    assert.equal(items.length, 1)
    assert.equal(items[0].media_type, "VIDEO")
    assert.equal(items[0].caption, "UGC ads")
    assert.equal(items[0].author_name, "Cyreax")
  })

  it("merges both lists newest first and drops duplicate ids", () => {
    const items = mergeFacebookContent(
      [{ id: "p1", message: "old", created_time: "2026-11-01T00:00:00+0000" }, { id: "r1", message: "same as reel", created_time: "2026-12-01T00:00:00+0000" }],
      [{ id: "r1", description: "reel", created_time: "2026-12-01T00:00:00+0000" }, { id: "r2", description: "newer", created_time: "2026-12-05T00:00:00+0000" }],
      "Cyreax",
    )
    assert.deepEqual(items.map((i) => i.id), ["r2", "r1", "p1"])
    assert.equal(items.find((i) => i.id === "r1")?.media_type, "VIDEO")
  })
})

describe("facebook duplicates and links", () => {
  it("lists a Reel once when it also appears as a feed post (prefixed id)", () => {
    const items = mergeFacebookContent(
      [{ id: "999_555", message: "UGC Ads", created_time: "2026-12-01T10:00:05+0000", full_picture: "p.jpg" }],
      [{ id: "555", description: "UGC Ads", created_time: "2026-12-01T10:00:00+0000", picture: "r.jpg" }],
      "Cyreax",
    )
    assert.equal(items.length, 1)
    assert.equal(items[0].media_type, "VIDEO")
  })

  it("drops a feed post whose attachment points at the Reel, even with a different caption", () => {
    const items = mergeFacebookContent(
      [{ id: "999_777", message: "Watch this", created_time: "2026-12-01T12:00:00+0000", attachments: { data: [{ target: { id: "555" } }] } }],
      [{ id: "555", description: "UGC Ads", created_time: "2026-12-01T10:00:00+0000" }],
      "Cyreax",
    )
    assert.deepEqual(items.map((i) => i.id), ["555"])
  })

  it("keeps two different posts that share a caption but were published far apart", () => {
    const items = mergeFacebookContent(
      [
        { id: "9_1", message: "Sale", created_time: "2026-12-01T10:00:00+0000" },
        { id: "9_2", message: "Sale", created_time: "2026-12-05T10:00:00+0000" },
      ],
      [],
      "Cyreax",
    )
    assert.equal(items.length, 2)
  })

  it("turns relative permalinks into facebook.com links and never leaves a path", () => {
    assert.equal(absoluteFacebookUrl("/reel/555"), "https://www.facebook.com/reel/555")
    assert.equal(absoluteFacebookUrl("https://www.facebook.com/x/posts/1"), "https://www.facebook.com/x/posts/1")
    assert.equal(absoluteFacebookUrl(undefined, "555", "reel"), "https://www.facebook.com/reel/555")
    assert.equal(absoluteFacebookUrl(undefined), null)
    const [item] = mergeFacebookContent([], [{ id: "555", permalink_url: "/cyreax/videos/555/" }], "Cyreax")
    assert.ok(item.permalink?.startsWith("https://www.facebook.com/"))
  })

  it("compares ids on the part after the Page prefix", () => {
    assert.equal(facebookContentKey("999_555"), "555")
    assert.equal(facebookContentKey("555"), "555")
  })
})
