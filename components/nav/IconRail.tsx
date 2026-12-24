"use client"

import { UserPhoto } from "@/components/nav/UserPhoto"
import React, { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import * as Tooltip from "@radix-ui/react-tooltip"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import { cn } from "@/lib/utils"
import { NAV, type NavItem, filterNavByRole } from "@/lib/nav/config"
import { BrandLogo } from "@/components/ui/BrandLogo"
import { AccountMenu } from "./AccountMenu"
import { NotificationDropdown } from "./NotificationDropdown"
import { useTr } from "@/lib/i18n/useTr"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { useUnreadConversations } from "@/hooks/use-unread-conversations"
import { OPEN_SEARCH_EVENT } from "@/components/ui/CommandPalette"
import { PanelLeftOpen, Search } from "lucide-react"

export interface IconRailProps {
  className?: string
  username?: string
  email?: string | null
  userRole?: string | null
  plan?: string | null
  onLogout?: () => void
  /** Opens the full navigation (desktop only). */
  onExpand?: () => void
}

const railButton =
  "grid size-9 place-items-center rounded-[10px] text-[var(--t3)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--t1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--gold2)]"

export function IconRail({
  className,
  username = "Workspace owner",
  email,
  userRole,
  plan,
  onLogout,
  onExpand,
}: IconRailProps) {
  const { tr } = useTr()
  const pathname = usePathname()
  const { language } = useLanguage()
  const side = language === "ar" ? "left" : "right"
  const unread = useUnreadConversations()
  const items = filterNavByRole(NAV, userRole)

  return (
    <Tooltip.Provider delayDuration={200}>
      <aside
        className={cn(
          "w-[64px] min-w-[64px] max-w-[64px] h-full bg-[var(--frame)] flex flex-col items-center justify-between gap-2 py-3 select-none text-[var(--t1)]",
          className
        )}
      >
        {/* Top: Logo */}
        <div className="flex min-h-0 flex-col items-center gap-2">
          <Link
            href="/dashboard"
            aria-label={tr("CYREAX DM Overview")}
            className="size-10 rounded-[10px] flex items-center justify-center hover:bg-[var(--s2)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--gold2)]"
          >
            <BrandLogo variant="mark" size="sm" />
          </Link>

          {/* Navigation Icon Buttons */}
          <nav aria-label={tr("Main navigation rail")} className="flex min-h-0 flex-col items-center gap-1 overflow-y-auto scrollbar-none">
            {items.map((item) => {
              const hasChildren = item.children && item.children.length > 0
              const Icon = item.icon
              if (!Icon) return null

              const isDirectActive = item.href ? pathname === item.href : false
              const isChildActive = hasChildren
                ? item.children!.some(
                    (child) =>
                      child.href &&
                      (pathname === child.href || pathname.startsWith(child.href + "/"))
                  )
                : false
              const isActive = isDirectActive || isChildActive

              if (hasChildren) {
                return (
                  <DropdownMenu.Root key={item.id}>
                    <Tooltip.Root>
                      <Tooltip.Trigger asChild>
                        <DropdownMenu.Trigger asChild>
                          <button
                            type="button"
                            aria-label={tr(item.label)}
                            className={cn(
                              "relative size-[44px] shrink-0 rounded-[10px] flex items-center justify-center transition-colors cursor-pointer",
                              isActive
                                ? "bg-[var(--goldbg)] text-[var(--gold)]"
                                : "text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s2)]",
                              "focus-visible:outline-2 focus-visible:outline-[var(--gold2)] focus-visible:outline-offset-1"
                            )}
                          >
                            {/* Gold Bar at left/start edge */}
                            {isActive && (
                              <div
                                className="absolute start-0 top-[12px] w-[2px] h-[20px] bg-[var(--gold)] rounded-e-full"
                                aria-hidden="true"
                              />
                            )}
                            <Icon className="size-5 shrink-0" />
                          </button>
                        </DropdownMenu.Trigger>
                      </Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Content
                          side={side}
                          sideOffset={10}
                          className="z-50 px-2.5 py-1 rounded-[6px] bg-[var(--s1)] border border-[var(--line)] text-[12px] font-medium text-[var(--t1)] shadow-lg animate-in fade-in-0 zoom-in-95"
                        >
                          {tr(item.label)}
                        </Tooltip.Content>
                      </Tooltip.Portal>
                    </Tooltip.Root>

                    {/* Flyout for Children */}
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content
                        side={side}
                        sideOffset={10}
                        align="start"
                        className="z-50 w-[200px] bg-[var(--s1)] border border-[var(--line)] rounded-[12px] p-2 shadow-[var(--shadow-pop)] text-[var(--t1)] select-none focus:outline-none animate-in fade-in-50 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-120"
                      >
                        <div className="px-3 py-1.5 text-[12px] font-semibold text-[var(--t3)]">
                          {tr(item.label)}
                        </div>
                        <div className="space-y-0.5">
                          {item.children!.map((child) => {
                            const isChildRowActive =
                              child.href &&
                              (pathname === child.href || pathname.startsWith(child.href + "/"))

                            return (
                              <DropdownMenu.Item key={child.id} asChild>
                                <Link
                                  href={child.href || "#"}
                                  className={cn(
                                    "relative h-[36px] rounded-[10px] px-3 flex items-center text-[12.5px] transition-colors cursor-pointer",
                                    isChildRowActive
                                      ? "text-[var(--gold)] font-semibold bg-[var(--s3)]"
                                      : "text-[var(--t2)] hover:text-[var(--t1)] hover:bg-[var(--s2)]",
                                    "focus:outline-none focus:bg-[var(--s3)]"
                                  )}
                                >
                                  {/* Gold bar on active child */}
                                  {isChildRowActive && (
                                    <div
                                      className="absolute start-1 top-[8px] w-[2px] h-[20px] bg-[var(--gold)] rounded-full"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className={cn(isChildRowActive && "ps-2")}>
                                    {tr(child.label)}
                                  </span>
                                </Link>
                              </DropdownMenu.Item>
                            )
                          })}
                        </div>
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>
                )
              }

              return (
                <Tooltip.Root key={item.id}>
                  <Tooltip.Trigger asChild>
                    <Link
                      href={item.href || "#"}
                      aria-label={tr(item.label)}
                      className={cn(
                        "relative size-[44px] shrink-0 rounded-[10px] flex items-center justify-center transition-colors cursor-pointer",
                        isActive
                          ? "bg-[var(--goldbg)] text-[var(--gold)]"
                          : "text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s2)]",
                        "focus-visible:outline-2 focus-visible:outline-[var(--gold2)] focus-visible:outline-offset-1"
                      )}
                    >
                      {isActive && (
                        <div
                          className="absolute start-0 top-[12px] w-[2px] h-[20px] bg-[var(--gold)] rounded-e-full"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="size-5 shrink-0" />
                      {item.badge === "unread" && unread > 0 && (
                        <span className="absolute end-1 top-1 min-w-4 rounded-full bg-[var(--gold)] px-1 text-center text-[12px] font-semibold leading-4 tabular-nums text-[var(--bg)]">
                          {unread > 99 ? "99+" : unread}
                          <span className="sr-only"> {tr("unread")}</span>
                        </span>
                      )}
                    </Link>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side={side}
                      sideOffset={10}
                      className="z-50 px-2.5 py-1 rounded-[6px] bg-[var(--s1)] border border-[var(--line)] text-[12px] font-medium text-[var(--t1)] shadow-lg animate-in fade-in-0 zoom-in-95"
                    >
                      {tr(item.label)}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              )
            })}
          </nav>
        </div>

        {/* Bottom: User Avatar with AccountMenu */}
        <div className="flex shrink-0 flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
            aria-label={tr("Search")}
            title={`${tr("Search")} (Ctrl K)`}
            className={railButton}
          >
            <Search className="size-[18px]" />
          </button>
          <NotificationDropdown placement="side" />
          {onExpand && (
            <button type="button" onClick={onExpand} aria-label={tr("Expand navigation")} title={tr("Expand navigation")} className={cn(railButton, "hidden xl:grid")}>
              <PanelLeftOpen className="size-[18px] rtl:-scale-x-100" />
            </button>
          )}
          <AccountMenu
            username={username}
            email={email}
            plan={plan}
            onLogout={onLogout}
          >
            <button
              type="button"
              aria-label={tr("User account options")}
              className="size-10 rounded-full bg-[var(--s3)] border border-[var(--line2)] hover:border-[var(--line3)] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--gold2)]"
            >
              <UserPhoto>
                <span className="text-[12px] font-semibold text-[var(--t1)] uppercase">
                  {username ? username.slice(0, 2) : "WO"}
                </span>
              </UserPhoto>
            </button>
          </AccountMenu>
        </div>
      </aside>
    </Tooltip.Provider>
  )
}
