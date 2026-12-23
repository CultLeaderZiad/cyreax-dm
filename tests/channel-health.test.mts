import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { checkChannels } from "../lib/channels/health.ts"

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch
const none = { instagramToken: null, facebook: null, telegram: null, widgets: [] }
const problem = async (inputs: Parameters<typeof checkChannels>[0], channel: string, fetchImpl: typeof fetch) =>
  (await checkChannels(inputs, fetchImpl)).find((item) => item.channel === channel)?.problem

describe("channel health", () => {
  it("reports what is not connected without calling anyone", async () => {
    const result = await checkChannels(none, (async () => assert.fail("no request expected")) as typeof fetch)
    assert.deepEqual(result.map((item) => item.problem), ["not_connected", "not_connected", "not_connected", "not_connected"])
  })

  it("needs both messages and comments on Meta", async () => {
    const inputs = { ...none, instagramToken: "t" }
    assert.equal(await problem(inputs, "instagram", reply(200, { data: [{ subscribed_fields: ["messages", "comments"] }] })), null)
    assert.equal(await problem(inputs, "instagram", reply(200, { data: [{ subscribed_fields: ["messages"] }] })), "not_subscribed")
    assert.equal(await problem(inputs, "instagram", reply(200, { data: [] })), "not_subscribed")
    assert.equal(await problem(inputs, "instagram", reply(400, { error: { message: "expired" } })), "token_rejected")
  })

  it("checks where Telegram sends updates and never returns the address", async () => {
    const inputs = { ...none, telegram: { botId: "1", token: "1:secret" } }
    assert.equal(await problem(inputs, "telegram", reply(200, { ok: true, result: { url: "" } })), "wrong_webhook")
    const result = await checkChannels(inputs, reply(200, { ok: true, result: { url: "https://x.test/api/telegram/webhook/1:secret" } }))
    assert.equal(result[2].problem, null)
    assert.ok(!JSON.stringify(result).includes("secret"))
  })
})
