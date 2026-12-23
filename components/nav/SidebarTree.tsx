"use client"

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { NAV, type NavItem, filterNavByRole } from "@/lib/nav/config"
import { BrandLogo } from "@/components/ui/BrandLogo"
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher"
import { AccountMenu } from "./AccountMenu"
import { NotificationDropdown } from "./NotificationDropdown"
import { OnboardingNavBadge } from "./OnboardingNavBadge"
import { useWorkspaceUsage } from "@/hooks/use-workspace-usage"
import { useUnreadConversations } from "@/hooks/use-unread-conversations"
import { OPEN_SEARCH_EVENT } from "@/components/ui/CommandPalette"
import { ChevronRight, MoreHorizontal, PanelLeftClose, Search } from "lucide-react"
import { useTr } from "@/lib/i18n/useTr"

export interface SidebarTreeProps {
  className?: string
  username?: string
  profilePic?: string | null
  email?: string | null
  userRole?: string | null
  plan?: string | null
  isDrawer?: boolean
  onLogout?: () => void
  onNavigate?: () => void
  /** Shrinks the navigation to the icon rail. */
  onCollapse?: () => void
}

export function SidebarTree({
  className,
  username = "Workspace owner",
  profilePic,
  email,
  userRole,
  plan,
  isDrawer = false,
  onLogout,
  onNavigate,
  onCollapse,
}: SidebarTreeProps) {
  const { tr, trf } = useTr()
  const pathname = usePathname()
  const router = useRouter()
  const { usage } = useWorkspaceUsage()
  const unread = useUnreadConversations()
  const items = useMemo(() => filterNavByRole(NAV, userRole), [userRole])

  // The parent that owns the current route. Derived from the URL so the server
  // and the first client render agree (no hydration flash).
  const activeParentId = useMemo(() => {
    if (!pathname) return null
    const hit = items.find((item) =>
      item.children?.some((child) => {
        const href = child.href?.split("?")[0]
        return href && (pathname === href || pathname.startsWith(href + "/"))
      })
    )
    return hit?.id ?? null
  }, [items, pathname])

  // Which parent is expanded. Starts from the route; the remembered choice is
  // applied after mount only.
  const [expandedId, setExpandedId] = useState<string | null>(activeParentId ?? "automations")

  const remember = (id: string | null) => {
    try {
      if (id) localStorage.setItem("cyreax_nav_open_parent", id)
      else localStorage.removeItem("cyreax_nav_open_parent")
    } catch {}
  }

  useEffect(() => {
    if (activeParentId) return
    try {
      const saved = localStorage.getItem("cyreax_nav_open_parent")
      if (saved) setExpandedId(saved)
    } catch {}
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Open the section of the page you navigate to, once per navigation, so the
  // user can still collapse it afterwards.
  useEffect(() => {
    if (activeParentId) {
      setExpandedId(activeParentId)
      remember(activeParentId)
    }
  }, [activeParentId])

  const toggleExpand = useCallback((id: string) => {
    setExpandedId((prev) => {
      const next = prev === id ? null : id
      remember(next)
      return next
    })
  }, [])

  // Parents with their own page: open + go there. Parents without one
  // (Admin): just toggle. Previously this opened and then toggled shut in the
  // same click, so Admin flashed and never opened.
  const handleParentClick = useCallback(
    (item: NavItem) => {
      if (!item.href) {
        toggleExpand(item.id)
        return
      }
      setExpandedId(item.id)
      remember(item.id)
      onNavigate?.()
      if (pathname !== item.href) router.push(item.href)
    },
    [onNavigate, pathname, router, toggleExpand]
  )

  // Keyboard navigation for tree (ARIA compliant)
  const treeRef = useRef<HTMLDivElement>(null)
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const focusable = treeRef.current?.querySelectorAll<HTMLElement>(
        '[data-nav-row]'
      )
      if (!focusable || focusable.length === 0) return
      const arr = Array.from(focusable)
      const currentIndex = arr.indexOf(document.activeElement as HTMLElement)

      if (e.key === "ArrowDown") {
        e.preventDefault()
        const nextIndex = currentIndex < arr.length - 1 ? currentIndex + 1 : 0
        arr[nextIndex]?.focus()
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : arr.length - 1
        arr[prevIndex]?.focus()
      } else if (e.key === "ArrowRight") {
        const active = document.activeElement
        const parentId = active?.getAttribute("data-parent-id")
        if (parentId && expandedId !== parentId) {
          e.preventDefault()
          toggleExpand(parentId)
        }
      } else if (e.key === "ArrowLeft") {
        const active = document.activeElement
        const parentId = active?.getAttribute("data-parent-id")
        if (parentId && expandedId === parentId) {
          e.preventDefault()
          toggleExpand(parentId)
        }
      } else if (e.key === "Home") {
        e.preventDefault()
        arr[0]?.focus()
      } else if (e.key === "End") {
        e.preventDefault()
        arr[arr.length - 1]?.focus()
      }
    },
    [expandedId, toggleExpand]
  )

  // Real plan usage calculations from single source of truth
  const usedReplies = usage?.used?.aiReplies ?? 0
  const maxReplies = usage?.limits?.aiReplies ?? 0
  const usagePercent = Math.min(Math.round((usedReplies / Math.max(maxReplies, 1)) * 100), 100)
  const planLabel = usage?.plan?.name || (plan ? plan.toUpperCase() : null)
  const workspaceTitle = usage?.workspace?.name || "Workspace"

  const parentHeight = isDrawer ? "h-[44px]" : "h-[36px]"
  const childHeight = isDrawer ? "h-[40px]" : "h-[32px]"
  const focusRing = "outline-none focus-visible:outline-2 focus-visible:outline-[var(--gold2)] focus-visible:-outline-offset-1"

  return (
    <aside
      className={cn(
        "flex flex-col h-full select-none text-[var(--t1)]",
        isDrawer ? "w-full bg-[var(--s1)]" : "w-[248px] bg-[var(--frame)]",
        className
      )}
    >
      <div className="shrink-0 space-y-2 p-3">
        <div className="flex h-9 items-center justify-between ps-1.5">
          <Link href="/dashboard" onClick={onNavigate} className={cn("flex items-center gap-2.5 rounded-[8px]", focusRing)}>
            <BrandLogo variant="mark" size="sm" />
            <span className="font-display text-[15px] font-semibold tracking-tight">{tr("CYREAX DM")}</span>
          </Link>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              aria-label={tr("Collapse navigation")}
              title={tr("Collapse navigation")}
              className={cn("grid size-8 place-items-center rounded-[8px] text-[var(--t3)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--t1)] cursor-pointer", focusRing)}
            >
              <PanelLeftClose className="size-4 rtl:-scale-x-100" />
            </button>
          )}
        </div>
        <WorkspaceSwitcher className="" />
        {!isDrawer && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
            className={cn("flex h-9 w-full items-center gap-2.5 rounded-[10px] border border-[var(--line)] ps-3 pe-2 text-[13px] text-[var(--t3)] transition-colors hover:border-[var(--line2)] hover:bg-[var(--s1)] hover:text-[var(--t1)] cursor-pointer", focusRing)}
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 text-start">{tr("Search")}</span>
            <kbd className="rounded-[4px] border border-[var(--line2)] px-1.5 text-[12px] leading-5 text-[var(--t3)]" dir="ltr">Ctrl K</kbd>
          </button>
        )}
      </div>

      <nav aria-label={tr("Main")} ref={treeRef} onKeyDown={handleKeyDown} className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {items.map((item) => {
          const hasChildren = Boolean(item.children?.length)
          const isOpen = expandedId === item.id
          const Icon = item.icon
          const isDirectActive = item.href ? pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href + "/")) : false
          const isActive = isDirectActive || activeParentId === item.id
          const row = cn(
            "flex w-full min-w-0 items-center gap-2.5 rounded-[10px] ps-3 pe-2 text-start text-[14px] transition-colors cursor-pointer",
            parentHeight,
            focusRing,
            isActive
              ? "surface bg-[var(--s1)] dark:bg-[var(--s2)] font-medium text-[var(--t1)]"
              : "text-[var(--t2)] hover:bg-[var(--s2)] hover:text-[var(--t1)]"
          )
          const label = (
            <>
              {Icon && <Icon className={cn("size-[18px] shrink-0", isActive ? "text-[var(--gold)]" : "text-[var(--t3)]")} />}
              <span className="flex-1 truncate">{tr(item.label)}</span>
              {item.badge === "unread" && unread > 0 && (
                <span className="rounded-full bg-[var(--gold)] px-1.5 text-[12px] font-semibold leading-5 tabular-nums text-[var(--bg)]">
                  {unread > 99 ? "99+" : unread}
                  <span className="sr-only"> {tr("unread")}</span>
                </span>
              )}
            </>
          )

          return (
            <div key={item.id} className={cn(item.id === "billing" && "mt-3 border-t border-[var(--line)] pt-3")}>
              {hasChildren ? (
                <div className="relative">
                  <button
                    type="button"
                    data-nav-row
                    data-parent-id={item.id}
                    onClick={() => handleParentClick(item)}
                    aria-expanded={isOpen}
                    aria-controls={`sub-${item.id}`}
                    className={cn(row, "pe-9")}
                  >
                    {label}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={`${isOpen ? tr("Collapse") : tr("Expand")} ${tr(item.label)}`}
                    onClick={() => toggleExpand(item.id)}
                    className="absolute end-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-[6px] text-[var(--t3)] transition-colors hover:bg-[var(--s3)] hover:text-[var(--t1)] cursor-pointer"
                  >
                    <ChevronRight className={cn("size-3.5 transition-transform duration-150", isOpen ? "rotate-90" : "rtl:rotate-180")} />
                  </button>
                </div>
              ) : (
                <Link href={item.href || "#"} data-nav-row onClick={onNavigate} aria-current={isDirectActive ? "page" : undefined} className={row}>
                  {label}
                </Link>
              )}

              {hasChildren && isOpen && (
                <div id={`sub-${item.id}`} role="group" aria-label={tr(item.label)} className="motion-fade-in ms-[20px] space-y-0.5 border-s border-[var(--line)] py-1 ps-2">
                  {item.children!.map((child) => {
                    // A child is active on its own path or below it, unless a sibling is a closer match
                    // (so "Users" at /dashboard/admin is not lit on /dashboard/admin/plans).
                    const closerSibling = item.children!.some(
                      (other) =>
                        other.href &&
                        child.href &&
                        other.href !== child.href &&
                        other.href.length > child.href.length &&
                        (pathname === other.href || pathname.startsWith(other.href + "/")),
                    )
                    const isChildActive =
                      child.href && !closerSibling && (pathname === child.href || pathname.startsWith(child.href + "/"))

                    return (
                      <Link
                        key={child.id}
                        href={child.href || "#"}
                        data-nav-row
                        onClick={onNavigate}
                        aria-current={isChildActive ? "page" : undefined}
                        className={cn(
                          "flex w-full items-center justify-between rounded-[8px] ps-3 pe-2 text-[13px] transition-colors",
                          childHeight,
                          focusRing,
                          isChildActive
                            ? "font-medium text-[var(--gold)]"
                            : "text-[var(--t3)] hover:bg-[var(--s2)] hover:text-[var(--t1)]"
                        )}
                      >
                        <span className="truncate">{tr(child.label)}</span>
                        {child.id === "onboarding" && <OnboardingNavBadge />}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      <div className="shrink-0 space-y-2 p-3">
        {/* Only real numbers: hidden until usage loads, or when the plan is unlimited. */}
        {maxReplies > 0 && (
          <Link href="/dashboard/usage" onClick={onNavigate} className={cn("surface block space-y-2.5 rounded-[12px] border border-[var(--line)] bg-[var(--s1)] p-3 transition-colors hover:border-[var(--line2)]", focusRing)}>
            <span className="flex items-center justify-between text-[12px]">
              <span className="text-[var(--t3)]">{tr("AI replies")}</span>
              <span className="tabular-nums text-[var(--t2)]" dir="ltr">
                {usedReplies.toLocaleString()} / {maxReplies.toLocaleString()}
              </span>
            </span>
            <span
              className="block h-1 overflow-hidden rounded-full bg-[var(--s4)]"
              role="progressbar"
              aria-label={tr("AI replies")}
              aria-valuenow={usedReplies}
              aria-valuemin={0}
              aria-valuemax={maxReplies}
            >
              <span className="grow-x block h-full rounded-full bg-[var(--gold)]" style={{ width: `${usagePercent}%` }} />
            </span>
          </Link>
        )}

        <div className="flex items-center gap-1">
          <AccountMenu username={username} email={email} plan={planLabel} workspaceName={workspaceTitle} onLogout={onLogout}>
            <button
              type="button"
              aria-label={tr("Account options")}
              className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] p-1.5 text-start transition-colors hover:bg-[var(--s2)] cursor-pointer", focusRing)}
            >
              <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--s3)] text-[12px] font-semibold uppercase">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {profilePic ? <img src={profilePic} alt="" className="size-full object-cover" /> : username.slice(0, 2)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium leading-tight">{username}</span>
                <span className="block truncate text-[12px] leading-tight text-[var(--t3)]">
                  {planLabel ? trf("{plan} plan", { plan: planLabel }) : tr("No plan")}
                </span>
              </span>
              <MoreHorizontal className="size-4 shrink-0 text-[var(--t3)]" />
            </button>
          </AccountMenu>
          <NotificationDropdown placement={isDrawer ? "up" : "up-start"} />
        </div>
      </div>
    </aside>
  )
}
