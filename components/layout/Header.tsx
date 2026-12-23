"use client"

import { type CSSProperties, type MouseEvent } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import PillNav, { type PillNavItem } from "@/components/react-bits/PillNav"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { useTr } from "@/lib/i18n/useTr"
import { BRAND } from "@/lib/brand"

export interface HeaderProps {
  activeHref?: string
  className?: string
}

/** Space the sticky nav takes when scrolling to a section. */
const NAV_OFFSET = 80

const SHOP_COLORS = {
  "--pn-surface": "var(--shop-nav)",
  "--pn-solid": "var(--shop-nav)",
  "--pn-blur": "none",
  "--pn-tile": "var(--shop-nav-tile)",
  "--pn-tile-rim": "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
  "--pn-pill": "#ffffff",
  "--pn-pill-ink": "#28130d",
} as CSSProperties

export function Header({ activeHref = "/", className = "" }: HeaderProps) {
  const { language, setLanguage, t } = useLanguage()
  const { tr } = useTr()
  const pathname = usePathname()
  const nextLanguage = language === "en" ? "ar" : "en"

  const items: PillNavItem[] = [
    { label: t.features, href: "/#features" },
    { label: t.howItWorks, href: "/#how" },
    { label: t.pricing, href: "/pricing" },
    { label: t.updates, href: "/updates" },
    { label: t.faq, href: "/faq" },
  ]

  // On the landing page itself, section links scroll instead of navigating.
  const scrollToSection = (item: PillNavItem, _index: number, event: MouseEvent<HTMLElement>) => {
    if (pathname !== "/" || !item.href?.startsWith("/#")) return
    const section = document.getElementById(item.href.slice(2))
    if (!section) return
    event.preventDefault()
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.scrollTo({
      top: section.getBoundingClientRect().top + window.scrollY - NAV_OFFSET,
      behavior: reduce ? "auto" : "smooth",
    })
  }

  return (
    <header className={`sticky top-3 sm:top-4 z-50 w-full px-3 sm:px-4 pointer-events-none ${className}`}>
      <div className="mx-auto flex w-full max-w-5xl justify-center">
        <PillNav
          className="pointer-events-auto"
          logo={BRAND.logo.mark}
          logoAlt={BRAND.name}
          logoHref="/"
          items={items}
          activeHref={activeHref}
          onItemClick={scrollToSection}
          linkComponent={Link}
          theme="dark"
          style={SHOP_COLORS}
          itemStyle="pill"
          hoverEffect="fill"
          indicator="dot"
          ariaLabel={tr("Primary")}
          openMenuLabel={tr("Open menu")}
          closeMenuLabel={tr("Close menu")}
          actions={
            <>
              <Link href="/signup" className="pill-nav__cta">
                {t.startBuild}
              </Link>
              <button
                type="button"
                className="pill-nav__lang"
                lang={nextLanguage}
                aria-label={nextLanguage === "ar" ? "العربية" : "English"}
                onClick={() => setLanguage(nextLanguage)}
              >
                {nextLanguage.toUpperCase()}
              </button>
            </>
          }
        />
      </div>
    </header>
  )
}

export default Header
