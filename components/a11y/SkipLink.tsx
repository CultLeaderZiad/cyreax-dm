"use client"

import { useTr } from "@/lib/i18n/useTr"

export function SkipLink() {
  const { tr } = useTr()
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black focus:shadow-xl focus:outline focus:outline-2 focus:outline-white/40"
    >
      {tr("Skip to content")}
    </a>
  )
}

export default SkipLink
