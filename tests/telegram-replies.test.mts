/**
 * Telegram from the token to the reply, through the real routes: connect the
 * bot, write an automation, get the answer, change it, run a flow, press its
 * buttons, and the owner's own test. Only Telegram and the database are fakes.
 */
import assert from "node:assert/strict"
import { after, beforeEach, describe, it } from "node:test"

process.env.BYOK_ENCRYPTION_SECRET ||= "test-secret-0123456789abcdef0123456789abcdef"
process.env.NEXT_PUBLIC_APP_URL = "https://app.test"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { NextRequest } = await import("next/server")
const { getSupabaseBypassClient } = await import("../lib/supabase-server.ts")
const { processTelegramUpdate } = await import("../lib/channels/ingress.ts")
const { drainFlowJobs, flowWillAnswer } = await import("../lib/flows/runtime.ts")
const { flowTemplates } = await import("../lib/flows/templates.ts")
const { createTelegramAdapter } = await import("../lib/channels/adapters.ts")
const { normalizeTelegramUpdate } = await import("../lib/channels/normalize.ts")
const { EMPTY_RULE, rulePayload } = await import("../components/automations/rule.ts")
const connect = await import("../app/api/telegram/connect/route.ts")
const check = await import("../app/api/telegram/test/route.ts")
const automations = await import("../app/api/automations/route.ts")
const flows = await import("../app/api/flows/route.ts")
const publish = await import("../app/api/flows/[id]/publish/route.ts")

const USER = "bbbbbbbb-0000-0000-0000-00000000000b"
const BOT = "123456789"
const TOKEN = `${BOT}:AAH-realistic_bot_token_value_xyz_01`
const realFetch = globalThis.fetch
let sent: Array<{ method: string; body: any }> = []
let hook: any
let update = 100

globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input?.url || input)
  if (!url.startsWith("https://api.telegram.org/")) return realFetch(input, init)
  const method = url.split("/").pop()!
  const body = init?.body ? JSON.parse(init.body) : null
  if (method === "setWebhook") hook = { url: body.url, pending_update_count: 0 }
  if (method.startsWith("send") && method !== "sendChatAction") {
    // Telegram's own rule: one button over 64 bytes and the whole message is refused.
    const data = (body.reply_markup?.inline_keyboard || []).flat().map((b: any) => b.callback_data).filter(Boolean)
    if (data.some((d: string) => Buffer.byteLength(d) > 64)) return Response.json({ ok: false, description: "Bad Request: BUTTON_DATA_INVALID" })
    sent.push({ method, body })
  }
  const result = method === "getMe" ? { id: Number(BOT), is_bot: true, first_name: "Shop", username: "shop_bot" } : method === "getWebhookInfo" ? hook : { message_id: ++update }
  return Response.json({ ok: true, result })
}) as typeof fetch
after(() => { globalThis.fetch = realFetch })

const request = (path: string, method: string, body?: unknown) =>
  new NextRequest(`https://app.test${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { "content-type": "application/json" } })

const from = { id: 555, first_name: "Sam" }
const chat = { id: 555, type: "private" }
async function receive(body: any) {
  sent = []
  const db = await getSupabaseBypassClient()
  await processTelegramUpdate(db, BOT, { update_id: ++update, ...body })
  await drainFlowJobs(db)
  return sent.map((item) => item.body.text ?? item.body.caption ?? item.method)
}
const write = (text: string) => receive({ message: { message_id: ++update, text, chat, from } })
/** Presses a button exactly as Telegram reports it: its data, plus the message with its whole keyboard. */
const press = (title: string, on = sent.at(-1)!) => {
  const button = on.body.reply_markup.inline_keyboard.flat().find((b: any) => b.text === title)
  assert.ok(button, `button ${title}`)
  return receive({ callback_query: { id: `q${++update}`, data: button.callback_data, from, message: { message_id: 77, chat, reply_markup: on.body.reply_markup } } })
}

beforeEach(async () => {
  const db = fakeDb()
  Object.assign(db, { emailConfirmed: true, authUserId: USER, embed: true, forcedError: null })
  db.rpc = { claim_flow_jobs: () => ({ data: null, error: { code: "42883", message: "claim_flow_jobs does not exist" } }) }
  db.tables = {
    accounts: [{ id: USER, email: "user@test.local", role: "customer", plan: "monthly", active_workspace_id: "wB", created_at: new Date().toISOString() }],
    workspaces: [{ id: "wB", name: "B", owner_account_id: USER, created_at: "2026-01-01" }],
    workspace_members: [{ workspace_id: "wB", account_id: USER, role: "owner", created_at: "2026-01-01" }],
    users: [{ id: 2, account_id: USER, workspace_id: "wB", username: "user", access_token: "workspace_managed" }],
  }
  sent = []
  const response = await connect.POST(request("/api/telegram/connect", "POST", { botToken: TOKEN }))
  assert.equal(response.status, 200)
})

const rule = (patch: object) => rulePayload({ ...EMPTY_RULE, name: "Price", platform: "telegram", start: "dm", ...patch } as any, "2")
async function save(patch: object) {
  const response = await automations.POST(request("/api/automations", "POST", rule(patch)))
  assert.ok(response.status < 300, await response.clone().text())
  const row = fakeDb().tables.automations.at(-1)!
  row.is_active ??= true
  return row
}

describe("Telegram automations", () => {
  it("answers the word, stays quiet for others, and uses the new text after an edit", async () => {
    const row = await save({ words: ["بكام"], text: "السعر 850" })
    assert.deepEqual(await write("هو بكام؟"), ["السعر 850"])
    assert.deepEqual(await write("شكرا"), [])
    const edited = await automations.PUT(request("/api/automations", "PUT", { id: row.id, ...rule({ words: ["بكام"], text: "السعر 900" }) }))
    assert.equal(edited.status, 200)
    assert.deepEqual(await write("بكام"), ["السعر 900"])
  })

  it("a quick answer works as if it was typed, however long its words are, and more than once", async () => {
    const long = "عايز أعرف تفاصيل الشحن والتوصيل لكل المحافظات"
    await save({ words: ["بكام"], text: "السعر 850", quickReplies: [{ id: "1", title: long }, { id: "2", title: "عايز أطلب" }] })
    await save({ words: ["تفاصيل الشحن"], text: "الشحن 60" })
    await save({ words: ["عايز أطلب"], text: "ابعت العنوان" })
    assert.deepEqual(await write("بكام"), ["السعر 850"])
    const message = sent[0]
    assert.deepEqual(await press(long, message), ["الشحن 60"])
    assert.deepEqual(await press("عايز أطلب", message), ["ابعت العنوان"])
    assert.deepEqual(await press("عايز أطلب", message), ["ابعت العنوان"])
  })

  it("sends a video as a video, and its text once", async () => {
    await save({ words: ["فيديو"], type: "media", mediaType: "video", mediaUrl: "https://example.org/a.mp4", text: "شوف" })
    await write("فيديو")
    assert.deepEqual(sent.map((item) => [item.method, item.body.video || item.body.text]), [["sendVideo", "https://example.org/a.mp4"], ["sendMessage", "شوف"]])
    assert.equal(sent[0].body.caption, undefined)
  })
})

describe("Telegram flows", () => {
  async function live(id: string, language: "ar" | "en" = "ar") {
    const template = flowTemplates(language).find((item) => item.id === id)!
    // The shop fills in the [blanks] first; an unfinished flow cannot be published.
    const graph = JSON.parse(JSON.stringify(template.graph).replace(/\[[^\]"{}]{3,}\]/g, "50"))
    const start = graph.nodes.find((node: any) => node.type === "trigger")
    start.data.trigger = { ...start.data.trigger, channel: "telegram" }
    const created = await flows.POST(request("/api/flows", "POST", { name: "Questions", channel: "telegram", graph }))
    const body = await created.json()
    assert.equal(created.status, 200, JSON.stringify(body))
    const done = await publish.POST(request("/", "POST"), { params: Promise.resolve({ id: body.id }) })
    assert.equal(done.status, 200)
  }

  it("starts, waits for a button, and goes on to that button's answer", async () => {
    await live("questions")
    const first = await write("السلام عليكم")
    assert.equal(first.length, 1)
    const titles = sent[0].body.reply_markup.inline_keyboard.flat().map((b: any) => b.text)
    assert.ok(titles.length >= 2)
    const answer = await press(titles[0])
    assert.ok(answer.length >= 1 && answer[0] !== first[0])
  })

  it("the AI agent leaves the message to the flow, in a new chat and at a waiting step", async () => {
    const db = await getSupabaseBypassClient()
    const event = (kind: "dm" | "postback", text: string) => ({ channel: "telegram", kind, text, contactExternalId: "555" }) as any
    assert.equal(await flowWillAnswer(db, 2, event("dm", "hi")), false)
    await live("questions")
    assert.equal(await flowWillAnswer(db, 2, event("dm", "السلام عليكم")), true)
    assert.equal(await flowWillAnswer(db, 2, { ...event("dm", "hi"), channel: "instagram" }), false)
  })
})

describe("the owner's own test", () => {
  const status = async () => (await check.GET(request("/api/telegram/test", "GET"))).json()
  const act = async (body: object) => {
    const response = await check.POST(request("/api/telegram/test", "POST", body))
    return { code: response.status, ...(await response.json()) }
  }

  it("Start in the bot proves the connection, then a draft can be sent to that chat", async () => {
    assert.deepEqual(await status(), { bot: "shop_bot", problem: null, chatReady: false, testedAt: null })
    assert.equal((await act({ action: "send", content: { message: "x" } })).error, "no_chat")
    const { link } = await act({ action: "link" })
    const code = new URL(link).searchParams.get("start")!
    assert.match(link, /^https:\/\/t\.me\/shop_bot\?start=test_[\w-]+$/)
    assert.ok(code.length <= 64, "Telegram's limit for a start code")

    assert.deepEqual(await write("/start test_wrongcode123"), [], "someone else's code does nothing")
    assert.equal((await status()).chatReady, false)
    assert.equal((await write(`/start ${code}`)).length, 1)
    assert.equal((await status()).chatReady, true)
    assert.equal((fakeDb().tables.messages || []).length, 0, "the test is not a customer")

    assert.equal((await act({ action: "send", content: { message: "تجربة" } })).code, 200)
    assert.equal(sent.at(-1)!.body.text, "تجربة")
    assert.equal(String(sent.at(-1)!.body.chat_id), "555")
  })

  it("says when Telegram is not sending us messages, and repairs it", async () => {
    hook = { url: "https://old.example/api/telegram/webhook/1", pending_update_count: 0 }
    assert.equal((await status()).problem, "wrong_webhook")
    assert.equal((await act({ action: "repair" })).code, 200)
    assert.equal((await status()).problem, null)
    hook = { ...hook, pending_update_count: 3, last_error_message: "Wrong response from the webhook: 500" }
    assert.equal((await status()).problem, "delivery_error")
  })
})

it("an unknown long button without its keyboard is still a press, not lost", () => {
  const [event] = normalizeTelegramUpdate({ callback_query: { id: "1", data: "TITLE::0", from, message: { message_id: 1, chat } } })
  assert.equal(event.kind, "postback")
  assert.equal(createTelegramAdapter().channel, "telegram")
})
