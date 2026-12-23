"use client"

import Link from "next/link"
import { BRAND } from "@/lib/brand"
import { useLanguage } from "@/lib/i18n/LanguageContext"

const LINKS = {
  en: { pricing: "Pricing", faq: "FAQ", updates: "Updates", terms: "Terms", privacy: "Privacy", refund: "Refunds", deletion: "Data deletion", cookies: "Cookies", accessibility: "Accessibility" },
  ar: { pricing: "الأسعار", faq: "الأسئلة الشائعة", updates: "التحديثات", terms: "الشروط", privacy: "الخصوصية", refund: "الاسترداد", deletion: "حذف البيانات", cookies: "الكوكيز", accessibility: "إمكانية الوصول" },
}

export function Footer() {
  const { language } = useLanguage()
  const links = language === "ar" ? LINKS.ar : LINKS.en
  const { socials, emails } = BRAND

  return (
    <footer className="shop-footer">
      <div>
        <Link href="/pricing">{links.pricing}</Link>
        <Link href="/faq">{links.faq}</Link>
        <Link href="/updates">{links.updates}</Link>
        <Link href="/terms">{links.terms}</Link>
        <Link href="/privacy">{links.privacy}</Link>
        <Link href="/refund">{links.refund}</Link>
        <Link href="/data-deletion">{links.deletion}</Link>
        <Link href="/cookies">{links.cookies}</Link>
        <Link href="/accessibility">{links.accessibility}</Link>
        {socials.github && <a href={socials.github} target="_blank" rel="noopener noreferrer">GitHub</a>}
        {socials.linkedin && <a href={socials.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>}
        {socials.telegram && <a href={socials.telegram} target="_blank" rel="noopener noreferrer">Telegram</a>}
        {emails.support && <a href={`mailto:${emails.support}`} dir="ltr">{emails.support}</a>}
        <span>© 2026 {BRAND.name}</span>
      </div>
    </footer>
  )
}
