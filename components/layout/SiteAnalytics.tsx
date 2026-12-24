"use client"

import { Analytics } from "@vercel/analytics/next"
import { readCookieChoice, useCookieChoice } from "@/lib/cookie-choice"

/** Anonymous visit counts. Loads only after the visitor accepts, and stops as soon as they turn it off. */
export function SiteAnalytics() {
  const choice = useCookieChoice()
  if (choice !== "accepted") return null
  return <Analytics beforeSend={(event) => (readCookieChoice() === "accepted" ? event : null)} />
}
