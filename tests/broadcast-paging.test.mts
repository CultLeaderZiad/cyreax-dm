import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { NextRequest } = await import("next/server")

const A = "aaaaaaaa-0000-0000-0000-00000000000a"

function seed(count: number) {
  const db = fakeDb()
  db.emailConfirmed = true
  db.tables = {
    accounts: [{ id: A, email: "a@test.local", role: "admin", plan: "monthly", active_workspace_id: "wA" }],
    workspaces: [{ id: "wA", name: "A", owner_account_id: A, created_at: "2026-01-01" }],
    workspace_members: [{ workspace_id: "wA", account_id: A, role: "owner", created_at: "2026-01-01" }],
    users: [{ id: 1001, account_id: A, workspace_id: "wA", username: "a", created_at: "2026-01-01" }],
    contacts: Array.from({ length: count }, (_, index) => ({
      id: `c-${index}`,
      user_id: 1001,
      channel: "instagram",
      external_id: `ext-${index}`,
      tags: [],
      custom_fields: {},
      opted_in: false,
    })),
    broadcasts: [],
    broadcast_recipients: [],
    flow_jobs: [],
    usage_meters: [],
    billing_accounts: [],
  }
  db.authUserId = A
}

const broadcasts = await import("../app/api/broadcasts/route.ts")

describe("broadcast send pages past the 1000-row cap", () => {
  beforeEach(() => seed(1001))

  it("inserts one recipient per contact, in chunks", async () => {
    const res = await broadcasts.POST(new NextRequest("https://app.test/api/broadcasts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "All", channel: "instagram", segment: { all: true }, send: true, text: "hi" }),
    }))
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.queued + body.skipped.length, 1001)
    const recipients = fakeDb().tables.broadcast_recipients
    assert.equal(recipients.length, 1001)
    const external = new Set(recipients.map((row) => row.contact_external_id))
    assert.equal(external.size, 1001)
    assert.equal(external.has("ext-0"), true)
    assert.equal(external.has("ext-1000"), true)
  })
})
