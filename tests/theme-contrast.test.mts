/** Text tokens must stay readable (WCAG AA, 4.5:1) on every surface, in every theme. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const css = { app: readFileSync("app/globals.css", "utf8"), shop: readFileSync("app/shop.css", "utf8") }

/** Hex tokens from every block whose selector matches, later blocks winning. */
function tokens(source: string, selector: RegExp) {
  const found: Record<string, string> = {}
  for (const [, head, body] of source.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.test(head.split(";").pop()!.trim())) continue // drops @import and @custom-variant lines
    for (const [, name, hex] of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) found[name] = hex
  }
  return found
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const light = tokens(css.app, /^:root:not\(\.dark\):not\(\.gold\)$/)
const dark = tokens(css.app, /^\.dark,\s*\.gold$/)
const themes = {
  light,
  dark,
  gold: { ...dark, ...tokens(css.app, /^\.gold$/) },
  "public light": { ...light, ...tokens(css.shop, /^:root:root:root:has\(\.shop-ground\)$/) },
  "public dark": { ...dark, ...tokens(css.shop, /^:root:root:root:is\(\.dark, \.gold\):has\(\.shop-ground\)$/) },
}

for (const [name, theme] of Object.entries(themes)) {
  test(`text is readable on every surface: ${name}`, () => {
    for (const text of ["t1", "t2", "t3", "t4", "gold", "green", "red", "amber", "blue"]) {
      for (const surface of ["bg", "s1", "s2", "s3"]) {
        assert.ok(theme[text] && theme[surface], `${name}: --${text} or --${surface} is missing`)
        const ratio = contrast(theme[text], theme[surface])
        assert.ok(ratio >= 4.5, `${name}: --${text} on --${surface} is ${ratio.toFixed(2)}:1`)
      }
    }
  })
}
