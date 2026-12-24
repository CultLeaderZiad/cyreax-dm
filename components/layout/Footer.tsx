"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowUp, Globe, Mail } from "lucide-react"
import { TRIAL_DAYS } from "@/lib/billing/plans"
import { BRAND, brand } from "@/lib/brand"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import s from "./footer.module.css"

const COPY = {
  en: {
    title: "Your shop never closes.",
    lead: "It replies to comments and messages while you sleep. Every Pro feature is in the trial, no card needed.",
    start: `Try ${TRIAL_DAYS} days free`,
    pricing: "Pricing",
    groups: [
      ["Product", [["/pricing", "Pricing"], ["/faq", "FAQ"], ["/updates", "Updates"], ["/guides/connect", "Connect your accounts"]]],
      ["Your account", [["/login", "Log in"], ["/signup", "Create an account"], ["/dashboard", "Dashboard"]]],
      ["Help and policies", [["/terms", "Terms"], ["/privacy", "Privacy"], ["/refund", "Refunds"], ["/data-deletion", "Data deletion"], ["/cookies", "Cookies"], ["/accessibility", "Accessibility"]]],
    ],
    rights: "All rights reserved.",
    powered: "Powered by",
    other: "العربية",
    top: "Back to the top",
  },
  ar: {
    title: "محلك مبيقفلش.",
    lead: "بيرد على الكومنتات والرسايل وإنت نايم. التجربة فيها كل مميزات Pro، ومن غير كارت.",
    start: `جرّب ${TRIAL_DAYS} أيام مجانًا`,
    pricing: "الأسعار",
    groups: [
      ["المنتج", [["/pricing", "الأسعار"], ["/faq", "الأسئلة الشائعة"], ["/updates", "التحديثات"], ["/guides/connect", "إزاي تربط حساباتك"]]],
      ["حسابك", [["/login", "تسجيل الدخول"], ["/signup", "حساب جديد"], ["/dashboard", "لوحة التحكم"]]],
      ["المساعدة والسياسات", [["/terms", "الشروط"], ["/privacy", "الخصوصية"], ["/refund", "الاسترداد"], ["/data-deletion", "حذف البيانات"], ["/cookies", "الكوكيز"], ["/accessibility", "إمكانية الوصول"]]],
    ],
    rights: "كل الحقوق محفوظة.",
    powered: "بدعم من",
    other: "English",
    top: "ارجع لأول الصفحة",
  },
} as const

export function Footer() {
  const { language, setLanguage } = useLanguage()
  const ar = language === "ar"
  const copy = ar ? COPY.ar : COPY.en
  const socials = ([["GitHub", BRAND.socials.github], ["LinkedIn", BRAND.socials.linkedin], ["Telegram", BRAND.socials.telegram], ["X", BRAND.socials.twitter]] as const).filter(([, url]) => url)
  const toTop = () => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })

  return (
    <footer className={s.footer} data-site-footer>
      <svg className={s.name} viewBox="0 0 1000 178" preserveAspectRatio="none" aria-hidden="true" direction="ltr">
        <text x="500" y="170" textAnchor="middle" textLength="980" lengthAdjust="spacingAndGlyphs">{BRAND.name}</text>
      </svg>
      <div className={s.inner}>
        <div className={s.closing}>
          <div>
            <h2>{copy.title}</h2>
            <p>{copy.lead}</p>
          </div>
          <div className={s.actions}>
            <Link href="/signup" className={s.start}>{copy.start}</Link>
            <Link href="/pricing" className={s.pricing}>{copy.pricing}</Link>
          </div>
        </div>

        <div className={s.columns}>
          <div className={s.brand}>
            <Link href="/" aria-label={BRAND.name}>
              <Image src={BRAND.logo.wordmark} alt="" width={1024} height={464} sizes="170px" loading="eager" />
            </Link>
            <a href={`mailto:${brand.supportEmail}`} className={s.mail}><Mail aria-hidden="true" /><bdi>{brand.supportEmail}</bdi></a>
            {socials.map(([name, url]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer">{name}</a>)}
          </div>
          {copy.groups.map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <h3>{title}</h3>
              <ul>{links.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>

        <div className={s.bottom}>
          <p>© 2026 <bdi>{BRAND.name}</bdi>. {copy.rights}</p>
          <div className={s.powered}>
            <span>{copy.powered}</span>
            <span className={s.badge}>
              <Image src="/brand/cyreax-logo.webp" alt={BRAND.short} width={92} height={36} unoptimized />
              <i aria-hidden="true" />
            </span>
          </div>
          <div className={s.tools}>
            <button type="button" lang={ar ? "en" : "ar"} onClick={() => setLanguage(ar ? "en" : "ar")}><Globe aria-hidden="true" />{copy.other}</button>
            <button type="button" className={s.top} aria-label={copy.top} title={copy.top} onClick={toTop}><ArrowUp aria-hidden="true" /></button>
          </div>
        </div>
      </div>
    </footer>
  )
}
