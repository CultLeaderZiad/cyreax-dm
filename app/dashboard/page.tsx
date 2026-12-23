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
import { useConversations } from "@/hooks/use-conversations"
import { KpiStrip } from "@/components/dashboard/overview/KpiStrip"
import { ReplyWindowPanel } from "@/components/dashboard/overview/ReplyWindowPanel"
import { TrendChart } from "@/components/dashboard/overview/TrendChart"
import { BusyHoursChart } from "@/components/dashboard/overview/BusyHoursChart"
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
  const { conversations } = useConversations(Boolean(userId))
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

  const conversationStarts = useMemo(() => stats?.conversationStarts ?? [], [stats?.conversationStarts])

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
  const dayCount = dateRange === "30d" ? 30 : 7
  const dayName = new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", dayCount === 7 ? { weekday: "short" } : { day: "numeric" })
  const starts = conversationStarts.map((value) => new Date(value).toDateString())
  const bars = Array.from({ length: dayCount }, (_, index) => {
    const day = new Date()
    day.setDate(day.getDate() - (dayCount - 1 - index))
    const key = day.toDateString()
    return { key, label: dayName.format(day).replace(/^ال/, ""), count: starts.filter((value) => value === key).length }
  })
  const latest = conversations.slice(0, 5)
  const card = "rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-5 surface"
  const cardTitle = "font-display text-[16px] font-medium text-[var(--t1)]"
  const muted = "text-[13px] text-[var(--t3)]"

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-medium tracking-[-0.02em] text-[var(--t1)] leading-tight">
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
            value={dateRange}
            onChange={(value) => setDateRange(parseRange(value))}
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
        <div className="rise-group space-y-4">
          <KpiStrip
            items={[
              { id: "conversations", label: tr("New conversations"), value: convs.toLocaleString(), current: convs, previous: kpis?.conversations.previous ?? null },
              { id: "leads", label: tr("Leads captured"), value: leads.toLocaleString(), current: leads, previous: kpis?.leads.previous ?? null },
              { id: "ai", label: tr("AI resolution"), value: aiNow == null ? "—" : `${aiNow}%`, current: aiNow, previous: kpis ? aiResolutionRate(kpis.aiHandling.previous) : null, empty: tr("No AI replies in this period.") },
              { id: "response", label: tr("Median first response"), value: medianNow == null ? "—" : formatSeconds(medianNow), current: medianNow, previous: kpis?.medianResponseSeconds.previous ?? null, better: "down" },
            ]}
          />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <ReplyWindowPanel waitingForHuman={waiting} className="lg:col-span-8" />

            <section className={cn(card, "lg:col-span-4 flex flex-col")}>
              <h2 className={cardTitle}>{tr("New conversations")}</h2>
              <p className={cn(muted, "mt-1")}>{dayCount === 30 ? tr("Per day, last 30 days") : tr("Per day, last 7 days")}</p>
              <div className="mt-9"><TrendChart days={bars} /></div>
              <h3 className="mt-5 border-t border-[var(--line)] pt-4 text-[13px] text-[var(--t3)]">{tr("Conversations by channel")}</h3>
              {channelBreakdown.length === 0 && <p className={cn(muted, "mt-2")}>{tr("No conversations yet.")}</p>}
              <ul className="mt-2 space-y-2">
                {channelBreakdown.map((item) => (
                  <li key={item.channel} className="flex items-center gap-2.5 text-[13px] text-[var(--t1)]">
                    <ChannelBadge channel={item.channel} size="sm" />
                    <span className="w-24 shrink-0 truncate">{item.name}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--s3)]" aria-hidden="true">
                      <span className="block h-full rounded-full bg-[var(--t3)]" style={{ width: `${(item.count / maxChannelCount) * 100}%` }} />
                    </span>
                    <span className="w-10 text-end tabular-nums">{item.count}</span>
                  </li>
                ))}
              </ul>
            </section>

            <BusyHoursChart starts={conversationStarts} className="lg:col-span-7" />

            <section className={cn(card, "lg:col-span-5")}>
              <h2 className={cn(cardTitle, "mb-2")}>{tr("Latest messages")}</h2>
              {latest.length === 0 && <p className={cn(muted, "py-6")}>{tr("No conversations yet.")}</p>}
              <ul className="-mx-2">
                {latest.map((item) => (
                  <li key={item.id}>
                    <Link href={`/dashboard/inbox?c=${encodeURIComponent(item.id)}`} className="flex items-center gap-3 rounded-[10px] px-2 py-2 outline-none transition-colors hover:bg-[var(--s2)] focus-visible:outline-2 focus-visible:outline-[var(--gold2)]">
                      <ChannelBadge channel={(item.platform === "facebook" ? "messenger" : item.platform || "instagram") as "instagram"} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium text-[var(--t1)]"><bdi>{item.recipient_username || tr("Unnamed contact")}</bdi></span>
                        <span className="block truncate text-[13px] text-[var(--t3)]">
                          <bdi>{formatMessagePreview(item.last_message_preview || "", isAr ? "ar" : "en")}</bdi>
                        </span>
                      </span>
                      <span className="shrink-0 text-[12px] tabular-nums text-[var(--t3)]">{formatTimeAgo(item.last_message_at, isAr)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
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
