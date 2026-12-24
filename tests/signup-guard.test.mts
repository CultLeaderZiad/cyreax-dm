import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"
import { readFileSync } from "node:fs"
import { NextRequest } from "next/server"
import { fakeDb } from "./fakes/supabase-server.ts"

const { accountsForMailbox, isDisposableEmail, mailboxKey, reviewNewAccount } = await import("../lib/signup-guard.ts")
const { getSupabaseBypassClient } = await import("./fakes/supabase-server.ts")
const checkRoute = await import("../app/api/auth/signup-check/route.ts")
const flowRoute = await import("../app/api/flows/[id]/route.ts")
const publishRoute = await import("../app/api/flows/[id]/publish/route.ts")
const keysRoute = await import("../app/api/integrations/keys/route.ts")
const { flowTemplates } = await import("../lib/flows/templates.ts")

const now = Date.now()
const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString()
const fresh = (over: Record<string, unknown> = {}) => ({ id: "new", email: "new@shop.com", role: "customer", plan: "trial", trial_ends_at: ago(-160), signup_ip: null, created_at: ago(1), ...over }) as any
const db = () => getSupabaseBypassClient()
const seed = (accounts: any[]) => { const d = fakeDb(); d.rpc = {}; d.tables = { accounts }; return d }
const over = (row: any) => Date.parse(row.trial_ends_at) < now - 30 * 86_400_000

describe("one free trial per person", () => {
  it("reads aliases of one inbox as the same mailbox", () => {
    for (const email of ["Zi.ad@gmail.com", "ziad+2@googlemail.com", " ziad@gmail.com "]) assert.equal(mailboxKey(email), "ziad@gmail.com")
    assert.notEqual(mailboxKey("a.b@shop.com"), mailboxKey("ab@shop.com"))
    assert.equal(isDisposableEmail("x@eu.mailinator.com"), true)
    assert.equal(isDisposableEmail("x@gmail.com"), false)
  })

  it("an ordinary new account keeps its trial and is reviewed once", async () => {
    const d = seed([fresh(), { id: "old", email: "other@shop.com", created_at: ago(900) }])
    await reviewNewAccount(await db(), d.tables.accounts[0] as any, "1.1.1.1")
    assert.equal(over(d.tables.accounts[0]), false)
    assert.equal(d.tables.accounts[0].signup_ip, "1.1.1.1")
    assert.deepEqual(await reviewNewAccount(await db(), d.tables.accounts[0] as any, "2.2.2.2"), {})
  })

  it("a second account for the same mailbox, or a throwaway one, gets no second trial", async () => {
    const twin = seed([fresh({ email: "zi.ad+9@gmail.com" }), { id: "old", email: "ziad@gmail.com", created_at: ago(900) }])
    await reviewNewAccount(await db(), twin.tables.accounts[0] as any, "1.1.1.1")
    assert.ok(over(twin.tables.accounts[0]) && twin.tables.accounts[0].is_flagged)
    const thrown = seed([fresh({ email: "x@yopmail.com" })])
    await reviewNewAccount(await db(), thrown.tables.accounts[0] as any, "1.1.1.1")
    assert.ok(over(thrown.tables.accounts[0]))
  })

  it("never touches old accounts, admins, or someone whose address an attacker used without confirming", async () => {
    for (const row of [fresh({ created_at: ago(24 * 30), email: "x@yopmail.com" }), fresh({ role: "admin", email: "x@yopmail.com" })]) {
      seed([row])
      assert.deepEqual(await reviewNewAccount(await db(), row, "1.1.1.1"), {})
    }
    const d = seed([fresh({ email: "zi.ad@gmail.com" }), { id: "old", email: "ziad@gmail.com", created_at: ago(900), unconfirmed: true }])
    await reviewNewAccount(await db(), d.tables.accounts[0] as any, "1.1.1.1")
    assert.equal(over(d.tables.accounts[0]), false)
  })

  it("many accounts from one network are flagged for the admin, not blocked", async () => {
    const d = seed([fresh(), ...[1, 2, 3, 4].map((n) => ({ id: `n${n}`, email: `n${n}@shop.com`, signup_ip: "1.1.1.1", created_at: ago(2) }))])
    await reviewNewAccount(await db(), d.tables.accounts[0] as any, "1.1.1.1")
    assert.equal(d.tables.accounts[0].is_flagged, true)
    assert.equal(over(d.tables.accounts[0]), false)
  })
})

describe("POST /api/auth/signup-check", () => {
  const ask = async (email: string) => (await checkRoute.POST(new NextRequest("https://app.test/api/auth/signup-check", { method: "POST", body: JSON.stringify({ email }) }))).json()
  beforeEach(() => { seed([{ id: "a", email: "owner@shop.com" }, { id: "b", email: "pending@shop.com", unconfirmed: true }]) })
  it("sends existing customers to sign in and lets everyone else through", async () => {
    assert.equal((await ask("Owner@shop.com")).code, "exists")
    assert.equal((await ask("pending@shop.com")).ok, true)
    assert.equal((await ask("new@shop.com")).ok, true)
    assert.equal((await ask("x@mailinator.com")).code, "disposable")
    assert.equal((await ask("nope")).code, "invalid")
  })
  it("stops one visitor from looking up addresses in bulk", async () => {
    fakeDb().rpc = { take_inbound_rate_slot: () => ({ data: false, error: null }) }
    assert.equal((await ask("owner@shop.com")).code, "too_many")
  })
})

describe("flows from the list", () => {
  const ready = structuredClone(flowTemplates("en")[0].graph)
  const start = (role = "owner", graph: any = ready) => {
    const d = seed([{ id: "u", email: "u@shop.com", role: "customer", plan: "trial", signup_ip: "x", active_workspace_id: "w" }])
    d.authUserId = "u"
    Object.assign(d.tables, {
      workspaces: [{ id: "w", name: "W", owner_account_id: role === "owner" ? "u" : "boss", created_at: "2026-01-01" }],
      workspace_members: [{ workspace_id: "w", account_id: "u", role, created_at: "2026-01-01" }],
      users: [{ id: 2, account_id: "u", workspace_id: "w", username: "u" }],
      flows: [{ id: "f", user_id: 2, status: "draft", draft_version_id: "v", updated_at: "before" }, { id: "theirs", user_id: 9, status: "live", draft_version_id: "v9" }],
      flow_versions: [{ id: "v", flow_id: "f", graph }],
    })
    return d
  }
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
  const req = (method: string, body?: unknown) => new NextRequest("https://app.test/api/flows/f", { method, body: body ? JSON.stringify(body) : undefined })

  it("an unfinished flow cannot be turned on", async () => {
    const d = start("owner", { nodes: ready.nodes.slice(0, 1), edges: [] })
    assert.equal((await publishRoute.POST(req("POST"), ctx("f"))).status, 409)
    assert.equal(d.tables.flows[0].status, "draft")
  })
  it("turns on, off, and keeps its place in the list", async () => {
    const graph = structuredClone(ready)
    for (const node of graph.nodes) for (const key of ["text", "message"]) if (typeof node.data[key] === "string") node.data[key] = "Hello"
    const d = start("owner", graph)
    assert.equal((await publishRoute.POST(req("POST"), ctx("f"))).status, 200)
    assert.equal(d.tables.flows[0].status, "live")
    assert.equal((await flowRoute.PATCH(req("PATCH", { status: "paused" }), ctx("f"))).status, 200)
    assert.equal(d.tables.flows[0].status, "paused")
    assert.equal(d.tables.flows[0].updated_at, "before")
  })
  it("deletes only your own flow, and a viewer deletes nothing", async () => {
    const d = start()
    assert.equal((await flowRoute.DELETE(req("DELETE"), ctx("theirs"))).status, 404)
    assert.equal((await flowRoute.DELETE(req("DELETE"), ctx("f"))).status, 200)
    assert.deepEqual(d.tables.flows.map((row) => row.id), ["theirs"])
    start("client-viewer")
    assert.equal((await flowRoute.DELETE(req("DELETE"), ctx("f"))).status, 403)
  })
  it("API keys need an admin of the workspace", async () => {
    start("member")
    assert.equal((await keysRoute.POST(new NextRequest("https://app.test/api/integrations/keys", { method: "POST", body: "{}" }))).status, 403)
  })
})

describe("signing out", () => {
  it("nothing opens the sign-out address as a page: it only accepts POST", () => {
    for (const file of ["components/nav/AccountMenu.tsx", "components/nav/MobileTabBar.tsx", "components/nav/SlideMenu.tsx"]) assert.ok(!readFileSync(file, "utf8").includes('href = "/api/auth/logout"'), file)
    assert.ok(!/export async function GET/.test(readFileSync("app/api/auth/logout/route.ts", "utf8")))
  })
})
void accountsForMailbox
