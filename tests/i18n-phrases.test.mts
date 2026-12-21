import test from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { arPhrases } from "../lib/i18n/phrases-ar.ts"
import { arStatic } from "../lib/i18n/phrases-ar-static.ts"

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name)) out.push(p)
  }
  return out
}

const used = new Map<string, string>()
const CALL = /\b(?:tr|trf)\(\s*"((?:[^"\\]|\\.)*)"/g
for (const dir of ["app", "components", "lib"]) {
  for (const file of walk(dir)) {
    const src = readFileSync(file, "utf8")
    for (const m of src.matchAll(CALL)) used.set(JSON.parse(`"${m[1]}"`), file)
  }
}

// Navigation and menu labels live in config objects and are translated where they render
// with tr(item.label), so the literals themselves are checked here.
const LABEL_FILES = [
  "lib/nav/config.ts",
  "components/layout/TopBar.tsx",
  "components/nav/MobileTabBar.tsx",
  "components/nav/SlideMenu.tsx",
  "components/settings/SettingsSubNav.tsx",
  "components/mobile/MobileDrawer.tsx",
  "components/ui/CommandPalette.tsx",
]
const LABEL = /\b(?:label|title|description):\s*"([A-Za-z][^"]*)"|"\/dashboard[^"]*":\s*"([^"]+)"|^\s+"?[\w-]*"?:\s*"([A-Z][^"]+)",?\s*$/gm
for (const file of LABEL_FILES) {
  const src = readFileSync(file, "utf8")
  for (const m of src.matchAll(LABEL)) {
    const text = m[1] || m[2] || m[3]
    // Single letters are keyboard shortcuts (G I), not words.
    if (text && !/^[A-Z]( [A-Z])?$/.test(text) && !used.has(text)) used.set(text, file)
  }
}

const slots = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join(",")

test("every phrase passed to tr() has an Arabic translation", () => {
  const missing = [...used].filter(([p]) => !arPhrases[p]).map(([p, f]) => `${f}: ${p}`)
  assert.deepEqual(missing, [], `Add these to lib/i18n/phrases-ar.ts:\n${missing.join("\n")}`)
})

test("Arabic keeps the same {slots} as the English sentence", () => {
  const bad = Object.entries(arPhrases).filter(([en, ar]) => slots(en) !== slots(ar)).map(([en]) => en)
  assert.deepEqual(bad, [])
})

test("the Arabic dictionary has no stale or empty entries", () => {
  const stale = Object.keys(arPhrases).filter((p) => !used.has(p))
  assert.deepEqual(stale, [], `Unused Arabic entries, remove them:\n${stale.join("\n")}`)
  assert.deepEqual(Object.entries(arPhrases).filter(([, v]) => !v.trim()), [])
})

test("runtime-only sentences are long, complete and translated", () => {
  const short = Object.keys(arStatic).filter((k) => k.length < 14 || !k.includes(" "))
  assert.deepEqual(short, [], "Short words must use tr() in code so customer text is never rewritten")
  assert.deepEqual(Object.entries(arStatic).filter(([, v]) => !v.trim()), [])
  assert.deepEqual(Object.keys(arStatic).filter((k) => k.includes("{")), [], "Use trf() for sentences with slots")
})
