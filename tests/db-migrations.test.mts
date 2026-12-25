/**
 * Applies this repo's security/payment migrations to a throwaway database on
 * a real Postgres (with a minimal Supabase shim) and runs the behavioural SQL
 * checks in tests/sql/payments-and-rls.test.sql.
 *
 * Needs CYREAX_TEST_PG = a postgres superuser URL, e.g.
 *   postgresql://postgres:postgres@localhost:5432/postgres
 * Skipped when unset (CI's "db" job sets it).
 */
import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { execFileSync } from "node:child_process"

const MIGRATIONS = [
  "supabase/migrations/20261107120000_security_app_settings_rls.sql",
  "supabase/migrations/20261107120100_security_rls_gaps_and_storage.sql",
  "supabase/migrations/20261107120200_outbound_sends.sql",
  "supabase/migrations/20261107120300_manual_wallet_payments.sql",
  "supabase/migrations/20261107120400_support_tickets.sql",
  "supabase/migrations/20261117120000_byok_rpc_lockdown.sql",
  "supabase/migrations/20261117120100_review_payment_underpay_guard.sql",
  "supabase/migrations/20261117120200_review_payment_plan_and_lifetime.sql",
  "supabase/migrations/20261123120000_whop_billing.sql",
  "supabase/migrations/20261124120000_plan_entitlements.sql",
  "supabase/migrations/20261125120000_whop_plan_ids.sql",
  "supabase/migrations/20261126120000_ai_recommendations.sql",
  "supabase/migrations/20261127120000_ai_agent_proposals.sql",
  "supabase/migrations/20261128120000_whop_price_sync.sql",
  "supabase/migrations/20261129120000_account_onboarding.sql",
  "supabase/migrations/20261130120000_onboarding_review.sql",
  "supabase/migrations/20261201120000_onboarding_access_step.sql",
  "supabase/migrations/20261202120000_function_execute_lockdown.sql",
  "supabase/migrations/20261202120100_whop_reconcile_cron.sql",
  "supabase/migrations/20261202120200_advisor_search_path_indexes.sql",
  "supabase/migrations/20261225041034_lock_token_columns.sql",
]

const base = process.env.CYREAX_TEST_PG

function psql(url: string, args: string[]) {
  return execFileSync("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", url, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
}

describe("database migrations and payment review (real Postgres)", { skip: base ? false : "CYREAX_TEST_PG not set" }, () => {
  it("migrations apply twice and all behavioural checks pass", () => {
    const db = `cyreax_test_${process.pid}`
    psql(base!, ["-c", `DROP DATABASE IF EXISTS ${db}`, "-c", `CREATE DATABASE ${db}`])
    const url = base!.replace(/\/[^/?]*(\?|$)/, `/${db}$1`)
    try {
      psql(url, ["-f", "tests/sql/supabase-shim.sql"])
      for (const file of [...MIGRATIONS, ...MIGRATIONS]) psql(url, ["-f", file])
      const out = psql(url, ["-f", "tests/sql/payments-and-rls.test.sql"])
      assert.match(out, /ALL DB CHECKS PASSED/)
    } finally {
      psql(base!, ["-c", `DROP DATABASE IF EXISTS ${db}`])
    }
  })
})
