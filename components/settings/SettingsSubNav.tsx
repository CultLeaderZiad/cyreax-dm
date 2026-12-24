"use client"

import React, { useEffect, useRef } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { useInstagramSession } from "@/hooks/use-instagram-session"
import { useTr } from "@/lib/i18n/useTr"

interface SubNavItem {
  adminOnly?: boolean
  id: string
  label: string
  href: string
}

interface SubNavGroup {
  adminOnly?: boolean
  title: string
  items: SubNavItem[]
}

const navGroups: SubNavGroup[] = [
  {
    title: "ACCOUNT",
    items: [
      { id: "profile", label: "Profile", href: "/dashboard/settings/profile" },
      { id: "notifications", label: "Notifications", href: "/dashboard/settings/notifications" },
      { id: "security", label: "Security", href: "/dashboard/settings/security" },
    ],
  },
  {
    title: "AGENCY",
    items: [
      { id: "team", label: "Team & roles", href: "/dashboard/settings/team" },
      { id: "white-label", label: "White-label", href: "/dashboard/settings/white-label" },
      { id: "client-portal", label: "Client portal", href: "/dashboard/settings/client-portal" },
      { id: "workspaces", label: "Client workspaces", href: "/dashboard/settings/workspaces" },
    ],
  },
  {
    adminOnly: true,
    title: "PLATFORM",
    items: [{ id: "announcements", label: "Announcements", href: "/dashboard/settings/announcements" }],
  },
  {
    title: "DEVELOPERS",
    items: [
      { id: "api-keys", label: "API keys", href: "/dashboard/settings/api-keys" },
      { id: "webhooks", label: "Webhooks", href: "/dashboard/settings/webhooks" },
      { id: "audit-log", label: "Audit log", href: "/dashboard/settings/audit-log", adminOnly: true },
    ],
  },
]

export function SettingsSubNav() {
  const { tr } = useTr()
  const pathname = usePathname()
  const { role } = useInstagramSession()

  // On a phone the sections are one sideways row: keep the open one in view.
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    row.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" })
  }, [pathname])

  // Determine current active section
  const currentSection = pathname === "/dashboard/settings"
    ? "team"
    : pathname.replace("/dashboard/settings/", "")

  return (
    <nav
      ref={row}
      aria-label={tr("Settings")}
      className="flex w-full shrink-0 select-none gap-1.5 overflow-x-auto border-b border-[var(--line)] px-3 py-2.5 [scrollbar-width:none] md:block md:w-[210px] md:space-y-5 md:overflow-y-auto md:border-b-0 md:border-e md:py-5"
    >
      {navGroups.filter((group) => !group.adminOnly || role === "admin").map((group) => (
        <div key={tr(group.title)} className="contents md:block md:space-y-1">
          <span className="hidden px-2.5 text-[12px] md:block text-[var(--t3)] font-medium lowercase first-letter:uppercase">
            {tr(group.title)}
          </span>
          <div className="contents md:block md:space-y-0.5 md:pt-0.5">
            {group.items.filter((item) => !item.adminOnly || role === "admin").map((item) => {
              const isActive =
                currentSection === item.id ||
                pathname === item.href ||
                (item.id === "team" && pathname === "/dashboard/settings")

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "h-10 shrink-0 whitespace-nowrap px-3.5 rounded-full md:h-[32px] md:px-2.5 md:rounded-[6px] flex items-center text-[12.5px] font-medium transition-colors cursor-pointer",
                    isActive
                      ? "bg-[var(--s3)] text-[var(--t1)] font-semibold"
                      : "text-[var(--t2)] hover:text-[var(--t1)] hover:bg-[var(--s2)]"
                  )}
                >
                  {tr(item.label)}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )
}
