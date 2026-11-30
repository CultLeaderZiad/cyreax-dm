/**
 * Using an agent must not create an account_agent_settings row with
 * is_enabled false (that column's default), or the next call is skipped.
 */
import assert from "node:assert/strict"
import { afterEach, beforeEach, describe, it } from "node:test"

process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || "test-groq-key"

const { fakeDb } = await import("./fakes/supabase-server.ts")
const { generateCompletion, isAgentEnabled } = await import("../lib/llm-provider.ts")

const ACC = "aaaaaaaa-0000-0000-0000-00000000000a"
const AGENT = "agent-touch-1"

describe("touchAgentUsage after generateCompletion", () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    const db = fakeDb()
    db.forcedError = null
    db.rpc = {
      get_agent_byok_key: () => ({ data: null, error: null }),
    }
    db.tables = {
      accounts: [{ id: ACC, role: "admin", plan: "monthly" }],
      agents: [{ id: AGENT, agent_key: "hook_strength_checker", provider: "groq", requires_byok: false }],
      account_agent_settings: [],
      ai_usage_log: [],
      users: [],
    }
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    fakeDb().rpc = undefined
  })

  it("leaves is_enabled true when the account had no settings row", async () => {
    const text = await generateCompletion(ACC, ACC, "hook_strength", "hook_strength_checker", {
      messages: [{ role: "user", content: "hi" }],
    })
    assert.equal(text, "ok")
    const row = fakeDb().tables.account_agent_settings.find((item) => item.account_id === ACC && item.agent_id === AGENT)
    assert.ok(row, "a settings row should be created")
    assert.equal(row!.is_enabled, true)
    assert.ok(row!.last_used_at)
    assert.equal(await isAgentEnabled(ACC, "hook_strength_checker"), true)
  })
})
