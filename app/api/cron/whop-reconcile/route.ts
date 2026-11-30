export const dynamic = "force-dynamic"
export const maxDuration = 60

import { type NextRequest, NextResponse } from "next/server"
import { unauthorizedCronResponse } from "@/lib/cron-auth"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { listWhopMemberships, whopConfig } from "@/lib/billing/whop"
import { reconcileWhopMemberships } from "@/lib/billing/whop-sync"

/**
 * GET /api/cron/whop-reconcile
 *
 * Daily. Reads memberships from Whop (GET /api/v1/memberships) and writes
 * billing_accounts back to that state when it has drifted. Fails closed
 * unless Authorization is `Bearer $CRON_SECRET`. A Whop or database failure
 * is a 500 so the scheduler's next run is the retry.
 */
export async function GET(request: NextRequest) {
  const denied = unauthorizedCronResponse(request)
  if (denied) return denied
  const config = whopConfig()
  if (!config) return NextResponse.json({ error: "Whop is not configured" }, { status: 503 })

  const supabase = await getSupabaseBypassClient()
  try {
    const memberships = await listWhopMemberships(config.apiKey, { accountId: config.accountId })
    const summary = await reconcileWhopMemberships(supabase, memberships)
    console.log(
      `[whop-reconcile] checked=${summary.checked} updated=${summary.updated} unchanged=${summary.unchanged} skipped=${summary.skipped} errors=${summary.errors}`,
    )
    if (summary.errors > 0) return NextResponse.json(summary, { status: 500 })
    return NextResponse.json(summary)
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0].slice(0, 160) : "error"
    console.warn(`[whop-reconcile] failed: ${message}`)
    return NextResponse.json({ error: "Reconciliation failed" }, { status: 500 })
  }
}
