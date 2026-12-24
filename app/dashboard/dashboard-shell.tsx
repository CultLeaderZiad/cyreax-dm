"use client"

import { Suspense, useState, useEffect, useRef } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { IconRail, MobileTabBar, MobileDrawer, SidebarTree } from "@/components/nav"
import { TopBar } from "@/components/layout/TopBar"
import { TeamInviteNotice } from "@/components/layout/TeamInviteNotice"
import { useInstagramSession } from "@/hooks/use-instagram-session"
import { Loader2, Menu } from "lucide-react"
import { TrialBanner } from "@/components/layout/TrialBanner"
import { UsageNotice } from "@/components/layout/UsageNotice"
import { CommandPalette } from "@/components/ui/CommandPalette"
import { BrandLogo } from "@/components/ui/BrandLogo"
import { BRAND } from "@/lib/brand"
import { PlanGate } from "@/components/billing/PlanGate"
import { PlanActivation } from "@/components/billing/PlanActivation"
import { OnboardingForm } from "@/components/onboarding/OnboardingForm"
import { OnboardingBanner } from "@/components/onboarding/OnboardingBanner"
import { PendingReview } from "@/components/onboarding/PendingReview"
import { AwaitingAccess } from "@/components/onboarding/AwaitingAccess"
import { gateReason as gateReasonFor } from "@/lib/billing/gate"
import { useTr } from "@/lib/i18n/useTr"
import { cn } from "@/lib/utils"

const NAV_COLLAPSED_KEY = "cyreax_nav_collapsed"

function MobileTabBarWrapper({
    username,
    email,
    plan,
    userRole,
    onLogout,
}: {
    username?: string
    email?: string | null
    plan?: string | null
    userRole?: string | null
    onLogout?: () => void
}) {
    const pathname = usePathname()
    const openConversation = useSearchParams()?.get('c')
    if (pathname?.startsWith('/dashboard/billing')) return null
    // An open conversation needs the bottom of the screen for its reply box.
    if (pathname?.startsWith('/dashboard/inbox') && openConversation) return null
    return (
        <MobileTabBar
            username={username}
            email={email}
            plan={plan}
            userRole={userRole}
            onLogout={onLogout}
        />
    )
}

export default function DashboardShell({
    children,
}: {
    children: React.ReactNode
}) {
  const { tr } = useTr()
    const {
        username,
        profilePic,
        logout,
        plan,
        trialEndsAt,
        trialGraceEndsAt,
        trialExempt,
        isLoading,
        accountId,
        email,
        role,
        hasValidPayment,
        isTrialExpired,
        isPastDeadline,
        onboardingRequired,
        onboardingStatus,
        isBanned,
        bannedReason,
        instagramReconnectRequired
    } = useInstagramSession()

    const router = useRouter()
    const pathname = usePathname()
    // From 768px the page scrolls inside <main>, so a new page has to start at its top.
    const mainRef = useRef<HTMLElement>(null)
    useEffect(() => {
        mainRef.current?.scrollTo({ top: 0 })
    }, [pathname])
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
    // Desktop navigation: full by default, icons only when the person collapses it.
    const [navCollapsed, setNavCollapsed] = useState(false)
    useEffect(() => {
        try {
            setNavCollapsed(localStorage.getItem(NAV_COLLAPSED_KEY) === "1")
        } catch {}
    }, [])
    const collapseNav = (next: boolean) => {
        setNavCollapsed(next)
        try {
            localStorage.setItem(NAV_COLLAPSED_KEY, next ? "1" : "0")
        } catch {}
    }
    // Landed here from the card checkout: confirm the payment before anything else.
    const [activating, setActivating] = useState(false)
    useEffect(() => {
        setActivating(new URLSearchParams(window.location.search).get("checkout") === "whop")
    }, [])

    useEffect(() => {
        if (typeof document !== "undefined") {
            document.title = `${BRAND.name} - ${BRAND.tagline}`
        }
    }, [])

    useEffect(() => {
        if (!isLoading) {
            if (!accountId) {
                router.replace('/login')
                return
            }
            if (role === 'admin') {
                return
            }
        }
    }, [isLoading, accountId, role, router])

    // A finished trial or subscription pauses the account: the customer picks a
    // plan and pays, or logs out. (The server blocks these accounts too.)
    const gateReason = gateReasonFor({ role, trialExempt, plan, isTrialExpired, isPastDeadline, hasValidPayment })

    if (isLoading) {
        return (
            <div className="flex h-screen items-center justify-center bg-[var(--bg)] text-[var(--t1)]">
                <Loader2 className="size-6 animate-spin text-[var(--gold)]" />
            </div>
        )
    }

    if (!accountId) {
        return (
            <div className="flex h-screen items-center justify-center bg-[var(--bg)] text-[var(--t1)]">
                <Loader2 className="size-6 animate-spin text-[var(--gold)]" />
            </div>
        )
    }

    if (activating && role !== 'admin') {
        return <PlanActivation />
    }

    // Paid, waiting for the admin to approve access: the details form is not open yet.
    if (onboardingStatus === 'awaiting_access' && role !== 'admin') {
        return <><TeamInviteNotice /><AwaitingAccess onLogout={logout} email={email} /></>
    }

    if (onboardingRequired) {
        return <><TeamInviteNotice /><OnboardingForm /></>
    }

    // Details sent, waiting for the admin to approve: nothing else opens until then.
    if (onboardingStatus === 'submitted' && role !== 'admin') {
        return <PendingReview onLogout={logout} email={email} />
    }

    if (gateReason) {
        return <><TeamInviteNotice /><PlanGate reason={gateReason} onLogout={logout} email={email} /></>
    }

    if (isBanned) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--t1)] p-4">
                <div className="max-w-md w-full border border-[rgba(242,85,90,0.25)] bg-[var(--s1)] rounded-[12px] p-6 text-center space-y-4">
                    <div className="size-12 bg-[var(--redbg)] border border-[rgba(242,85,90,0.25)] rounded-full flex items-center justify-center mx-auto text-[var(--red)]">
                        <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    
                    <div className="space-y-1">
                        <h2 className="text-[18px] font-semibold text-[var(--t1)]">{tr("Access suspended")}</h2>
                        <p className="text-[13px] text-[var(--t2)]">
                            {tr("Your account has been administrative banned.")}
                        </p>
                    </div>

                    {bannedReason && (
                        <div className="bg-[var(--s2)] border border-[var(--line2)] rounded-[8px] p-3 text-start">
                            <span className="text-[12px] tabular-nums text-[var(--red)] block mb-1">{tr("Reason:")}</span>
                            <p className="text-[12px] text-[var(--t2)] tabular-nums">{bannedReason}</p>
                        </div>
                    )}

                    <div className="pt-2">
                        <button
                            onClick={logout}
                            className="w-full bg-[var(--redbg)] border border-[rgba(242,85,90,0.25)] hover:bg-red-500/20 text-[var(--red)] text-[12.5px] font-medium py-2 rounded-[6px] transition-colors cursor-pointer"
                        >
                            {tr("Log out of account")}
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div data-app-shell className="flex min-h-[100dvh] text-[var(--t1)] md:h-[100dvh] md:overflow-hidden md:bg-[var(--frame)]">
            {/* ⌘K Command Palette (global) */}
            <CommandPalette />

            {/* Side navigation: icons from 768px, the full tree from 1280px unless collapsed */}
            {!navCollapsed && (
                <div className="hidden xl:block fixed inset-y-0 start-0 z-40">
                    <SidebarTree
                        username={username || "Workspace owner"}
                        profilePic={profilePic}
                        email={email}
                        userRole={role}
                        plan={plan}
                        onLogout={logout}
                        onCollapse={() => collapseNav(true)}
                    />
                </div>
            )}
            <div className={cn("hidden md:flex w-[64px] flex-col fixed inset-y-0 start-0 z-40", !navCollapsed && "xl:hidden")}>
                <IconRail
                    className="h-full w-[64px]"
                    username={username || "Workspace owner"}
                    email={email}
                    userRole={role}
                    plan={plan}
                    onLogout={logout}
                    onExpand={() => collapseNav(false)}
                />
            </div>

            {/* Main Content Area */}
            <div className={cn("flex-1 flex flex-col min-w-0 min-h-[100dvh] md:h-full md:min-h-0 md:py-2 md:pe-2 md:ps-[64px]", !navCollapsed && "xl:ps-[248px]")}>
                <div data-app-stage className="flex min-h-0 flex-1 flex-col md:overflow-hidden md:rounded-[18px] md:border md:border-[var(--line)] md:bg-[var(--bg)]">
                {/* Mobile Top Bar (52px, rendered on all pages except inbox & billing which provide dedicated mobile headers) */}
                {!pathname?.startsWith('/dashboard/inbox') && !pathname?.startsWith('/dashboard/billing') && (
                    <header className="md:hidden h-[52px] border-b border-[var(--line)] bg-[var(--s1)] flex items-center justify-between px-4 sticky top-0 z-30">
                        <div className="flex items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setMobileDrawerOpen(true)}
                                aria-label={tr("Open navigation drawer")}
                                className="w-8 h-8 rounded-[6px] text-[var(--t2)] hover:text-[var(--t1)] hover:bg-[var(--s2)] flex items-center justify-center transition-colors cursor-pointer"
                            >
                                <Menu className="w-5 h-5" />
                            </button>
                            <BrandLogo variant="mark" size="sm" />
                            <span className="font-semibold text-[14px] text-[var(--t1)]">{BRAND.name}</span>
                        </div>
                    </header>
                )}

                {/* Page bar: narrower screens use it; on desktop only billing keeps its currency and invoices here */}
                <div className={pathname === "/dashboard/billing" ? "hidden md:block" : "hidden md:block xl:hidden"}>
                    <TopBar workspaceName={username || "Workspace"} />
                </div>

                <main
                    id="main-content"
                    ref={mainRef}
                    className={`flex-1 relative z-10 md:min-h-0 ${
                        pathname?.startsWith('/dashboard/inbox')
                            ? 'overflow-hidden flex flex-col h-[100dvh] flex-none md:h-auto md:flex-1'
                            : pathname?.startsWith('/dashboard/billing')
                            ? 'overflow-auto pb-28 md:pb-0'
                            : 'overflow-auto pb-[calc(56px+env(safe-area-inset-bottom,0px))] md:pb-0'
                    }`}
                >
                    {!trialExempt && <TrialBanner plan={plan || ""} trialEndsAt={trialEndsAt} graceEndsAt={trialGraceEndsAt} />}
                    <TeamInviteNotice />
                    <OnboardingBanner status={onboardingStatus} />
                    <UsageNotice />
                    {instagramReconnectRequired && (
                        <div className="mx-4 mt-4 md:mx-6 rounded-[8px] border border-[rgba(245,165,36,0.30)] bg-[var(--amberbg)] px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-[12.5px] text-[var(--amber)]">
                                {tr("Instagram needs to be reconnected. Automations stay paused until Meta accepts a new login.")}
                            </p>
                            <a
                                href="/api/instagram/auth"
                                className="shrink-0 rounded-[6px] bg-[var(--amber)] px-3 py-1.5 text-[12px] font-semibold text-black hover:opacity-90 transition-opacity"
                            >
                                {tr("Reconnect Instagram")}
                            </a>
                        </div>
                    )}
                    {children}
                </main>
                </div>
            </div>

            {/* Mobile Tab Bar (<768px, hidden on pages with sticky CTA like billing or chat conversation) */}
            <Suspense fallback={null}>
            <MobileTabBarWrapper
                username={username || "Workspace owner"}
                email={email}
                plan={plan}
                userRole={role}
                onLogout={logout}
            />
            </Suspense>

            {/* Mobile Navigation Drawer */}
            <MobileDrawer
                isOpen={mobileDrawerOpen}
                onClose={() => setMobileDrawerOpen(false)}
                username={username || "Workspace owner"}
                email={email}
                userRole={role}
                plan={plan}
                onLogout={logout}
            />
        </div>
    )
}
