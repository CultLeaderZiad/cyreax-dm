/** The reply-rewrite endpoint refuses bad input before any AI call is made. */
import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { NextRequest } = await import("next/server")
const route = await import("../app/api/inbox/rewrite/route.ts")

const USER = "bbbbbbbb-0000-0000-0000-00000000000b"
const post = (body: unknown) => route.POST(new NextRequest("https://app.test/api/inbox/rewrite", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }))

beforeEach(() => {
  const db = fakeDb()
  db.emailConfirmed = true
  db.rpc = {}
  db.authUserId = USER
  db.tables = {
    accounts: [{ id: USER, email: "u@test.local", role: "customer", plan: "monthly", active_workspace_id: "wB", created_at: new Date().toISOString() }],
    workspaces: [{ id: "wB", name: "B", owner_account_id: USER, created_at: "2026-01-01" }],
    workspace_members: [{ workspace_id: "wB", account_id: USER, role: "owner", created_at: "2026-01-01" }],
    users: [{ id: 2, account_id: USER, workspace_id: "wB", username: "u", access_token: "workspace_managed" }],
  }
})

describe("inbox rewrite endpoint", () => {
  it("an empty draft is refused", async () => {
    assert.equal((await post({ text: "   " })).status, 400)
    assert.equal((await post({})).status, 400)
  })
  it("an over-long draft is refused", async () => {
    assert.equal((await post({ text: "a".repeat(1600) })).status, 400)
  })
  it("a signed-out caller is refused", async () => {
    fakeDb().authUserId = null as any
    const res = await post({ text: "hello" })
    assert.ok(res.status === 401 || res.status === 403, `got ${res.status}`)
  })
})
