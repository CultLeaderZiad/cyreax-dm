import test from "node:test"
import assert from "node:assert/strict"
import { funnelSteps } from "../lib/analytics/funnel-steps.ts"

test("no data gives no steps, never made-up numbers", () => {
  assert.deepEqual(funnelSteps(null), [])
  assert.deepEqual(funnelSteps({ triggered: 0, sent: 0, replied: 0, link_clicked: 0, leads: 0 }), [])
})

test("percentages are relative to the first step and use the real counts", () => {
  const steps = funnelSteps({ triggered: 200, sent: 150, replied: 50, link_clicked: 20, leads: 10 })
  assert.deepEqual(steps.map((s) => [s.key, s.count, s.percent]), [
    ["triggered", 200, 100], ["sent", 150, 75], ["replied", 50, 25], ["link_clicked", 20, 10], ["leads", 10, 5],
  ])
})

test("a step larger than the top is capped at 100", () => {
  const steps = funnelSteps({ triggered: 10, sent: 10, replied: 40, link_clicked: 0, leads: 0 })
  assert.equal(steps.find((s) => s.key === "replied")?.percent, 100)
})
