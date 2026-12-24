"use client"

import { saveCookieChoice, useCookieChoice } from "@/lib/cookie-choice"
import { useTr } from "@/lib/i18n/useTr"

/** Shows the saved cookie choice on the policy page and lets the visitor change it. */
export function CookieChoiceControl() {
  const { tr } = useTr()
  const choice = useCookieChoice()
  if (choice !== "accepted" && choice !== "rejected") return null
  const next = choice === "accepted" ? "rejected" : "accepted"
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-4 text-sm text-neutral-300">
      <span role="status">{choice === "accepted" ? tr("Anonymous visit counts are on for this browser.") : tr("Anonymous visit counts are off for this browser.")}</span>
      <button type="button" onClick={() => saveCookieChoice(next)} className="min-h-11 rounded-lg border border-white/10 px-4 font-medium text-white hover:bg-white/10 cursor-pointer">
        {choice === "accepted" ? tr("Turn off") : tr("Turn on")}
      </button>
    </div>
  )
}
