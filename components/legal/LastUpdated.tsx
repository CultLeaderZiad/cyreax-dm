"use client"

import { useLanguage } from "@/lib/i18n/LanguageContext"

export function LastUpdated({ on = "2026-09-30" }: { on?: string }) {
  const { language } = useLanguage()
  const ar = language === "ar"
  const date = new Date(`${on}T00:00:00Z`).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
  return (
    <p className="text-sm font-mono-ui text-neutral-500 border-b border-white/[0.08] pb-6">
      {ar ? "آخر تحديث:" : "Last updated:"} <span className="text-neutral-300">{date}</span>
    </p>
  )
}

export default LastUpdated
