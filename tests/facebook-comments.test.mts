/**
 * A comment on a Facebook post, through the real webhook code: the reply under
 * the post and the message in Messenger. Only Facebook and the database are fakes.
 */
import assert from "node:assert/strict"
import { after, beforeEach, describe, it } from "node:test"

process.env.BYOK_ENCRYPTION_SECRET ||= "test-secret-0123456789abcdef0123456789abcdef"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { getSupabaseBypassClient } = await import("../lib/supabase-server.ts")
const { handleFacebookWebhook } = await import("../lib/channels/ingress.ts")
const { drainFlowJobs } = await import("../lib/flows/runtime.ts")
const { EMPTY_RULE, rulePayload, startsOn } = await import("../components/automations/rule.ts")

const USER = "cccccccc-0000-0000-0000-00000000000c"
const PAGE = "900100"
const POST = `${PAGE}_555`
const CUSTOMER = "7001"
const realFetch = globalThis.fetch
let sent: Array<{ path: string; body: any }> = []
let next = 1

globalThis.fetch = (async (input: any, init?: any) => {
  const url = new URL(String(input?.url || input))
  if (!url.hostname.endsWith("facebook.com")) return realFetch(input, init)
  const path = url.pathname.replace(/^\/v[\d.]+/, "")
  if ((init?.method || "GET") === "GET") return Response.json({ name: "Sam" })
  const body = JSON.parse(init.body)
  if (!body.sender_action) sent.push({ path, body })
  return Response.json({ id: `out${++next}`, message_id: `m${next}` })
}) as typeof fetch
after(() => { globalThis.fetch = realFetch })

beforeEach(() => {
  const db = fakeDb()
  Object.assign(db, { emailConfirmed: true, authUserId: USER, embed: true, forcedError: null })
  db.rpc = { claim_flow_jobs: () => ({ data: null, error: { code: "42883", message: "claim_flow_jobs does not exist" } }) }
  db.tables = {
    accounts: [{ id: USER, email: "user@test.local", role: "customer", plan: "monthly", created_at: new Date().toISOString() }],
    users: [{ id: 3, account_id: USER, workspace_id: "wC", username: "shop", bot_locale: "ar" }],
    platform_connections: [{ user_id: 3, platform: "messenger", page_id: PAGE, access_token: "page-token" }],
  }
})

async function receive(entry: object) {
  sent = []
  const db = await getSupabaseBypassClient()
  await handleFacebookWebhook({ object: "page", entry: [{ id: PAGE, time: Math.floor(Date.now() / 1000), ...entry }] }, db)
  await drainFlowJobs(db)
  return sent
}
/** What Facebook sends for a comment: for an ordinary one the parent is the post itself. */
const comment = (message: string, patch: object = {}) =>
  receive({ changes: [{ field: "feed", value: { item: "comment", verb: "add", message, comment_id: `555_${++next}`, post_id: POST, parent_id: POST, from: { id: CUSTOMER, name: "Sam" }, ...patch } }] })

function rule(patch: object) {
  const saved = rulePayload({ ...EMPTY_RULE, name: "Price", platform: "facebook", start: "comment", words: ["بكام"], text: "السعر 850", publicReplies: ["بعتنالك في الماسنجر"], ...patch } as any, "3")
  fakeDb().tables.automations = [{ id: "r1", user_id: 3, is_active: true, name: "Price", platform: (patch as any).platform || "facebook", trigger_source: saved.trigger_source, trigger_type: saved.trigger_type, trigger_value: saved.trigger_value, specific_media_id: saved.specific_media_id, response_content: saved.content }]
}

describe("Facebook comment automations", () => {
  for (const platform of ["facebook", "messenger"]) {
    it(`replies under the post and in Messenger when the rule is on ${platform}`, async () => {
      assert.ok(startsOn(platform).includes("comment"))
      rule({ platform })
      const [open, direct, ...rest] = await comment("بكام؟")
      assert.match(open.path, /^\/555_\d+\/comments$/)
      assert.equal(open.body.message, "بعتنالك في الماسنجر")
      assert.equal(direct.path, "/me/messages")
      assert.match(direct.body.recipient.comment_id, /^555_/)
      assert.equal(direct.body.message.text, "السعر 850")
      assert.equal(rest.length, 0)
    })
  }

  it("keeps the quick answers in the message", async () => {
    rule({ quickReplies: [{ id: "1", title: "عايز أطلب" }] })
    const template = (await comment("بكام"))[1].body.message.attachment.payload
    assert.equal(template.text, "السعر 850")
    assert.equal(template.buttons[0].title, "عايز أطلب")
  })

  it("stays quiet for other words, other posts, replies to a comment and its own page", async () => {
    rule({ post: { id: "555" } })
    assert.equal((await comment("بكام")).length, 2)
    assert.equal((await comment("حلو")).length, 0)
    assert.equal((await comment("بكام", { post_id: `${PAGE}_777`, parent_id: `${PAGE}_777` })).length, 0)
    assert.equal((await comment("بكام", { parent_id: "555_12" })).length, 0)
    assert.equal((await comment("بكام", { from: { id: PAGE, name: "Shop" } })).length, 0)
  })
})

describe("Facebook comment flows", () => {
  const node = (id: string, type: string, data: object) => ({ id, type, position: { x: 0, y: 0 }, data })
  function flow(nodes: any[], edges: Array<[string, string, string?]>) {
    const graph = { nodes: [node("t", "trigger", { trigger: { type: "comment", channel: "messenger", match: "reply_all" } }), ...nodes], edges: edges.map(([source, target, sourceHandle], i) => ({ id: `e${i}`, source, target, sourceHandle: sourceHandle || "default" })) }
    fakeDb().tables.flows = [{ id: "f1", user_id: 3, workspace_id: "wC", channel: "messenger", status: "live", published_version_id: "v1", trigger: graph.nodes[0].data.trigger }]
    fakeDb().tables.flow_versions = [{ id: "v1", flow_id: "f1", graph }]
  }

  it("answers in both places, then goes on in the chat after a button", async () => {
    flow([
      node("p", "public_reply", { variants: ["بعتنالك"] }),
      node("m", "send_message", { text: "عايز إيه؟", buttons: [{ title: "السعر", payload: "PRICE" }] }),
      node("a", "send_message", { text: "850 جنيه" }),
    ], [["t", "p"], ["p", "m"], ["m", "a", "PRICE"]])
    const [open, direct] = await comment("مهتم")
    assert.match(open.path, /\/comments$/)
    assert.match(direct.body.recipient.comment_id, /^555_/)
    const button = direct.body.message.attachment.payload.buttons[0]
    const answer = await receive({ messaging: [{ sender: { id: CUSTOMER }, recipient: { id: PAGE }, timestamp: Date.now(), postback: { mid: "pb1", title: button.title, payload: button.payload } }] })
    assert.equal(answer.length, 1)
    assert.deepEqual(answer[0].body.recipient, { id: CUSTOMER })
    assert.equal(answer[0].body.message.text, "850 جنيه")
  })

  it("puts messages in a row into the one message Facebook allows", async () => {
    flow([node("a", "send_message", { text: "أهلا" }), node("b", "send_message", { text: "السعر 850" })], [["t", "a"], ["a", "b"]])
    const all = await comment("مهتم")
    assert.equal(all.length, 1)
    assert.equal(all[0].body.message.text, "أهلا\n\nالسعر 850")
  })

  it("does not answer the page's own reply", async () => {
    flow([node("p", "public_reply", { variants: ["بعتنالك"] })], [["t", "p"]])
    assert.equal((await comment("بعتنالك", { from: { id: PAGE, name: "Shop" } })).length, 0)
  })
})
