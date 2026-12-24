"use client"

import { useSyncExternalStore } from "react"

const KEY = "cyreax-cookie-notice-dismissed"
const CHANGED = "cyreax-cookie-choice"

/** "server" until the page is running in the browser. */
export type CookieChoice = "accepted" | "rejected" | "none" | "server"

export function readCookieChoice(): CookieChoice {
  try {
    const saved = window.localStorage.getItem(KEY)
    // "true" was saved by the older notice, which only had an OK button.
    return saved === "rejected" ? "rejected" : saved ? "accepted" : "none"
  } catch {
    return "none"
  }
}

/** Pass null to forget the choice, which shows the notice again. */
export function saveCookieChoice(choice: "accepted" | "rejected" | null) {
  try {
    if (choice) window.localStorage.setItem(KEY, choice)
    else window.localStorage.removeItem(KEY)
  } catch {
    // Storage is blocked: the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(CHANGED))
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener("storage", onChange)
  }
}

export function useCookieChoice(): CookieChoice {
  return useSyncExternalStore(subscribe, readCookieChoice, () => "server")
}
