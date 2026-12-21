/**
 * The inbox is real: Resolve / Assign / Snooze / Delete change data, a customer
 * message reopens a thread, unread is tracked, and customers keep their picture.
 */
import assert from "node:assert/strict"
import { afterEach, beforeEach, describe, it } from "node:test"

process.env.BYOK_ENCRYPTION_SECRET ||= "test-secret-0123456789abcdef0123456789abcdef"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { getSupabaseBypassClient } = await import("../lib/supabase-server.ts")
const { NextRequest } = await import("next/server")
const { sealAccessToken } = await import("../lib/token-crypto.ts")
const list = await import("../app/api/inbox/conversations/route.ts")
const one = await import("../app/api/inbox/conversations/[id]/route.ts")
const avatarRoute = await import("../app/api/inbox/avatar/route.ts")
const { ensureConversation, refreshConversationAvatar } = await import("../lib/channels/store.ts")
const { createInstagramAdapter, createTelegramAdapter } = await import("../lib/channels/adapters.ts")
const { avatarSrc } = await import("../lib/ui/avatar.ts")

const USER = "bbbbbbbb-0000-0000-0000-00000000000b"
const OTHER = "cccccccc-0000-0000-0000-00000000000c"
const BOT_TOKEN = "123456789:AAH-realistic_bot_token_value_xyz_01"

function seed() {
  const db = fakeDb()
  db.emailConfirmed = true
  db.rpc = {}
  db.authUserId = USER
  const now = new Date().toISOString()
  db.tables = {
    accounts: [
      { id: USER, email: "u@test.local", role: "customer", plan: "monthly", active_workspace_id: "wB", created_at: now },
      { id: OTHER, email: "o@test.local", role: "customer", plan: "monthly", active_workspace_id: "wC", created_at: now },
    ],
    workspaces: [
      { id: "wB", name: "B", owner_account_id: USER, created_at: "2026-01-01" },
      { id: "wC", name: "C", owner_account_id: OTHER, created_at: "2026-01-01" },
    ],
    workspace_members: [
      { workspace_id: "wB", account_id: USER, role: "owner", created_at: "2026-01-01" },
      { workspace_id: "wC", account_id: OTHER, role: "owner", created_at: "2026-01-01" },
    ],
    users: [
      { id: 2, account_id: USER, workspace_id: "wB", username: "u", access_token: "workspace_managed" },
      { id: 3, account_id: OTHER, workspace_id: "wC", username: "o", access_token: "workspace_managed" },
    ],
    conversations: [
      { id: "c1", user_id: 2, recipient_id: "r1", recipient_username: "sara", platform: "instagram", last_message_at: now, status: "open" },
      { id: "c2", user_id: 3, recipient_id: "r9", recipient_username: "someone else", platform: "instagram", last_message_at: now, status: "open" },
      { id: "c3", user_id: 2, recipient_id: "555", recipient_username: "sam", platform: "telegram", channel_account_id: "123456789", recipient_avatar_url: "tg:FILE123", last_message_at: now, status: "open" },
    ],
    messages: [
      { id: "m1", conversation_id: "c1", user_id: 2, content: "hi" },
      { id: "m2", conversation_id: "c2", user_id: 3, content: "other" },
    ],
    platform_connections: [{ id: "p1", user_id: 2, platform: "telegram", page_id: "123456789", access_token: sealAccessToken(BOT_TOKEN) }],
  }
}

const patch = (id: string, body: unknown) =>
  one.PATCH(new NextRequest(`https://app.test/api/inbox/conversations/${id}`, { method: "PATCH", body: JSON.stringify(body), headers: { "content-type": "application/json" } }), { params: Promise.resolve({ id }) })
const del = (id: string) => one.DELETE(new NextRequest(`https://app.test/api/inbox/conversations/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) })
const row = (id: string): any => fakeDb().tables.conversations.find((c: any) => c.id === id)

beforeEach(seed)

describe("conversation actions", () => {
  it("Resolve marks it resolved, Reopen clears it", async () => {
    assert.equal((await patch("c1", { status: "resolved" })).status, 200)
    assert.equal(row("c1").status, "resolved")
    assert.ok(row("c1").resolved_at)
    assert.equal((await patch("c1", { status: "open" })).status, 200)
    assert.equal(row("c1").status, "open")
    assert.equal(row("c1").resolved_at, null)
  })

  it("Snooze hides it until a time, and an expired snooze reads as open again", async () => {
    assert.equal((await patch("c1", { snoozeHours: 2 })).status, 200)
    assert.equal(row("c1").status, "snoozed")
    const listed = await (await list.GET(new NextRequest("https://app.test/api/inbox/conversations"))).json()
    assert.equal(listed.find((c: any) => c.id === "c1").status, "snoozed")

    row("c1").snoozed_until = new Date(Date.now() - 1000).toISOString()
    const later = await (await list.GET(new NextRequest("https://app.test/api/inbox/conversations"))).json()
    assert.equal(later.find((c: any) => c.id === "c1").status, "open")
    assert.equal((await patch("c1", { snoozeHours: 0 })).status, 400)
    assert.equal((await patch("c1", { snoozeHours: 99999 })).status, 400)
  })

  it("Assign to me, and release it", async () => {
    await patch("c1", { assignedTo: "me" })
    assert.equal(row("c1").assigned_to, USER)
    await patch("c1", { assignedTo: null })
    assert.equal(row("c1").assigned_to, null)
    assert.equal((await patch("c1", { assignedTo: OTHER })).status, 400, "not a member of this workspace")
  })

  it("rejects an unknown status and an empty change", async () => {
    assert.equal((await patch("c1", { status: "archived" })).status, 400)
    assert.equal((await patch("c1", {})).status, 400)
  })

  it("another customer's conversation is a 404 for both change and delete", async () => {
    assert.equal((await patch("c2", { status: "resolved" })).status, 404)
    assert.equal((await del("c2")).status, 404)
    assert.equal(row("c2").status, "open")
    assert.equal(fakeDb().tables.messages.some((m: any) => m.id === "m2"), true)
  })

  it("Delete removes the conversation and its messages, not anyone else's", async () => {
    assert.equal((await del("c1")).status, 200)
    assert.equal(row("c1"), undefined)
    assert.equal(fakeDb().tables.messages.some((m: any) => m.conversation_id === "c1"), false)
    assert.equal(fakeDb().tables.messages.some((m: any) => m.id === "m2"), true)
  })
})

describe("unread and reopening", () => {
  it("a customer message makes it unread and reopens a resolved thread; opening it marks it read", async () => {
    const db = await getSupabaseBypassClient()
    await patch("c1", { status: "resolved" })
    await ensureConversation(db, { userId: 2, recipientId: "r1", username: "sara", platform: "instagram", reopen: true })
    assert.equal(row("c1").status, "open")
    assert.ok(row("c1").last_inbound_at)
    let listed = await (await list.GET(new NextRequest("https://app.test/api/inbox/conversations"))).json()
    assert.equal(listed.find((c: any) => c.id === "c1").unread, true)

    await patch("c1", { markRead: true })
    listed = await (await list.GET(new NextRequest("https://app.test/api/inbox/conversations"))).json()
    assert.equal(listed.find((c: any) => c.id === "c1").unread, false)
  })

  it("our own outgoing message does NOT reopen a resolved thread", async () => {
    const db = await getSupabaseBypassClient()
    await patch("c1", { status: "resolved" })
    await ensureConversation(db, { userId: 2, recipientId: "r1", username: "sara", platform: "instagram" })
    assert.equal(row("c1").status, "resolved")
  })
})

describe("customer pictures", () => {
  it("is stored once, then re-checked only after 12 hours", async () => {
    const db = await getSupabaseBypassClient()
    let calls = 0
    const fetchProfile = async () => { calls += 1; return { picture: "https://cdn.test/sara.jpg" } }
    await refreshConversationAvatar(db, "c1", fetchProfile)
    assert.equal(row("c1").recipient_avatar_url, "https://cdn.test/sara.jpg")
    await refreshConversationAvatar(db, "c1", fetchProfile)
    assert.equal(calls, 1, "still fresh")
    await refreshConversationAvatar(db, "c1", fetchProfile, Date.now() + 13 * 3_600_000)
    assert.equal(calls, 2, "stale, so checked again")
  })

  it("a failing lookup never throws", async () => {
    const db = await getSupabaseBypassClient()
    await refreshConversationAvatar(db, "c1", async () => { throw new Error("Graph down") })
  })

  it("Instagram returns the profile picture, and only an https one", async () => {
    const ok = createInstagramAdapter((async () => new Response(JSON.stringify({ username: "sara", name: "Sara", profile_pic: "https://cdn.test/p.jpg" }))) as any)
    assert.deepEqual(await ok.profile!({ accessToken: "t" } as any, "r1"), { username: "sara", name: "Sara", picture: "https://cdn.test/p.jpg" })
    const bad = createInstagramAdapter((async () => new Response(JSON.stringify({ username: "sara", profile_pic: "javascript:alert(1)" }))) as any)
    assert.equal((await bad.profile!({ accessToken: "t" } as any, "r1"))?.picture, undefined)
  })

  it("Telegram stores a file id, never a URL that carries the bot token", async () => {
    const urls: string[] = []
    const tg = createTelegramAdapter((async (url: any) => {
      urls.push(String(url))
      return new Response(JSON.stringify({ ok: true, result: { photos: [[{ file_id: "SMALL" }, { file_id: "MEDIUM" }, { file_id: "BIG" }]] } }))
    }) as any)
    const profile = await tg.profile!({ accessToken: BOT_TOKEN } as any, "555")
    assert.equal(profile?.picture, "tg:MEDIUM")
    assert.ok(!String(profile?.picture).includes("AAH-"))
  })

  it("avatarSrc turns a Telegram id into our own proxy and ignores unsafe values", () => {
    assert.equal(avatarSrc("tg:FILE", "c3"), "/api/inbox/avatar?c=c3")
    assert.equal(avatarSrc("https://cdn.test/a.jpg", "c1"), "https://cdn.test/a.jpg")
    assert.equal(avatarSrc("javascript:alert(1)", "c1"), null)
    assert.equal(avatarSrc(null, "c1"), null)
  })
})

describe("telegram picture proxy", () => {
  const realFetch = globalThis.fetch
  afterEach(() => { globalThis.fetch = realFetch })

  it("streams the picture through our server without exposing the token", async () => {
    const seen: string[] = []
    globalThis.fetch = (async (url: any) => {
      const u = String(url)
      if (!u.startsWith("https://api.telegram.org/")) return realFetch(url)
      seen.push(u)
      if (u.endsWith("/getFile")) return new Response(JSON.stringify({ ok: true, result: { file_path: "photos/file_1.jpg" } }))
      return new Response("IMAGEBYTES", { headers: { "content-type": "image/jpeg" } })
    }) as typeof fetch
    const res = await avatarRoute.GET(new NextRequest("https://app.test/api/inbox/avatar?c=c3"))
    assert.equal(res.status, 200)
    assert.equal(res.headers.get("content-type"), "image/jpeg")
    assert.equal(await res.text(), "IMAGEBYTES")
    assert.ok(seen.some((u) => u.includes("/file/bot")))
    for (const [, v] of res.headers) assert.ok(!v.includes("AAH-"), "no header leaks the token")
  })

  it("is 404 for another customer's conversation and for a non-Telegram one", async () => {
    assert.equal((await avatarRoute.GET(new NextRequest("https://app.test/api/inbox/avatar?c=c2"))).status, 404)
    assert.equal((await avatarRoute.GET(new NextRequest("https://app.test/api/inbox/avatar?c=c1"))).status, 404)
    assert.equal((await avatarRoute.GET(new NextRequest("https://app.test/api/inbox/avatar"))).status, 400)
  })
})
