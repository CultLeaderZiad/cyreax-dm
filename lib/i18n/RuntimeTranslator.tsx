"use client"

import { useEffect } from "react"
import { useLanguage } from "./LanguageContext"
import { arPhrases } from "./phrases-ar"
import { arStatic } from "./phrases-ar-static"

/**
 * Safety net for sentences that live in data (templates, config arrays) rather than a tr() call.
 * In Arabic it replaces text that is exactly one of these long sentences. Short words are never
 * touched here, so a customer's own text (a tag, a rule name) cannot be rewritten by accident.
 */
const MAP = new Map<string, string>()
for (const [k, v] of Object.entries(arPhrases)) if (k.length >= 14 && k.includes(" ") && !k.includes("{")) MAP.set(k, v)
for (const [k, v] of Object.entries(arStatic)) MAP.set(k, v)

const ATTRS = ["placeholder", "title", "aria-label"]
const SKIP = "script,style,noscript,textarea,code,pre,[data-no-translate],[contenteditable=true]"

const originalText = new Map<Text, string>()
const originalAttr = new Map<Element, Record<string, string>>()

function translateText(node: Text) {
  const raw = node.nodeValue || ""
  const key = raw.trim()
  const ar = key && MAP.get(key)
  if (!ar) return
  if (!originalText.has(node)) originalText.set(node, raw)
  node.nodeValue = raw.replace(key, ar)
}

function translateAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a)
    const ar = v && MAP.get(v.trim())
    if (!ar) continue
    const saved = originalAttr.get(el) || {}
    if (!(a in saved)) saved[a] = v
    originalAttr.set(el, saved)
    el.setAttribute(a, ar)
  }
}

function translateTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!(root.parentElement && root.parentElement.closest(SKIP))) translateText(root as Text)
    return
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return
  const el = root as Element
  if (el.closest(SKIP)) return
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let n: Node | null
  while ((n = walker.nextNode())) {
    const parent = (n as Text).parentElement
    if (parent && !parent.closest(SKIP)) translateText(n as Text)
  }
  if (el.matches("[placeholder],[title],[aria-label]")) translateAttrs(el)
  el.querySelectorAll("[placeholder],[title],[aria-label]").forEach((e) => {
    if (!e.closest(SKIP)) translateAttrs(e)
  })
}

function restoreAll() {
  originalText.forEach((raw, node) => {
    if (node.isConnected) node.nodeValue = raw
  })
  originalText.clear()
  originalAttr.forEach((saved, el) => {
    if (!el.isConnected) return
    for (const [a, v] of Object.entries(saved)) el.setAttribute(a, v)
  })
  originalAttr.clear()
}

export function RuntimeTranslator() {
  const { language } = useLanguage()

  useEffect(() => {
    if (language !== "ar") {
      restoreAll()
      return
    }
    let frame = 0
    const pending = new Set<Node>()
    const flush = () => {
      frame = 0
      pending.forEach((n) => {
        if (n.isConnected) translateTree(n)
      })
      pending.clear()
    }
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "childList") m.addedNodes.forEach((n) => pending.add(n))
        else if (m.type === "characterData") pending.add(m.target)
        else if (m.type === "attributes" && m.target instanceof Element) pending.add(m.target)
      }
      if (!frame) frame = requestAnimationFrame(flush)
    })
    translateTree(document.body)
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ATTRS,
    })
    return () => {
      observer.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [language])

  return null
}
