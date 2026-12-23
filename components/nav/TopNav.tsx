"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import { ChevronDown, CreditCard, LifeBuoy, SlidersHorizontal, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { NAV, filterNavByRole, type NavItem } from "@/lib/nav/config"
import { BrandLogo } from "@/components/ui/BrandLogo"
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher"
import { AccountMenu } from "./AccountMenu"
import { NotificationDropdown } from "./NotificationDropdown"
import { useTr } from "@/lib/i18n/useTr"

interface TopNavProps {
  username: string
  profilePic?: string | null
  email?: string | null
  userRole?: string | null
  plan?: string | null
  onLogout?: () => void
}

/** These sit as icons on the far side so the main row stays short. */
const ICON_ITEMS: Record<string, LucideIcon> = { billing: CreditCard, support: LifeBuoy, settings: SlidersHorizontal }

const within = (pathname: string, href?: string) => {
  const path = href?.split("?")[0]
  if (!path) return false
  return path === "/dashboard" ? pathname === path : pathname === path || pathname.startsWith(path + "/")
}

const isActive = (pathname: string, item: NavItem) =>
  within(pathname, item.href) || Boolean(item.children?.some((child) => within(pathname, child.href)))

const focus = "outline-none focus-visible:outline-2 focus-visible:outline-[var(--gold2)]"

function Menu({ item, children }: { item: NavItem; children: React.ReactNode }) {
  const { tr } = useTr()
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={8} className="z-50 min-w-[200px] rounded-[16px] border border-[var(--line2)] bg-[var(--s1)] p-1.5 text-[var(--t1)] shadow-lg">
          {item.children!.map((child) => (
            <DropdownMenu.Item key={child.id} asChild>
              <Link href={child.href || "#"} className="block rounded-[10px] px-3 py-2 text-[14px] outline-none data-[highlighted]:bg-[var(--s3)]">
                {tr(child.label)}
              </Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export function TopNav({ username, profilePic, email, userRole, plan, onLogout }: TopNavProps) {
  const { tr } = useTr()
  const pathname = usePathname() || ""
  const items = filterNavByRole(NAV, userRole)

  return (
    <header className="hidden lg:flex h-[68px] items-center gap-3 px-6 sticky top-0 z-40 bg-[var(--bg)] select-none">
      <Link href="/dashboard" className={cn("flex items-center gap-2 shrink-0 rounded-[8px]", focus)}>
        <BrandLogo variant="mark" size="sm" />
        <span className="hidden xl:inline text-[15px] font-semibold text-[var(--t1)]">{tr("CYREAX DM")}</span>
      </Link>

      <nav aria-label={tr("Main")} className="flex flex-1 min-w-0 items-center gap-0.5 overflow-x-auto scrollbar-none">
        {items.filter((item) => !ICON_ITEMS[item.id]).map((item) => {
          const active = isActive(pathname, item)
          const pill = cn(
            "flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-[14px] transition-colors cursor-pointer",
            active ? "bg-[var(--t1)] text-[var(--bg)] font-semibold" : "text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s2)]",
            focus,
          )
          return item.children?.length ? (
            <Menu key={item.id} item={item}>
              <button type="button" className={pill}>
                {tr(item.label)}
                <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
              </button>
            </Menu>
          ) : (
            <Link key={item.id} href={item.href || "#"} aria-current={active ? "page" : undefined} className={pill}>
              {tr(item.label)}
            </Link>
          )
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-1">
        <div className="hidden xl:block w-[180px]">
          <WorkspaceSwitcher />
        </div>
        {items.filter((item) => ICON_ITEMS[item.id]).map((item) => {
          const Icon = ICON_ITEMS[item.id]
          const button = cn(
            "grid size-9 place-items-center rounded-full transition-colors cursor-pointer",
            isActive(pathname, item) ? "bg-[var(--s3)] text-[var(--t1)]" : "text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s2)]",
            focus,
          )
          return item.children?.length ? (
            <Menu key={item.id} item={item}>
              <button type="button" aria-label={tr(item.label)} title={tr(item.label)} className={button}>
                <Icon className="size-[18px]" />
              </button>
            </Menu>
          ) : (
            <Link key={item.id} href={item.href || "#"} aria-label={tr(item.label)} title={tr(item.label)} className={button}>
              <Icon className="size-[18px]" />
            </Link>
          )
        })}
        <NotificationDropdown placement="down" />
        <AccountMenu username={username} email={email} plan={plan ? plan.toUpperCase() : null} onLogout={onLogout}>
          <button type="button" aria-label={tr("Account options")} className={cn("ms-1 size-9 overflow-hidden rounded-full bg-[var(--s3)] text-[12px] font-semibold uppercase text-[var(--t1)] cursor-pointer", focus)}>
            {profilePic ? <img src={profilePic} alt="" className="size-full object-cover" /> : username.slice(0, 2)}
          </button>
        </AccountMenu>
      </div>
    </header>
  )
}
