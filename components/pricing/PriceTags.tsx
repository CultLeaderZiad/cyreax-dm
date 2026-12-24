"use client"

import Link from "next/link"
import { Check } from "lucide-react"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { makeTranslateFeature } from "@/components/pricing/PlansGrid"
import { TRIAL_PLAN_ID } from "@/lib/billing/plans"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import s from "./price-tags.module.css"

const en = { month: "a month", year: "a year", once: "one payment", egypt: "In Egypt:", pounds: "EGP", first: "Start here", trial: "Start free trial", choose: "Choose this plan", now: "or subscribe now", contact: "Contact us", custom: "A price for your needs", rest: (count: number) => `and ${count} more`, days: (count: number) => `${count} days free, no card` }
const ar: typeof en = { month: "في الشهر", year: "في السنة", once: "دفعة واحدة", egypt: "في مصر:", pounds: "جنيه", first: "ابدأ بدي", trial: "ابدأ التجربة المجانية", choose: "اختار الخطة", now: "أو اشترك دلوقتي", contact: "كلّمنا", custom: "سعر على قد احتياجك", rest: (count) => `و${count} كمان`, days: (count) => `${count} أيام مجانًا، من غير كارت` }

const amount = (value: unknown) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(value))

/** The plan a trial runs on, else the middle one: the tag that hangs in front. */
export function frontPlan(plans: any[]) {
  return plans.find((plan) => (plan.catalog_plan_id || plan.id) === TRIAL_PLAN_ID) || plans.find((plan) => Number(plan.effective_limits?.trialDays || 0) > 0) || plans[Math.floor(plans.length / 2)]
}

/**
 * The plans as price tags on a rail, for the landing and the pricing page.
 * Prices and lines are exactly what the admin set; `lines` shortens the list.
 */
export function PriceTags({ plans, annual = false, lines, contact, onContact }: { plans: any[]; annual?: boolean; lines?: number; contact?: any; onContact?: () => void }) {
  const { language, t: words } = useLanguage()
  const isAr = language === "ar"
  const t = isAr ? ar : en
  const feature = makeTranslateFeature(words, isAr)
  const front = frontPlan(plans)
  const list = (features: string[]) => {
    const clean = (features || []).filter((line) => !line.toLowerCase().includes("only one platform")).map(feature)
    const shown = lines && clean.length > lines + 1 ? clean.slice(0, lines) : clean
    return (
      <ul>
        {shown.map((line) => <li key={line}><Check aria-hidden="true" /><span dir="auto">{line}</span></li>)}
        {shown.length < clean.length && <li><span>{t.rest(clean.length - shown.length)}</span></li>}
      </ul>
    )
  }
  return (
    <div className={s.rail} data-count={plans.length + (contact ? 1 : 0)}>
      {plans.map((plan) => {
        const yearly = annual && plan.price_yearly
        const pounds = yearly ? plan.price_yearly_egp : plan.price_egp
        const trialDays = Number(plan.effective_limits?.trialDays || 0)
        const cycle = yearly ? "?cycle=yearly" : ""
        const platforms = plan.platforms || {}
        return (
          <article key={plan.id} className={s.tag} data-front={plan === front || undefined}>
            <div className={s.paper}>
              {plan === front && plans.length > 1 && <p className={s.first}>{t.first}</p>}
              <h3>{plan.name}</h3>
              <p className={s.price}><bdi>${amount(yearly ? plan.price_yearly : plan.price_usd)}</bdi> <span>{plan.billing_cycle === "lifetime" ? t.once : yearly ? t.year : t.month}</span></p>
              {pounds ? <p className={s.pounds}>{t.egypt} <bdi>{amount(pounds)}</bdi> {t.pounds}</p> : null}
              {list(plan.features)}
              <div className={s.end}>
                <p className={s.platforms}>
                  {["instagram", "facebook", "telegram"].filter((id) => platforms[id]).flatMap((id) => (id === "facebook" ? ["messenger", "facebook"] : [id])).map((id) => <ChannelBadge key={id} channel={id} size="md" />)}
                </p>
                <Link href={trialDays ? `/start-trial/${plan.id}` : `/checkout/${plan.id}${cycle}`} aria-label={`${trialDays ? t.trial : t.choose}: ${plan.name}`}>{trialDays ? t.trial : t.choose}</Link>
                {trialDays > 0 && <p className={s.note}>{t.days(trialDays)}<br /><Link className={s.plain} href={`/checkout/${plan.id}${cycle}`}>{t.now}</Link></p>}
              </div>
            </div>
          </article>
        )
      })}
      {contact && (
        <article className={s.tag}>
          <div className={s.paper}>
            <h3>{contact.name}</h3>
            <p className={s.custom}>{t.custom}</p>
            {list(contact.features)}
            <div className={s.end}><button type="button" onClick={onContact}>{t.contact}</button></div>
          </div>
        </article>
      )}
    </div>
  )
}
