"use client"

import { useEffect, type ReactNode } from "react"
import { useLanguage } from "./LanguageContext"

/** Shows one of two versions. Lets a server page (which keeps its metadata) carry both languages. */
export function ByLanguage({ en, ar }: { en: ReactNode; ar: ReactNode }) {
  const { language } = useLanguage()
  return <>{language === "ar" ? ar : en}</>
}

/** Arabic browser-tab title for pages whose metadata is English. */
export function ArabicTitle({ title }: { title: string }) {
  const { language } = useLanguage()
  useEffect(() => {
    if (language !== "ar") return
    // Next writes the English title into <head> on its own schedule, so keep ours on top while mounted.
    let english = document.title
    const apply = () => {
      if (document.title === title) return
      english = document.title
      document.title = title
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      if (document.title === title) document.title = english
    }
  }, [language, title])
  return null
}
