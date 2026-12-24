import test from "node:test"
import assert from "node:assert/strict"
import { describeEntitlements, type PlanLimits } from "../lib/billing/plans.ts"
import { featureLineAr } from "../lib/billing/feature-ar.ts"

const base = { trialDays: 7, trialLimitPercent: 25, whiteLabel: true, apiAccess: true, aiAgent: true }

test("every generated plan line has Arabic, at any size", () => {
  for (const n of [-1, 1, 2, 5, 11, 25, 50000])
    for (const insights of ["daily", "weekly"]) {
      const limits = { ...base, insights, workspaces: n, channels: n, contacts: n, aiReplies: n, aiRequests: n, broadcasts: n, seats: n } as unknown as PlanLimits
      for (const line of describeEntitlements(limits)) assert.match(featureLineAr(line) || "", /[\u0600-\u06ff]/, line)
    }
})

test("numbers take the right Arabic noun, and unknown lines are left alone", () => {
  assert.equal(featureLineAr("2 channels"), "قناتين")
  assert.equal(featureLineAr("5 channels"), "5 قنوات")
  assert.equal(featureLineAr("25 channels"), "25 قناة")
  assert.equal(featureLineAr("Something the admin wrote"), null)
})
