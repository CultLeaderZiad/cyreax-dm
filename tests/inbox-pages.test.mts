import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { NextRequest } = await import("next/server")

const A = "aaaaaaaa-0000-0000-0000-00000000000a"

function seed(count: number) {
  const db = fakeDb()
  db.emailConfirmed = true
  const conversations = Array.from({ length: count }, (_, index) => ({
    id: `conv-${String(index).padStart(3, "0")}`,
    user_id: "1001",
    recipient_id: `r-${index}`,
    recipient_username: `user-${index}`,
    platform: "instagram",
    last_message_at: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
    last_message_preview: `preview ${index}`,
  }))
  db.tables = {
    accounts: [{ id: A, email: "a@test.local", role: "customer", plan: "pro", active_workspace_id: "wA" }],
    workspaces: [{ id: "wA", name: "A", owner_account_id: A, created_at: "2026-01-01" }],
    workspace_members: [{ workspace_id: "wA", account_id: A, role: "owner", created_at: "2026-01-01" }],
    users: [{ id: 1001, account_id: A, workspace_id: "wA", username: "a", created_at: "2026-01-01" }],
    conversations,
    contacts: [],
  }
  db.authUserId = A
}

const inbox = await import("../app/api/inbox/conversations/route.ts")
const req = (url: string) => new NextRequest(`https://app.test${url}`)

describe("inbox conversation pages", () => {
  beforeEach(() => seed(3))

  it("defaults to a page and returns a cursor when more rows exist", async () => {
    seed(60)
    const res = await inbox.GET(req("/api/inbox/conversations"))
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.conversations.length, 50)
    assert.equal(typeof body.nextCursor, "string")
    const next = await inbox.GET(req(`/api/inbox/conversations?cursor=${encodeURIComponent(body.nextCursor)}`))
    const rest = await next.json()
    assert.equal(rest.conversations.length, 10)
    assert.equal(rest.nextCursor, null)
    const ids = new Set([...body.conversations, ...rest.conversations].map((row: { id: string }) => row.id))
    assert.equal(ids.size, 60)
  })

  it("serves the stored preview and honors limit", async () => {
    const res = await inbox.GET(req("/api/inbox/conversations?limit=1"))
    const body = await res.json()
    assert.equal(body.conversations.length, 1)
    assert.match(body.conversations[0].last_message_preview, /^preview /)
  })
})
