"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { Cookie } from "lucide-react"
import { saveCookieChoice, useCookieChoice } from "@/lib/cookie-choice"
import { useTr } from "@/lib/i18n/useTr"

export function CookieBanner() {
  const { tr } = useTr()
  const pathname = usePathname()
  const choice = useCookieChoice()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 1200)
    return () => clearTimeout(timer)
  }, [])

  // Only on public pages, never inside the dashboard.
  if (!ready || choice !== "none" || pathname?.startsWith("/dashboard")) return null

  return (
    <div
      role="region"
      aria-label={tr("Cookie notice")}
      className="fixed bottom-4 start-4 end-4 sm:end-auto sm:max-w-md z-[60] rounded-xl border border-[var(--line2,#2C2C33)] bg-[var(--s2,#151519)]/95 backdrop-blur-xl shadow-xl p-3 sm:p-4 motion-fade-in-up"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-[var(--t2,#A3A3AD)]">
          <Cookie className="w-4 h-4 text-[var(--t3,#7A7A85)] shrink-0" />
          <span>
            {tr("Essential cookies only, plus anonymous visit counts if you accept.")}{" "}
            <Link href="/cookies" className="text-[var(--t1,#EDEDEF)] underline hover:text-white">
              {tr("Cookie Policy")}
            </Link>
          </span>
        </div>
        <div className="ms-auto flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => saveCookieChoice("rejected")}
            className="min-h-10 px-4 rounded-md bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            {tr("Reject")}
          </button>
          <button
            type="button"
            onClick={() => saveCookieChoice("accepted")}
            className="min-h-10 px-4 rounded-md bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            {tr("Accept")}
          </button>
        </div>
      </div>
    </div>
  )
}

export default CookieBanner
