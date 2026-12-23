"use client"

import { useDateRange } from "@/hooks/use-date-range"
import { formatSeconds, parseRange } from "@/lib/analytics/period"
import { aiResolutionRate, type OverviewKpis } from "@/lib/analytics/overview"
import * as React from "react"
import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { Sparkles, AlertCircle, Circle, ArrowRight } from "lucide-react"

import { useInstagramSession } from "@/hooks/use-instagram-session"
import { AiRecommendations } from "@/components/dashboard/AiRecommendations"
import { Pill } from "@/components/ui/Pill"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { SegmentedControl } from "@/components/ui/SegmentedControl"
import { OverviewSkeleton } from "@/components/ui/DashboardSkeleton"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { formatMessagePreview } from "@/lib/ui/eventLabels"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n/useTr"

interface DashboardStats {
  kpis?: OverviewKpis
  metrics?: {
    totalAutomations?: number
    activeTriggers?: number
    audienceReached?: number
    messagesSent?: number
    conversationsCount?: number
    leadsCount?: number
    aiResolutionRate?: number
    medianResponseSeconds?: number
  }
  waitingForHuman?: number
  conversationStarts?: string[]
  recentActivity?: Array<{
    id: string
    content: string
    created_at: string
    platform?: string
    sender_username?: string
    type?: string
    recipient?: {
      recipient_username?: string
      platform?: string
    }
  }>
  needsAttention?: Array<{
    id: string
    channel: "instagram" | "messenger" | "telegram"
    text: string
    actionLabel: string
    actionHref: string
  }>
  conversationsByChannel?: Array<{
    channel: "instagram" | "messenger" | "telegram"
    name: string
    count: number
  }>
  workspaceAgeDays?: number
}

export default function DashboardOverviewPage() {
  const { tr, trf } = useTr()
  const { username, userId, isLoading: isSessionLoading } = useInstagramSession()
  const { t, language } = useLanguage()
  const isAr = language === "ar"

  const [dateRange, setDateRange] = useDateRange()

  // Load real dashboard stats
  const { data: conversations } = useSWR<Array<{ id: string; platform?: string; recipient_username?: string; last_message_preview?: string | null; last_message_at?: string }>>(userId ? "/api/inbox/conversations" : null, fetcher)
  const { data: health } = useSWR<{ channels: Array<{ channel: string; problem: string | null }> }>(userId ? "/api/channels/health" : null, fetcher)
  const connected = (health?.channels ?? []).filter((item) => item.problem !== "not_connected")
  const broken = connected.filter((item) => item.problem)
  const {
    data: stats,
    error: statsError,
    isLoading: isStatsLoading,
    mutate: refreshStats,
  } = useSWR<DashboardStats>(
    userId ? `/api/dashboard/stats?userId=${userId}&range=${dateRange}` : null,
    (url) =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error("Failed to load stats")
        return r.json()
      }),
    { revalidateOnFocus: true, dedupingInterval: 15000 }
  )

  // Compute greeting in Cairo local time (Africa/Cairo)
  const greetingText = useMemo(() => {
    try {
      const cairoHourStr = new Intl.DateTimeFormat("en-US", {
        timeZone: "Africa/Cairo",
        hour: "numeric",
        hour12: false,
      }).format(new Date())
      const hour = parseInt(cairoHourStr, 10)
      if (isAr) {
        return hour >= 4 && hour < 12 ? "صباح الخير" : "مساء الخير"
      }
      return hour >= 4 && hour < 12
        ? "Good morning"
        : hour < 18
        ? "Good afternoon"
        : "Good evening"
    } catch {
      const hour = new Date().getHours()
      if (isAr) return hour < 12 ? "صباح الخير" : "مساء الخير"
      return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
    }
  }, [isAr])

  // Date range label
  const dateRangeLabel = useMemo(() => {
    if (dateRange === "today") return isAr ? "اليوم" : tr("Today")
    if (dateRange === "30d") return isAr ? "آخر 30 يوم" : "Last 30 days"
    // The real last 7 days, ending today.
    const end = new Date()
    const start = new Date(end.getTime() - 6 * 86_400_000)
    const fmt = new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", { month: "short", day: "numeric" })
    return `${fmt.format(start)} – ${fmt.format(end)}`
  }, [dateRange, isAr])

  if (isSessionLoading || (isStatsLoading && !stats)) {
    return <OverviewSkeleton />
  }

  if (statsError && !stats) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="rounded-[12px] border border-[rgba(242,85,90,0.25)] bg-[var(--s1)] p-6 text-center space-y-3">
          <AlertCircle className="size-8 text-[var(--red)] mx-auto" />
          <h2 className="text-[16px] font-semibold text-[var(--t1)]">
            {isAr ? "تعذر تحميل مؤشرات لوحة التحكم" : "Could not load dashboard metrics"}
          </h2>
          <p className="text-[13px] text-[var(--t2)]">
            {isAr
              ? "حدث خطأ في الاتصال بالخادم. يرجى التحقق من الاتصال والمحاولة مرة أخرى."
              : "A network or server error occurred. Please check your connection and retry."}
          </p>
          <Button onClick={() => refreshStats()} variant="default" size="sm">
            {isAr ? "إعادة المحاولة" : "Retry"}
          </Button>
        </div>
      </div>
    )
  }

  // Derive metrics
  // The cards: counted for the chosen range and compared with the same length right before it.
  const kpis = stats?.kpis
  const convs = kpis?.conversations.current ?? 0
  const leads = kpis?.leads.current ?? 0
  const aiNow = kpis ? aiResolutionRate(kpis.aiHandling.current) : null
  const medianNow = kpis?.medianResponseSeconds.current ?? null

  // Fresh workspace detection: zero conversations and zero automations
  const isTrulyNew =
    stats &&
    (stats.metrics?.audienceReached === 0 || stats.metrics?.conversationsCount === 0) &&
    (stats.metrics?.activeTriggers === 0 || stats.metrics?.totalAutomations === 0) &&
    (!stats.recentActivity || stats.recentActivity.length === 0)

  // Channel distribution
  const channelBreakdown = stats?.conversationsByChannel ?? []
  const maxChannelCount = Math.max(...channelBreakdown.map((c) => c.count), 1)

  const waiting = stats?.waitingForHuman ?? 0
  const [range, setRange] = [dateRange, setDateRange]
  const dayCount = range === "30d" ? 30 : 7
  const dayName = new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", dayCount === 7 ? { weekday: "short" } : { day: "numeric" })
  const starts = (stats?.conversationStarts ?? []).map((value) => new Date(value).toDateString())
  const bars = Array.from({ length: dayCount }, (_, index) => {
    const day = new Date()
    day.setDate(day.getDate() - (dayCount - 1 - index))
    const key = day.toDateString()
    return { key, label: dayName.format(day), count: starts.filter((value) => value === key).length }
  })
  const tallest = Math.max(...bars.map((bar) => bar.count), 1)
  const latest = (conversations ?? []).slice(0, 5)
  const card = "rounded-[24px] bg-[var(--s1)] p-6"
  const muted = "text-[14px] text-[var(--t3)]"

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1500px] mx-auto motion-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-[var(--t1)] leading-tight">
            {greetingText}{username ? `, ${username}` : ""}
          </h1>
          <p className={cn(muted, "mt-1")}>{dateRangeLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connected.length > 0 && (
            <Link href="/dashboard/connected-platforms">
              <Pill variant={broken.length ? "amber" : "green"} className="text-[12px] py-1 px-3">
                {broken.length
                  ? trf("{count} channels need attention", { count: broken.length })
                  : trf("{count} channels working", { count: connected.length })}
              </Pill>
            </Link>
          )}
          <SegmentedControl
            size="sm"
            value={range}
            onChange={(value) => setRange(parseRange(value))}
            options={[
              { value: "today", label: tr("Today") },
              { value: "7d", label: tr("7 days") },
              { value: "30d", label: tr("30 days") },
            ]}
          />
        </div>
      </div>

      {isTrulyNew ? (
        <Card className="border-[var(--line)]">
          <CardHeader className="py-3 px-5 bg-[var(--s2)]/50 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-[var(--gold)] shrink-0" />
              <CardTitle className="text-[14px] text-[var(--t1)]">
                {isAr ? "ابدأ إعداد مساحة عملك" : "Set up your workspace"}
              </CardTitle>
              <span className="text-[12px] text-[var(--t3)] font-normal ms-2">
                {isAr ? "٤ خطوات بسيطة لبدء الأتمتة" : "4 steps to turn on social automations"}
              </span>
            </div>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-[var(--line)]">
            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Circle className="size-4 text-[var(--gold)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[13px] font-medium text-[var(--t1)]">
                    {isAr ? "١. ربط قناة تواصل اجتماعي" : "1. Connect a channel"}
                  </p>
                  <p className="text-[12px] text-[var(--t3)] mt-0.5">
                    {isAr
                      ? "اربط انستغرام أو ماسنجر أو تيليجرام لاستقبال الرسائل."
                      : "Link Instagram, Messenger, or Telegram to receive conversations."}
                  </p>
                </div>
              </div>
              <Button asChild variant="primary" size="sm">
                <Link href="/dashboard/connected-platforms">
                  <span>{isAr ? "ربط القناة" : "Connect channel"}</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Circle className="size-4 text-[var(--t3)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[13px] font-medium text-[var(--t1)]">
                    {isAr ? "٢. إنشاء أول أتمتة" : "2. Create first automation"}
                  </p>
                  <p className="text-[12px] text-[var(--t3)] mt-0.5">
                    {isAr
                      ? "رد تلقائي على التعليقات بكلمة مفتاحية محددة وإرسال تفاصيل في الخاص."
                      : "Auto-reply to reel comments with keywords and send private DMs."}
                  </p>
                </div>
              </div>
              <Button asChild variant="default" size="sm">
                <Link href="/dashboard/automations">
                  <span>{isAr ? "إنشاء أتمتة" : "Create automation"}</span>
                </Link>
              </Button>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Circle className="size-4 text-[var(--t3)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[13px] font-medium text-[var(--t1)]">
                    {isAr ? "٣. إضافة معلومات لوكيل الذكاء الاصطناعي" : "3. Add knowledge for the AI Agent"}
                  </p>
                  <p className="text-[12px] text-[var(--t3)] mt-0.5">
                    {isAr
                      ? "أضف أسعار المنتجات والشحن وسياسة الاسترجاع ليجيب الوكيل بدقة."
                      : "Upload product prices, shipping policies, and FAQs."}
                  </p>
                </div>
              </div>
              <Button asChild variant="default" size="sm">
                <Link href="/dashboard/ai-engine">
                  <span>{isAr ? "إضافة المعرفة" : "Add knowledge"}</span>
                </Link>
              </Button>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Circle className="size-4 text-[var(--t3)] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[13px] font-medium text-[var(--t1)]">
                    {isAr ? "٤. دعوة فريق العمل" : "4. Invite your team"}
                  </p>
                  <p className="text-[12px] text-[var(--t3)] mt-0.5">
                    {isAr
                      ? "شارك مساحة العمل مع موظفي خدمة العملاء والمبيعات."
                      : "Add agents and managers to handle escalated chats."}
                  </p>
                </div>
              </div>
              <Button asChild variant="default" size="sm">
                <Link href="/dashboard/settings">
                  <span>{isAr ? "دعوة الفريق" : "Invite team"}</span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 flex flex-col rounded-[24px] bg-[#E8C268] p-7 text-[#17130A]" data-keep-dark>
            <h2 className="text-[16px] font-semibold">{tr("Waiting for a person")}</h2>
            <p className="mt-auto pt-6 text-[96px] font-bold leading-none tracking-[-0.05em] tabular-nums">{waiting}</p>
            <p className="mt-2 text-[16px]">
              {waiting ? tr("conversations the AI handed to you") : tr("Nothing needs you right now.")}
            </p>
            <Link href="/dashboard/inbox" className="mt-5 self-start rounded-full bg-[#17130A] px-6 py-3 text-[14px] font-semibold text-white outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17130A]">
              {tr("Open inbox")}
            </Link>
          </section>

          <section className={cn(card, "lg:col-span-7 flex flex-col")}>
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className={muted}>{tr("New conversations")}</h2>
                <p className="text-[48px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-[var(--t1)]">{convs.toLocaleString()}</p>
              </div>
              <div className="text-end">
                <p className={muted}>{tr("Leads captured")}</p>
                <p className="text-[48px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-[var(--violet)]">{leads.toLocaleString()}</p>
              </div>
            </div>
            <div className="mt-4 flex h-[150px] items-end gap-1 sm:gap-2" dir="ltr">
              {bars.map((bar, index) => (
                <div key={bar.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2" title={`${bar.label}: ${bar.count}`}>
                  <span className="sr-only">{`${bar.label}: ${bar.count}`}</span>
                  <div
                    className={cn("w-full rounded-[8px]", index === bars.length - 1 ? "bg-[var(--violet)]" : "bg-[var(--s3)]")}
                    style={{ height: `${Math.max((bar.count / tallest) * 100, 3)}%` }}
                  />
                  <span className="text-[12px] text-[var(--t3)]" aria-hidden="true">{dayCount === 7 || index % 5 === 4 ? bar.label : "\u00a0"}</span>
                </div>
              ))}
            </div>
          </section>

          <section className={cn(card, "lg:col-span-6")}>
            <h2 className="mb-3 text-[16px] font-semibold text-[var(--t1)]">{tr("Latest messages")}</h2>
            {latest.length === 0 && <p className={cn(muted, "py-6")}>{tr("No conversations yet.")}</p>}
            {latest.map((item) => (
              <Link key={item.id} href="/dashboard/inbox" className="flex items-center gap-3 border-t border-[var(--line)] py-3 outline-none focus-visible:outline-2 focus-visible:outline-[var(--gold2)]">
                <ChannelBadge channel={(item.platform === "facebook" ? "messenger" : item.platform || "instagram") as "instagram"} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-[var(--t1)]"><bdi>{item.recipient_username || tr("Unnamed contact")}</bdi></span>
                  <span className="block truncate text-[14px] text-[var(--t2)]">
                    <bdi>{formatMessagePreview(item.last_message_preview || "", isAr ? "ar" : "en")}</bdi>
                  </span>
                </span>
                <span className="shrink-0 text-[12px] tabular-nums text-[var(--t3)]">{formatTimeAgo(item.last_message_at, isAr)}</span>
              </Link>
            ))}
          </section>

          <section className="lg:col-span-3 flex flex-col rounded-[24px] bg-[var(--violetbg)] p-6">
            <h2 className={muted}>{tr("AI resolution")}</h2>
            <p className="mt-6 text-[64px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--t1)]">{aiNow == null ? "—" : `${aiNow}%`}</p>
            <p className={cn(muted, "mt-3")}>{aiNow == null ? tr("No AI replies in this period.") : tr("without your team")}</p>
          </section>

          <section className={cn(card, "lg:col-span-3")}>
            <h2 className={muted}>{tr("Median first response")}</h2>
            <p className="mt-1 text-[36px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--t1)]">{medianNow == null ? "—" : formatSeconds(medianNow)}</p>
            <div className="mt-5 border-t border-[var(--line)] pt-4">
              <p className={cn(muted, "mb-2")}>{tr("Conversations by channel")}</p>
              {channelBreakdown.length === 0 && <p className={muted}>{tr("No conversations yet.")}</p>}
              {channelBreakdown.map((item) => (
                <div key={item.channel} className="flex items-center gap-2 py-1.5 text-[14px] text-[var(--t1)]">
                  <ChannelBadge channel={item.channel} size="sm" />
                  <span>{item.name}</span>
                  <span className="ms-auto tabular-nums">{item.count}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <AiRecommendations />
    </div>
  )
}

function formatTimeAgo(isoString?: string, ar = false): string {
  if (!isoString) return ar ? "الآن" : "now"
  const diff = Date.now() - new Date(isoString).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return ar ? "الآن" : "now"
  if (mins < 60) return `${mins}${ar ? " د" : "m"}`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}${ar ? " س" : "h"}`
  const days = Math.floor(hours / 24)
  return `${days}${ar ? " ي" : "d"}`
}
