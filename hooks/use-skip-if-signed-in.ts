"use client"

import { useEffect } from "react"
import { checkoutNext, trialNext } from "@/lib/auth-redirect"

/**
 * Someone who is already signed in does not need the login or sign-up form.
 * `/api/auth/me` answers from the account itself, so this cannot loop with the
 * dashboard's own "not signed in" redirect.
 */
export function useSkipIfSignedIn(target: string | null) {
  useEffect(() => {
    let live = true
    fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((me) => {
        if (!live || !me?.authenticated) return
        const q = new URLSearchParams(window.location.search)
        const plan = q.get("trial") === "1" ? trialNext(q.get("plan_id")) : checkoutNext(q.get("plan_id"), q.get("cycle"))
        window.location.replace(target || plan || "/dashboard")
      })
      .catch(() => {})
    return () => { live = false }
  }, [target])
}
