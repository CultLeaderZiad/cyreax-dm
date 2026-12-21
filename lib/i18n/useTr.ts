"use client"
import { createElement, Fragment, useCallback, type ReactNode } from "react"
import { useLanguage } from "./LanguageContext"
import { arPhrases } from "./phrases-ar"

/**
 * Translate a source string. English is the key, so the English UI always shows the
 * source text unchanged, and Arabic looks it up in `phrases-ar`. A missing Arabic entry
 * falls back to English at runtime, and `tests/i18n-phrases.test.mts` fails the build
 * so a missing translation never ships unnoticed.
 */
export function useTr() {
  const { language } = useLanguage()
  const tr = useCallback(
    (text: string) => (language === "ar" ? arPhrases[text] ?? text : text),
    [language],
  )
  /**
   * Translate a sentence that has dynamic parts, a template with an {email} slot, filled from the values object.
   * Word order differs between English and Arabic, so the whole sentence is one phrase and the
   * `{name}` slots are filled after translating.
   */
  const trf = useCallback(
    (template: string, values: Record<string, ReactNode>): ReactNode[] =>
      tr(template)
        .split(/(\{\w+\})/)
        .map((part, i) => {
          const m = part.match(/^\{(\w+)\}$/)
          return createElement(Fragment, { key: i }, m && m[1] in values ? values[m[1]] : part)
        }),
    [tr],
  )
  return { tr, trf, language }
}
