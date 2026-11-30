import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { createHmac } from "node:crypto"

const whop = await import("../lib/billing/whop.ts")
const { planForVariant, variantForPlan, billingFromMembership, isWhopVariantId, whopIdsError, verifyWhopWebhook, WhopSignatureError } = whop

const PLANS = [
  { id: "p-creator", catalog_plan_id: "creator", billing_cycle: "monthly", whop_variant_id: "plan_CreatorMo1", whop_variant_id_yearly: "plan_CreatorYr1" },
  { id: "p-life", catalog_plan_id: "agency_pro", billing_cycle: "lifetime", whop_variant_id: "plan_Lifetime1", whop_variant_id_yearly: null },
  { id: "p-none", catalog_plan_id: "agency", billing_cycle: "monthly", whop_variant_id: null, whop_variant_id_yearly: null },
]

describe("Whop plan mapping", () => {
  it("maps each Whop variant to exactly one of our plans and interval", () => {
    assert.deepEqual(planForVariant(PLANS, "plan_CreatorMo1")?.interval, "month")
    assert.equal(planForVariant(PLANS, "plan_CreatorMo1")?.plan.id, "p-creator")
    assert.deepEqual(planForVariant(PLANS, "plan_CreatorYr1")?.interval, "year")
    assert.deepEqual(planForVariant(PLANS, "plan_Lifetime1")?.interval, "lifetime")
    assert.equal(planForVariant(PLANS, "plan_Unknown99"), null, "unknown variants grant nothing")
  })

  it("sells the right variant for a cycle, and nothing when unmapped", () => {
    assert.deepEqual(variantForPlan(PLANS[0], undefined), { variantId: "plan_CreatorMo1", interval: "month" })
    assert.deepEqual(variantForPlan(PLANS[0], "yearly"), { variantId: "plan_CreatorYr1", interval: "year" })
    assert.deepEqual(variantForPlan(PLANS[1], "yearly"), { variantId: "plan_Lifetime1", interval: "lifetime" })
    assert.equal(variantForPlan(PLANS[2], undefined), null)
  })

  it("validates admin input", () => {
    assert.equal(isWhopVariantId("plan_AbC123"), true)
    assert.equal(isWhopVariantId("prod_AbC123"), false)
    assert.equal(whopIdsError({ whop_variant_id: "" }), null)
    assert.match(whopIdsError({ whop_variant_id: "https://whop.com/x" }) || "", /plan_/)
  })
})

describe("Whop membership -> billing", () => {
  const end = "2026-12-23T00:00:00Z"
  const m = (status: string, extra: Record<string, unknown> = {}) => ({ status, current_period_end: end, expires_at: null, cancel_at_period_end: false, ...extra })

  it("only active/trialing grant access", () => {
    assert.equal(billingFromMembership(m("active"), "month").status, "active")
    assert.equal(billingFromMembership(m("trialing"), "month").status, "trialing")
    assert.equal(billingFromMembership(m("past_due"), "month").status, "past_due")
    assert.equal(billingFromMembership(m("canceled"), "month").status, "canceled")
    for (const s of ["completed", "expired", "something_new"]) assert.equal(billingFromMembership(m(s), "month").status, "expired")
  })

  it("keeps the period end for renewing plans and none for lifetime", () => {
    assert.equal(billingFromMembership(m("active"), "month").currentPeriodEnd, end)
    assert.equal(billingFromMembership(m("active"), "lifetime").currentPeriodEnd, null)
    assert.equal(billingFromMembership(m("active", { current_period_end: null, expires_at: end }), "year").currentPeriodEnd, end)
    assert.equal(billingFromMembership(m("active", { cancel_at_period_end: true }), "month").cancelAtPeriodEnd, true)
  })
})

/** Signs like Whop's backend: HMAC-SHA256 over id.timestamp.body keyed with the secret's literal bytes. */
export function signWhop(secret: string, id: string, ts: number, body: string) {
  return "v1," + createHmac("sha256", Buffer.from(secret, "utf8")).update(`${id}.${ts}.${body}`).digest("base64")
}

describe("Whop webhook signatures", () => {
  const secret = "ws_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  const body = JSON.stringify({ id: "msg_1", type: "membership.activated", data: { id: "mem_1" } })
  const now = 1_790_000_000
  const headers = (sig: string, ts = now, id = "msg_1") => new Headers({ "webhook-id": id, "webhook-timestamp": String(ts), "webhook-signature": sig })

  it("accepts a valid signature, including one of several", () => {
    assert.equal(verifyWhopWebhook(body, headers(signWhop(secret, "msg_1", now, body)), secret, now).type, "membership.activated")
    assert.equal(verifyWhopWebhook(body, headers(`v1,AAAA ${signWhop(secret, "msg_1", now, body)}`), secret, now).type, "membership.activated")
  })

  it("rejects wrong secrets, tampered bodies, other ids, stale timestamps and missing headers", () => {
    const good = signWhop(secret, "msg_1", now, body)
    assert.throws(() => verifyWhopWebhook(body, headers(signWhop("ws_other", "msg_1", now, body)), secret, now), WhopSignatureError)
    assert.throws(() => verifyWhopWebhook(body.replace("mem_1", "mem_2"), headers(good), secret, now), WhopSignatureError)
    assert.throws(() => verifyWhopWebhook(body, headers(good, now, "msg_2"), secret, now), WhopSignatureError)
    assert.throws(() => verifyWhopWebhook(body, headers(signWhop(secret, "msg_1", now - 301, body), now - 301), secret, now), WhopSignatureError)
    assert.throws(() => verifyWhopWebhook(body, new Headers(), secret, now), WhopSignatureError)
    assert.throws(() => verifyWhopWebhook(body, headers("v2," + good.slice(3)), secret, now), WhopSignatureError)
  })
})

const { customerCountry, isEgyptianCustomer, normalizeCountry } = await import("../lib/billing/region.ts")

describe("Egypt detection", () => {
  const h = (country?: string) => new Headers(country ? { "x-vercel-ip-country": country } : {})
  it("saved account country wins, then Vercel's IP country", () => {
    assert.deepEqual(customerCountry({ accountCountry: "eg", headers: h("US") }), { country: "EG", source: "account" })
    assert.deepEqual(customerCountry({ accountCountry: null, headers: h("EG") }), { country: "EG", source: "ip" })
    assert.deepEqual(customerCountry({ accountCountry: "", headers: h() }), { country: null, source: "unknown" })
  })
  it("only EG is Egyptian; junk is ignored", () => {
    assert.equal(isEgyptianCustomer({ accountCountry: "SA", headers: h("EG") }), false)
    assert.equal(isEgyptianCustomer({ accountCountry: null, headers: h("EG") }), true)
    assert.equal(isEgyptianCustomer({ accountCountry: "Egypt", headers: h() }), false)
    assert.equal(normalizeCountry("EGY"), null)
  })
})

describe("live Whop plan info", () => {
  it("reads title and price from Whop, and refuses anything that is not a plan id", async () => {
    const { getWhopPlan } = await import("../lib/billing/whop.ts")
    let url = ""
    const fetchImpl: any = async (u: string) => { url = u; return { ok: true, json: async () => ({ id: "plan_IBbNH8TGcs1np", title: "Starter", renewal_price: "19.99", currency: "usd", billing_period: 30 }) } }
    const info = await getWhopPlan("plan_IBbNH8TGcs1np", "k", fetchImpl)
    assert.ok(url.endsWith("/plans/plan_IBbNH8TGcs1np"))
    assert.deepEqual([info.title, info.price, info.currency, info.billingPeriodDays], ["Starter", 19.99, "USD", 30])
    await assert.rejects(getWhopPlan("../x", "k", fetchImpl))
  })
})

describe("Whop membership list", () => {
  it("pages GET /memberships with first and after, and stops on a repeated cursor", async () => {
    const { listWhopMemberships } = await import("../lib/billing/whop.ts")
    const urls: string[] = []
    const pages = [
      { data: [{ id: "mem_1", status: "active", variant_id: "plan_A", current_period_end: "2026-12-01T00:00:00.000Z", metadata: { cyreax_ref: "r" } }], page_info: { has_next_page: true, end_cursor: "c2" } },
      { data: [{ id: "mem_2", status: "canceled", variant_id: "plan_A", metadata: null }], page_info: { has_next_page: true, end_cursor: "c2" } },
    ]
    const fetchImpl: any = async (url: string, init: any) => {
      urls.push(url)
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer k")
      assert.equal(new Headers(init.headers).get("api-version-date"), "2026-11-22")
      return { ok: true, json: async () => pages.shift() }
    }
    const rows = await listWhopMemberships("k", { accountId: "biz_1", fetchImpl })
    assert.deepEqual(rows.map((row) => row.id), ["mem_1", "mem_2"])
    assert.match(urls[0], /^https:\/\/api\.whop\.com\/api\/v1\/memberships\?/)
    assert.match(urls[0], /first=100/)
    assert.match(urls[0], /account_id=biz_1/)
    assert.equal(urls[0].includes("after="), false)
    assert.match(urls[1], /after=c2/)
    assert.equal(urls.length, 2)
  })
})
