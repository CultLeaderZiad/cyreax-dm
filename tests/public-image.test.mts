import assert from "node:assert/strict"
import { describe, it } from "node:test"
import sharp from "sharp"

const { encodeImage, ownImagePath } = await import("../lib/storage/public-image.ts")

describe("profile photos and logos", () => {
  it("crops a photo to a 256px square webp without metadata", async () => {
    const source = await sharp({ create: { width: 900, height: 400, channels: 3, background: "#c96" } }).withExif({ IFD0: { Copyright: "secret" } }).jpeg().toBuffer()
    const meta = await sharp(await encodeImage(source, "photo")).metadata()
    assert.deepEqual([meta.format, meta.width, meta.height, meta.exif], ["webp", 256, 256, undefined])
  })

  it("keeps a logo's shape and never enlarges it", async () => {
    const source = await sharp({ create: { width: 200, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
    const meta = await sharp(await encodeImage(source, "logo")).metadata()
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [200, 50, true])
  })

  it("rejects a file that only looks like an image", async () => {
    await assert.rejects(encodeImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), "photo"))
  })

  it("only ever deletes files inside the caller's own folder", () => {
    const base = "https://x.supabase.co/storage/v1/object/public/avatars/"
    assert.equal(ownImagePath(base + "accounts/a1/p.webp", "accounts/a1"), "accounts/a1/p.webp")
    assert.equal(ownImagePath(base + "accounts/a2/p.webp", "accounts/a1"), null)
    assert.equal(ownImagePath(base + "accounts/a1/../a2/p.webp", "accounts/a1"), null)
    assert.equal(ownImagePath("https://cdn.example.com/p.webp", "accounts/a1"), null)
  })
})
