/**
 * Profile ids past 2^53 must stay strings. 17841400000000000 and
 * 17841400000000001 are different tenants but the same JavaScript number.
 */
import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { NextRequest } = await import("next/server")

const A = "aaaaaaaa-0000-0000-0000-00000000000a"
const B = "bbbbbbbb-0000-0000-0000-00000000000b"
const ID_A = "17841400000000000"
const ID_B = "17841400000000001"

function seed() {
  const db = fakeDb()
  db.emailConfirmed = true
  db.tables = {
    accounts: [
      { id: A, email: "a@test.local", role: "customer", plan: "pro", active_workspace_id: "wA" },
      { id: B, email: "b@test.local", role: "customer", plan: "pro", active_workspace_id: "wB" },
    ],
    workspaces: [
      { id: "wA", name: "A", owner_account_id: A, created_at: "2026-01-01" },
      { id: "wB", name: "B", owner_account_id: B, created_at: "2026-01-01" },
    ],
    workspace_members: [
      { workspace_id: "wA", account_id: A, role: "owner", created_at: "2026-01-01" },
      { workspace_id: "wB", account_id: B, role: "owner", created_at: "2026-01-01" },
    ],
    users: [
      { id: ID_A, account_id: A, workspace_id: "wA", username: "a", access_token: null, created_at: "2026-01-01" },
      { id: ID_B, account_id: B, workspace_id: "wB", username: "b", access_token: null, created_at: "2026-01-01" },
    ],
    contacts: [
      { id: "cA", user_id: ID_A, channel: "instagram", external_id: "ig-a", display_name: "Alice private", tags: [] },
      { id: "cB", user_id: ID_B, channel: "instagram", external_id: "ig-b", display_name: "Bob private", tags: [] },
    ],
    conversations: [
      { id: "convA", user_id: ID_A, recipient_id: "ig-a", recipient_username: "alice", platform: "instagram", last_message_at: "2026-02-02T00:00:00.000Z", last_message_preview: "secret from A" },
      { id: "convB", user_id: ID_B, recipient_id: "ig-b", recipient_username: "bob", platform: "instagram", last_message_at: "2026-02-02T00:00:00.000Z", last_message_preview: "secret from B" },
    ],
  }
  return db
}

const contacts = await import("../app/api/contacts/route.ts")
const inbox = await import("../app/api/inbox/conversations/route.ts")
const req = (url: string) => new NextRequest(`https://app.test${url}`)

describe("bigint profile ids do not cross tenants", () => {
  beforeEach(() => seed())

  it("the two ids collapse to one JavaScript number", () => {
    assert.equal(Number(ID_A), Number(ID_B))
    assert.notEqual(ID_A, ID_B)
  })

  it("account B cannot see account A's contacts or inbox", async () => {
    fakeDb().authUserId = B
    const contactRes = await contacts.GET(req("/api/contacts"))
    assert.equal(contactRes.status, 200)
    const contactBody = await contactRes.json()
    assert.deepEqual(contactBody.contacts.map((row: { id: string }) => row.id), ["cB"])
    assert.equal(JSON.stringify(contactBody).includes("Alice"), false)

    const inboxRes = await inbox.GET(req("/api/inbox/conversations"))
    assert.equal(inboxRes.status, 200)
    const inboxBody = await inboxRes.json()
    assert.deepEqual(inboxBody.conversations.map((row: { id: string }) => row.id), ["convB"])
    assert.equal(JSON.stringify(inboxBody).includes("secret from A"), false)
    assert.equal(inboxBody.conversations[0].last_message_preview, "secret from B")
  })

  it("account A cannot see account B's rows", async () => {
    fakeDb().authUserId = A
    const contactRes = await contacts.GET(req("/api/contacts"))
    const contactBody = await contactRes.json()
    assert.deepEqual(contactBody.contacts.map((row: { id: string }) => row.id), ["cA"])
    const inboxRes = await inbox.GET(req("/api/inbox/conversations"))
    const inboxBody = await inboxRes.json()
    assert.deepEqual(inboxBody.conversations.map((row: { id: string }) => row.id), ["convA"])
    assert.equal(JSON.stringify(inboxBody).includes("secret from B"), false)
  })
})
