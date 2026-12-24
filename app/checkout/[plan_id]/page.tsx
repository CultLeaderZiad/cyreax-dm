import { getSessionUser } from "@/lib/auth"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { redirect } from "next/navigation"
import CheckoutClient, { type CheckoutData } from "./CheckoutClient"
import BackToHome from "@/components/ui/back-to-home"
import { ByLanguage } from "@/lib/i18n/ByLanguage"
import { FrontBackground } from "@/components/layout/FrontBackground"
import { checkoutTerms, newReferenceCode, QUOTE_TTL_MS, signQuote } from "@/lib/billing/manual-payments"
import { paymentDestinations } from "@/lib/billing/payment-methods"
import { brand } from "@/lib/brand"
import { headers } from "next/headers"
import { isEgyptianCustomer } from "@/lib/billing/region"
import { variantForPlan, whopConfig } from "@/lib/billing/whop"
import { createCardCheckout } from "@/lib/billing/whop-checkout"
import { forbidBelow } from "@/lib/auth"
import WhopCardOption from "./WhopCardOption"

export const dynamic = "force-dynamic"

export default async function CheckoutPage(props: {
  params: Promise<{ plan_id: string }>
  searchParams: Promise<{ cycle?: string; method?: string }>
}) {
  const params = await props.params
  const searchParams = await props.searchParams
  const cycle = searchParams.cycle === "yearly" ? "yearly" : undefined
  const wantsManual = searchParams.method === "manual"
  const user = await getSessionUser()
  if (!user) {
    redirect(`/signup?plan_id=${encodeURIComponent(params.plan_id)}${cycle ? "&cycle=yearly" : ""}`)
  }

  const supabase = await getSupabaseBypassClient()
  const { data: plan } = /^[0-9a-f-]{36}$/i.test(params.plan_id)
    ? await supabase.from("plans").select("*").eq("id", params.plan_id).eq("is_active", true).maybeSingle()
    : { data: null }

  if (!plan || plan.is_contact_sales) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 relative">
        <FrontBackground tone="wall" />
        <BackToHome />
        <h1 className="relative z-10 text-4xl text-center"><ByLanguage en="Plan not found." ar="الخطة دي مش موجودة." /></h1>
      </div>
    )
  }

  // Amount, plan and reference are decided here and signed, so the browser
  // can't change them before submitting the proof.
  const terms = checkoutTerms(plan, cycle)
  // Card  for everyone; wallet / InstaPay only for Egyptian customers
  // (the manual payment API enforces the same rule).
  const egyptian = isEgyptianCustomer({ accountCountry: user.country, headers: await headers() })
  const whopAvailable = Boolean(whopConfig() && variantForPlan(plan, cycle))
  // Choosing a plan goes straight to the payment page: the card checkout is
  // created here, on the server, for THIS account and plan, and the browser is
  // sent to it at once. Nothing is granted by this page; the signed payment
  // event does that. Wallet / InstaPay stay at ?method=manual.
  let directError: string | null = null
  if (whopAvailable && !wantsManual) {
    if (forbidBelow((user as any).workspace_role, "owner")) {
      directError = "Only the workspace owner can pay for a plan."
    } else {
      const h = await headers()
      const origin = process.env.NEXT_PUBLIC_APP_URL || `${h.get("x-forwarded-proto") || "https"}://${h.get("host")}`
      const result = await createCardCheckout(supabase, { accountId: String(user.id), planId: plan.id, cycle, origin })
      if (result.ok) redirect(result.url)
      directError = result.error
    }
  }
  const usd = cycle === "yearly" ? plan.price_yearly : plan.price_usd
  const cardPrice = usd != null && Number(usd) > 0 ? `$${Number(usd).toLocaleString("en-US")}` : null
  const { quote, referenceCode } = egyptian ? issueQuote(user.id, plan.id, terms) : { quote: null, referenceCode: null }

  const destinations = paymentDestinations()
  const data: CheckoutData = {
    planName: plan.name,
    interval: terms.interval,
    amountEgp: quote ? terms.amountEgp : null,
    referenceCode: quote ? referenceCode : null,
    quote,
    walletNumber: destinations.wallet?.local ?? null,
    walletInternational: destinations.wallet?.international ?? null,
    instapayNumber: destinations.instapay?.local ?? null,
    instapayInternational: destinations.instapay?.international ?? null,
    supportEmail: brand.supportEmail,
  }

  return (
    <div className="min-h-screen text-white py-24 px-6 relative overflow-hidden">
      <FrontBackground />
      <BackToHome />
      <div className="max-w-xl mx-auto space-y-8 relative z-10">
        {directError && (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
            {directError}
          </p>
        )}
        {!wantsManual && (
          <WhopCardOption
            planId={plan.id}
            cycle={cycle}
            planName={plan.name}
            priceText={cardPrice}
            available={whopAvailable}
          />
        )}
        {wantsManual && whopAvailable && (
          <p className="text-center text-sm text-neutral-300">
            <a className="text-[#e5a93c] underline" href={`/checkout/${plan.id}${cycle ? "?cycle=yearly" : ""}`}><ByLanguage en="Pay by card instead" ar="ادفع بالكارت بدالها" /></a>
          </p>
        )}
        {egyptian && (wantsManual || quote || !whopAvailable) && (
          <>
            <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-neutral-500">
              <span className="h-px flex-1 bg-white/10" />
              <ByLanguage en="Egyptian payment (wallet / InstaPay)" ar="دفع من مصر (محفظة / إنستاباي)" />
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <CheckoutClient data={data} />
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Signs the checkout quote (amount, plan, reference, expiry). Kept outside the
 * page component: it reads the clock and randomness, which render code should not.
 */
function issueQuote(
  accountId: string,
  planId: string,
  terms: ReturnType<typeof checkoutTerms>,
): { quote: string | null; referenceCode: string | null } {
  if (!terms.amountEgp) return { quote: null, referenceCode: null }
  const referenceCode = newReferenceCode()
  try {
    const quote = signQuote({
      v: 1,
      account: accountId,
      plan: planId,
      catalog: terms.catalogPlanId,
      interval: terms.interval,
      amountEgp: terms.amountEgp,
      ref: referenceCode,
      exp: Date.now() + QUOTE_TTL_MS,
    })
    return { quote, referenceCode }
  } catch {
    return { quote: null, referenceCode: null }
  }
}
