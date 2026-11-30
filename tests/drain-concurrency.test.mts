import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { drainInboundEvents } = await import("../lib/inbound-worker.ts")

describe("inbound drain", () => {
  it("processes a claimed batch concurrently and records each status", async () => {
    const updates: Array<Record<string, unknown>> = []
    let claims = 0
    const rows = Array.from({ length: 8 }, (_, index) => ({
      id: `evt-${index}`,
      platform: "unknown-platform",
      attempts: 0,
      payload: {},
      account_key: "test:1",
    }))
    const supabase = {
      rpc: async (name: string) => {
        if (name === "claim_inbound_events") {
          claims += 1
          return { data: claims === 1 ? rows : [], error: null }
        }
        if (name === "take_inbound_rate_slot") return { data: true, error: null }
        if (name === "claim_flow_jobs") return { data: [], error: null }
        return { data: null, error: { message: `${name} missing`, code: "PGRST202" } }
      },
      from: (table: string) => ({
        update: (patch: Record<string, unknown>) => ({
          eq: async () => {
            updates.push({ table, ...patch })
            return { error: null }
          },
        }),
        select: () => ({
          eq: () => ({
            lte: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      }),
    }

    const summary = await drainInboundEvents(supabase)
    assert.equal(summary.claimed, 8)
    assert.equal(summary.retried, 8)
    assert.equal(updates.length, 8)
    assert.equal(updates.every((row) => row.status === "pending" || row.status === "dead"), true)
  })
})