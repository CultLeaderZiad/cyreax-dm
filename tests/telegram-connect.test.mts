/**
 * Telegram: a customer pastes a BotFather token and the bot must work at once.
 * Telegram's API is replaced by a fake; the database is the in-memory fake.
 */
import assert from "node:assert/strict"
import { afterEach, beforeEach, describe, it } from "node:test"

process.env.BYOK_ENCRYPTION_SECRET ||= "test-secret-0123456789abcdef0123456789abcdef"
process.env.NEXT_PUBLIC_APP_URL = "https://app.test"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { NextRequest } = await import("next/server")
const { openAccessToken } = await import("../lib/token-crypto.ts")
const { telegramWebhookSecret } = await import("../lib/telegram-webhook.ts")
const connect = await import("../app/api/telegram/connect/route.ts")
const webhook = await import("../app/api/telegram/webhook/[token]/route.ts")
const onboarding = await import("../app/api/onboarding/route.ts")
const adminOne = await import("../app/api/admin/onboarding/[accountId]/route.ts")

const USER = "bbbbbbbb-0000-0000-0000-00000000000b"
const ADMIN = "aaaaaaaa-0000-0000-0000-00000000000a"
const BOT_ID = "123456789"
const TOKEN = `${BOT_ID}:AAH-realistic_bot_token_value_xyz_01`

type Call = { url: string; body: any }
let calls: Call[] = []
let telegram: { getMe: any; setWebhook: any }
const realFetch = globalThis.fetch

function installFakeTelegram() {
  calls = []
  telegram = {
    getMe: { ok: true, result: { id: Number(BOT_ID), is_bot: true, first_name: "Shop Bot", username: "shop_helper_bot" } },
    setWebhook: { ok: true, result: true },
  }
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url || input)
    if (!url.startsWith("https://api.telegram.org/")) return realFetch(input, init)
    calls.push({ url, body: init?.body ? JSON.parse(init.body) : null })
    const payload = url.endsWith("/getMe") ? telegram.getMe : url.endsWith("/setWebhook") ? telegram.setWebhook : { ok: true, result: {} }
    return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } })
  }) as typeof fetch
}

function seed() {
  const db = fakeDb()
  db.emailConfirmed = true
  db.rpc = {}
  db.authUserId = USER
  const now = new Date().toISOString()
  db.tables = {
    accounts: [
      { id: ADMIN, email: "admin@test.local", role: "admin", plan: "monthly", active_workspace_id: "wA", created_at: now },
      { id: USER, email: "user@test.local", role: "customer", plan: "monthly", active_workspace_id: "wB", created_at: now },
    ],
    workspaces: [
      { id: "wA", name: "A", owner_account_id: ADMIN, created_at: "2026-01-01" },
      { id: "wB", name: "B", owner_account_id: USER, created_at: "2026-01-01" },
    ],
    workspace_members: [
      { workspace_id: "wA", account_id: ADMIN, role: "owner", created_at: "2026-01-01" },
      { workspace_id: "wB", account_id: USER, role: "owner", created_at: "2026-01-01" },
    ],
    users: [
      { id: 1, account_id: ADMIN, workspace_id: "wA", username: "admin", access_token: "workspace_managed" },
      { id: 2, account_id: USER, workspace_id: "wB", username: "user", access_token: "workspace_managed" },
    ],
    account_onboarding: [],
    platform_connections: [],
    inbound_events: [],
  }
}

const post = (botToken: unknown) =>
  connect.POST(new NextRequest("https://app.test/api/telegram/connect", { method: "POST", body: JSON.stringify({ botToken }), headers: { "content-type": "application/json" } }))
const rows = () => fakeDb().tables.platform_connections.filter((r: any) => r.platform === "telegram")

beforeEach(() => { seed(); installFakeTelegram() })
afterEach(() => { globalThis.fetch = realFetch })

describe("connecting a Telegram bot", () => {
  it("a valid token connects at once: checked, webhook registered with the secret, token stored sealed", async () => {
    const res = await post(TOKEN)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.success, true)
    assert.equal(body.bot.username, "shop_helper_bot")

    const hook = calls.find((c) => c.url.endsWith("/setWebhook"))
    assert.ok(hook, "the webhook was registered")
    assert.equal(hook!.body.url, `https://app.test/api/telegram/webhook/${BOT_ID}`)
    assert.equal(hook!.body.secret_token, telegramWebhookSecret(TOKEN))
    assert.ok(!hook!.body.url.includes("AAH-"), "the token never appears in the URL")

    assert.equal(rows().length, 1)
    const row = rows()[0]
    assert.equal(row.page_id, BOT_ID)
    assert.equal(row.account_id, USER)
    assert.notEqual(row.access_token, TOKEN, "stored encrypted")
    assert.equal(openAccessToken(row.access_token), TOKEN)
    assert.equal(row.metadata.webhook_subscribed, true)
    assert.equal(row.metadata.webhook_secret_v2, true)
  })

  it("the webhook accepts only Telegram's secret, and the stored bot can be found to process a message", async () => {
    await post(TOKEN)
    const forged = await webhook.POST(
      new NextRequest(`https://app.test/api/telegram/webhook/${BOT_ID}`, {
        method: "POST",
        body: JSON.stringify({ update_id: 7, message: { text: "hi" } }),
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "wrong" },
      }),
      { params: Promise.resolve({ token: BOT_ID }) },
    )
    assert.equal(forged.status, 401)

    const update = { update_id: 7, message: { message_id: 1, text: "hello bot", date: 1_780_000_000, chat: { id: 555, type: "private" }, from: { id: 555, first_name: "Sam" } } }
    const { processTelegramUpdate } = await import("../lib/channels/ingress.ts")
    const { getSupabaseBypassClient } = await import("../lib/supabase-server.ts")
    await processTelegramUpdate(await getSupabaseBypassClient(), BOT_ID, update)
    const stored = JSON.stringify(fakeDb().tables)
    assert.match(stored, /hello bot/, "the customer's message reached the inbox tables")
  })

  it("a token in the wrong shape is refused before Telegram is called", async () => {
    const res = await post("not-a-token")
    assert.equal(res.status, 400)
    assert.match((await res.json()).error, /BotFather/)
    assert.equal(calls.length, 0)
    assert.equal(rows().length, 0)
  })

  it("a token Telegram rejects gives a plain instruction and saves nothing", async () => {
    telegram.getMe = { ok: false, error_code: 401, description: "Unauthorized" }
    const res = await post(TOKEN)
    assert.equal(res.status, 400)
    assert.match((await res.json()).error, /rejected this token.*API Token/)
    assert.equal(rows().length, 0)
  })

  it("if Telegram refuses the webhook the connect fails and nothing is saved", async () => {
    telegram.setWebhook = { ok: false, description: "Bad Request: bad webhook: HTTPS url must be provided" }
    const res = await post(TOKEN)
    assert.equal(res.status, 502)
    assert.equal(rows().length, 0)
  })

  it("pasting the same token again updates the bot instead of adding a second one", async () => {
    await post(TOKEN)
    await post(TOKEN)
    assert.equal(rows().length, 1)
  })
})

const put = (body: unknown) => onboarding.PUT(new NextRequest("https://app.test/api/onboarding", { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } }))
const form = { fullName: "Sara Ali", company: "Sara Shop", instagramUsername: "sara.shop", facebookId: "", telegramBotToken: TOKEN }

describe("Telegram token in the onboarding form", () => {
  beforeEach(() => fakeDb().tables.account_onboarding.push({ account_id: USER, status: "access_granted" }))

  it("connects the bot the moment the form is sent, without waiting for the admin", async () => {
    const res = await put(form)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.deepEqual(body.telegram, { connected: true, username: "shop_helper_bot" })
    assert.equal(rows().length, 1)
    assert.equal(fakeDb().tables.account_onboarding[0].status, "submitted")
  })

  it("a bad bot never loses the rest of the form; the customer is told why", async () => {
    telegram.getMe = { ok: false, description: "Unauthorized" }
    const res = await put(form)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.telegram.connected, false)
    assert.match(body.telegram.error, /rejected this token/)
    assert.equal(fakeDb().tables.account_onboarding[0].instagram_username, "sara.shop")
    assert.equal(rows().length, 0)
  })

  it("re-sending the masked token does not call Telegram again", async () => {
    await put(form)
    const before = calls.length
    const again = await put({ ...form, telegramBotToken: "123456789:••••••••" })
    assert.equal(again.status, 200)
    assert.equal((await again.json()).telegram, undefined)
    assert.equal(calls.length, before)
  })

  it("a form without a Telegram token never calls Telegram", async () => {
    const res = await put({ ...form, telegramBotToken: "" })
    assert.equal(res.status, 200)
    assert.equal(calls.length, 0)
  })
})

describe("admin moves a customer along", () => {
  it("a move into 'access approved' succeeds even though the customer email goes out best-effort", async () => {
    fakeDb().authUserId = ADMIN
    fakeDb().tables.account_onboarding.push({ account_id: USER, status: "awaiting_access" })
    const res = await adminOne.PATCH(
      new NextRequest("https://app.test/x", { method: "PATCH", body: JSON.stringify({ status: "access_granted" }), headers: { "content-type": "application/json" } }),
      { params: Promise.resolve({ accountId: USER }) },
    )
    assert.equal(res.status, 200)
    assert.equal(fakeDb().tables.account_onboarding[0].status, "access_granted")
  })
})
