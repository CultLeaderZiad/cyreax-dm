export const dynamic = "force-dynamic"
import { type NextRequest, NextResponse } from "next/server"
import { getSessionUser } from "@/lib/auth"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { paymentDestinations } from "@/lib/billing/payment-methods"
import { isEgyptianCustomer, savedCountry } from "@/lib/billing/region"

/**
 * Wallet and InstaPay numbers. Only a signed-in account that passes
 * isEgyptianCustomer (saved country, otherwise the Vercel IP country).
 * Everyone else gets 403. The numbers are not a public cache.
 */
export async function GET(request: NextRequest) {
  const account = await getSessionUser(request)
  if (!account) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const supabase = await getSupabaseBypassClient()
  const country = (await savedCountry(supabase, account.id)) ?? account.country
  if (!isEgyptianCustomer({ accountCountry: country, headers: request.headers })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const d = paymentDestinations()
  const pick = (x: (typeof d)["wallet"]) => (x ? { local: x.local, international: x.international } : null)
  return NextResponse.json(
    { wallet: pick(d.wallet), instapay: pick(d.instapay) },
    { headers: { "Cache-Control": "private, no-store" } },
  )
}
