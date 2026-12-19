import assert from "node:assert/strict"
import crypto from "node:crypto"
import { describe, it } from "node:test"

const { pickChannelConnection } = await import("../lib/channels/pick-connection.ts")
const { createWebchatAdapter, getAdapter } = await import("../lib/channels/adapters.ts")
const { openAccessToken } = await import("../lib/token-crypto.ts")
const { originAllowed, consumeWebchatRate } = await import("../lib/webchat/security.ts")
const { hashVisitorSecret } = await import("../lib/webchat/security.ts")
const { listWebchatMessages, openWebchatSession, postWebchatMessage } = await import("../lib/webchat/service.ts")

// Test fakes stand in for fetch/Response; typed loosely on purpose.
function jsonResponse(json: any, ok = true, status = 200): any {
  return { ok, status, json: async () => json }
}

function captureFetch(responder: any): { fetchImpl: any; calls: any[] } {
  const calls: any[] = []
  const fetchImpl = async (url: any, init: any) => {
    calls.push({ url: String(url), init })
    const result = await responder(String(url), init, calls.length)
    return jsonResponse(result.json, result.ok !== false, result.status || 200)
  }
  return { fetchImpl, calls }
}

describe("phase 4 connection routing", () => {
  it("never guesses the first connection", () => {
    const rows = [{ page_id: "111" }, { page_id: "222" }]
    assert.equal(pickChannelConnection(rows, "222").row!.page_id, "222")
    assert.equal(pickChannelConnection([{ page_id: "111" }], null).row!.page_id, "111")
    assert.equal(pickChannelConnection(rows, null).ambiguous, true)
    assert.equal(pickChannelConnection(rows, null).row, null)
    assert.equal(pickChannelConnection(rows, "999").row, null)
    assert.equal(pickChannelConnection([], "111").ambiguous, false)
  })
})

describe("website chat widget", () => {
  it("allows only listed domains and rate limits sends", () => {
    assert.equal(originAllowed("https://shop.example.com", ["example.com"]), false)
    assert.equal(originAllowed("https://shop.example.com", ["*.example.com"]), true)
    assert.equal(originAllowed("https://example.com", ["*.example.com"]), true)
    assert.equal(originAllowed("https://evil.com", []), false)
    assert.equal(originAllowed(null, ["example.com"]), false)
    const first = consumeWebchatRate(null, 1_000, 1, 60_000)
    const second = consumeWebchatRate(first.bucket, 1_500, 1, 60_000)
    assert.equal(first.allowed, true)
    assert.equal(second.allowed, false)
  })

  it("issues a visitor secret, rejects another visitor's secret, and rate limits the message endpoint", async () => {
    const widget = {
      id: "widget-1",
      user_id: 7,
      workspace_id: null,
      public_key: "wk_test",
      name: "Chat",
      greeting: "أهلا",
      color: "#111111",
      locale: "ar",
      allowed_domains: ["example.com"],
      enabled: true,
    }
    const visitors = new Map()
    const rates = new Map()
    const inbound: any[] = []
    const greetings: any[] = []
    const gateway: any = {
      async widgetByKey(key: any) { return key === widget.public_key ? widget : null },
      async visitor(_widgetId: any, visitorId: any) { return visitors.get(visitorId) || null },
      async createVisitor(input: any) { visitors.set(input.visitorId, { secret_hash: input.secretHash }) },
      async rate(key: any) { return rates.get(key) || null },
      async saveRate(key: any, bucket: any) { rates.set(key, bucket) },
      async messages(_widget: any, visitorId: any) {
        return [{ id: `m-${visitorId}`, content: "only this visitor", direction: "out", created_at: "2026-09-30T00:00:00.000Z" }]
      },
      async acceptInbound(_widget: any, visitorId: any, text: any, messageId: any) { inbound.push({ visitorId, text, messageId }) },
      async greet(_widget: any, visitorId: any, text: any) { greetings.push({ visitorId, text }) },
    }
    const caller = { origin: "https://example.com", ip: "203.0.113.4", now: 5_000 }

    const denied = await openWebchatSession(gateway, { ...caller, origin: "https://evil.test" }, { publicKey: widget.public_key })
    assert.equal(denied.status, 403)
    assert.equal(denied.cors, false)

    const opened = await openWebchatSession(gateway, caller, { publicKey: widget.public_key })
    assert.equal(opened.status, 200)
    assert.equal(greetings.length, 1)
    assert.equal(typeof opened.body.secret, "string")
    const visitorId = String(opened.body.visitorId)
    const secret = String(opened.body.secret)

    const other = hashVisitorSecret("not-the-secret")
    visitors.set("someone-else", { secret_hash: other })
    const leaked = await listWebchatMessages(gateway, caller, { publicKey: widget.public_key, visitorId: "someone-else", secret })
    assert.equal(leaked.status, 401)

    const listed = await listWebchatMessages(gateway, caller, { publicKey: widget.public_key, visitorId, secret })
    assert.equal((listed.body.messages as Array<{ id: string }>)[0].id, `m-${visitorId}`)

    const sent = await postWebchatMessage(gateway, { ...caller, sendLimit: 1 }, {
      publicKey: widget.public_key,
      visitorId,
      secret,
      text: "price",
    })
    assert.equal(sent.status, 200)
    assert.equal(inbound[0].text, "price")
    assert.equal(inbound[0].visitorId, visitorId)
    const limited = await postWebchatMessage(gateway, { ...caller, sendLimit: 1, now: 6_000 }, {
      publicKey: widget.public_key,
      visitorId,
      secret,
      text: "again",
    })
    assert.equal(limited.status, 429)
    assert.equal(getAdapter("webchat")?.channel, "webchat")
    assert.equal((await createWebchatAdapter().sendText({ accessToken: "webchat_managed", recipientId: visitorId }, "ok")).ok, true)
  })
})

