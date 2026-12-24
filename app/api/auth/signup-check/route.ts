export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { clientIpFromHeaders, takeRateSlots } from "@/lib/rate-limit"
import { accountsForMailbox, isDisposableEmail } from "@/lib/signup-guard"
import { getSupabaseBypassClient } from "@/lib/supabase-server"

/**
 * POST { email }: may this address open a new account?
 * The sign-up form asks first so it can say "you already have an account".
 * The rule itself is enforced in lib/signup-guard.ts, not here.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}))
  const email = String(body?.email || "").trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, code: "invalid" }, { status: 400 })
  if (isDisposableEmail(email)) return NextResponse.json({ ok: false, code: "disposable" })

  try {
    const supabase = await getSupabaseBypassClient()
    // Also caps how many addresses one visitor can look up.
    const allowed = await takeRateSlots(supabase, [{ key: `abuse:signup:ip:${clientIpFromHeaders(request.headers)}`, limit: 15, windowSeconds: 3600 }], { failOpen: true })
    if (!allowed) return NextResponse.json({ ok: false, code: "too_many" }, { status: 429 })

    // An address that was never confirmed may sign up again to get a new link.
    if ((await accountsForMailbox(supabase, email)).length) return NextResponse.json({ ok: false, code: "exists" })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[auth/signup-check]", error instanceof Error ? error.message : error)
    return NextResponse.json({ ok: true })
  }
}
