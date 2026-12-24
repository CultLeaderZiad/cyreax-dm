"use client"

import { useLanguage } from "@/lib/i18n/LanguageContext"

const UPDATED = new Date(Date.UTC(2026, 8, 30))

export function LastUpdated() {
  const { language } = useLanguage()
  const ar = language === "ar"
  const date = UPDATED.toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  return (
    <p className="text-sm font-mono-ui text-neutral-500 border-b border-white/[0.08] pb-6">
      {ar ? "آخر تحديث:" : "Last updated:"} <span className="text-neutral-300">{date}</span>
    </p>
  )
}

export default LastUpdated
