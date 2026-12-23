"use client"

import { useDateRange } from "@/hooks/use-date-range"
import { formatSeconds, percentDelta, secondsDelta } from "@/lib/analytics/period"
import { aiResolutionRate, type OverviewKpis } from "@/lib/analytics/overview"
import * as React from "react"
import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import {
  Sparkles,
  Zap,
  RefreshCcw,
  Clock,
  AlertCircle,
  ShoppingBag,
  Users,
  Megaphone,
  CheckCircle2,
  Circle,
  ArrowRight,
  MessageSquare,
  Plus,
} from "lucide-react"

import { useInstagramSession } from "@/hooks/use-instagram-session"
import { AiRecommendations } from "@/components/dashboard/AiRecommendations"
import { KPICard } from "@/components/ui/KPICard"
import { Pill } from "@/components/ui/Pill"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { SegmentedControl } from "@/components/ui/SegmentedControl"
import { OverviewSkeleton } from "@/components/ui/DashboardSkeleton"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import {
  formatEventLabel,
  type ActivityEvent,
} from "@/lib/ui/eventLabels"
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

  const [dateRange] = useDateRange()
  const [activityFilter, setActivityFilter] = useState("all")
  const [dismissCoach, setDismissCoach] = useState(false)

  // Load real dashboard stats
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
  const replies = kpis?.replies.current ?? 0
  const aiNow = kpis ? aiResolutionRate(kpis.aiHandling.current) : null
  const aiBefore = kpis ? aiResolutionRate(kpis.aiHandling.previous) : null
  const medianNow = kpis?.medianResponseSeconds.current ?? null
  const asDelta = (d: ReturnType<typeof percentDelta>, invert = false) =>
    d ? { delta: d.label, deltaType: d.direction, invertDeltaColor: invert } : {}

  // Fresh workspace detection: zero conversations and zero automations
  const isTrulyNew =
    stats &&
    (stats.metrics?.audienceReached === 0 || stats.metrics?.conversationsCount === 0) &&
    (stats.metrics?.activeTriggers === 0 || stats.metrics?.totalAutomations === 0) &&
    (!stats.recentActivity || stats.recentActivity.length === 0)

  // Activity events
  const rawEvents = stats?.recentActivity || []
  const activityEvents: ActivityEvent[] =
    rawEvents.length > 0
      ? rawEvents.map((e) => ({
          id: e.id,
          type: (e.type as any) || "ai_lead",
          channel: (e.platform as any) || "instagram",
          recipient: e.recipient?.recipient_username || e.sender_username,
          content: e.content,
          createdAt: e.created_at,
        }))
      : []

  // Filter activity events
  const filteredEvents = activityEvents.filter((event) => {
    if (activityFilter === "all") return true
    if (activityFilter === "ai") return event.type === "ai_lead"
    if (activityFilter === "team") return event.type === "takeover"
    if (activityFilter === "orders") return event.type === "order"
    return true
  })

  // Channel distribution
  const channelBreakdown = stats?.conversationsByChannel ?? []
  const maxChannelCount = Math.max(...channelBreakdown.map((c) => c.count), 1)

  // Needs attention items
  const waiting = stats?.waitingForHuman ?? 0
  const attentionItems = waiting
    ? [{
        id: "waiting",
        channel: "instagram" as const,
        text: trf("{count} conversations are waiting for a person", { count: waiting }),
        actionHref: "/dashboard/inbox",
        actionLabel: tr("Open inbox"),
      }]
    : []

  const workspaceDays = stats?.workspaceAgeDays ?? 0

  return (
    <div className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1400px] mx-auto motion-fade-in select-none">
      {/* ─── Header Row ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--t1)] leading-tight">
            {greetingText}{username ? `, ${username}` : ""}
          </h1>
          <p className="text-[13px] text-[var(--t2)] leading-relaxed mt-1">
            {dateRangeLabel} ·{" "}
            {isAr ? (
              <>
                <strong className="font-semibold text-[var(--t1)] font-mono"><bdi>{convs.toLocaleString()}</bdi></strong> محادثة جديدة و{" "}
                <strong className="font-semibold text-[var(--t1)] font-mono"><bdi>{replies.toLocaleString()}</bdi></strong> رد مُرسل.
              </>
            ) : (
              <>
                <strong className="font-semibold text-[var(--t1)] font-mono">{convs.toLocaleString()}</strong> new conversations and{" "}
                <strong className="font-semibold text-[var(--t1)] font-mono">{replies.toLocaleString()}</strong> replies sent.
              </>
            )}
          </p>
        </div>

        {/* Live channel check, shown only once it has real answers */}
        {connected.length > 0 && (
          <Link href="/dashboard/connected-platforms" className="shrink-0 self-start sm:self-center">
            <Pill variant={broken.length ? "amber" : "green"} className="text-[12px] py-1 px-3">
              {broken.length
                ? trf("{count} channels need attention", { count: broken.length })
                : trf("{count} channels working", { count: connected.length })}
            </Pill>
          </Link>
        )}
      </div>

      <AiRecommendations />

      {/* ─── KPI Row (4 Equal Cards) ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KPICard
          label={t.conversations || tr("Conversations")}
          value={convs.toLocaleString()}
          {...asDelta(percentDelta(convs, kpis?.conversations.previous ?? 0))}
        />
        <KPICard
          label={t.leadsCaptured || "Leads captured"}
          value={leads.toLocaleString()}
          {...asDelta(percentDelta(leads, kpis?.leads.previous ?? 0))}
        />
        <KPICard
          label={isAr ? "حل الذكاء الاصطناعي" : "AI resolution"}
          value={aiNow == null ? "—" : `${aiNow}%`}
          isAiMetric={true}
          {...(aiNow != null && aiBefore != null && aiNow !== aiBefore
            ? { delta: `${aiNow > aiBefore ? "+" : ""}${aiNow - aiBefore} pts`, deltaType: aiNow > aiBefore ? ("increase" as const) : ("decrease" as const) }
            : {})}
        />
        <KPICard
          label={t.medianFirstResponse || "Median first response"}
          value={medianNow == null ? "—" : formatSeconds(medianNow)}
          {...asDelta(secondsDelta(medianNow, kpis?.medianResponseSeconds.previous ?? null), true)}
        />
      </div>

      {/* ─── Truly New Workspace: 4-Step Setup Checklist ─── */}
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
        <>
          {/* ─── Bottom Grid (Activity ~2fr, Attention & Channels ~1fr) ─── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Column: Activity Feed (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              <Card className="border-[var(--line)]">
                <CardHeader className="py-2.5 px-4 bg-[var(--s2)]/30 border-b border-[var(--line)] flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <CardTitle className="text-[13px]">{t.activity || "Activity"}</CardTitle>
                    <Pill variant="green" className="text-[12px] h-[18px]">
                      {tr("Live")}
                    </Pill>
                  </div>
                  <SegmentedControl
                    size="sm"
                    value={activityFilter}
                    onChange={setActivityFilter}
                    options={[
                      { value: "all", label: isAr ? "الكل" : tr("All") },
                      { value: "ai", label: "AI" },
                      { value: "team", label: isAr ? "الفريق" : "Team" },
                      { value: "orders", label: isAr ? "الطلبات" : tr("Orders") },
                    ]}
                  />
                </CardHeader>

                <CardContent className="p-0 divide-y divide-[var(--line)] relative">
                  <div className="fade-b">
                    {filteredEvents.length > 0 ? (
                      filteredEvents.slice(0, 6).map((event) => {
                        const { title, actorHighlight, subtitle, isRtlSubtitle } =
                          formatEventLabel(event, isAr ? "ar" : "en")
                        const timeAgo = formatTimeAgo(event.createdAt)

                        return (
                          <div
                            key={event.id}
                            className="p-3.5 hover:bg-[var(--s2)]/40 transition-colors flex items-start gap-3 text-[12.5px]"
                          >
                            {/* Icon tile per event type */}
                            <div className="mt-0.5 shrink-0">
                              {event.type === "ai_lead" ? (
                                <div className="size-6 rounded-[4px] bg-[var(--goldbg)] border border-[var(--goldline)] flex items-center justify-center">
                                  <Sparkles className="size-3 text-[var(--gold)]" />
                                </div>
                              ) : event.type === "order" ? (
                                <div className="size-6 rounded-[4px] bg-[var(--greenbg)] border border-[rgba(61,214,140,0.22)] flex items-center justify-center">
                                  <ShoppingBag className="size-3 text-[var(--green)]" />
                                </div>
                              ) : event.type === "takeover" ? (
                                <div className="size-6 rounded-[4px] bg-[var(--bluebg)] border border-[rgba(110,168,254,0.22)] flex items-center justify-center">
                                  <Users className="size-3 text-[var(--blue)]" />
                                </div>
                              ) : event.type === "broadcast" ? (
                                <div className="size-6 rounded-[4px] bg-[var(--s3)] border border-[var(--line2)] flex items-center justify-center">
                                  <Megaphone className="size-3 text-[var(--t2)]" />
                                </div>
                              ) : (
                                <div className="size-6 rounded-[4px] bg-[var(--amberbg)] border border-[rgba(245,165,36,0.25)] flex items-center justify-center">
                                  <AlertCircle className="size-3 text-[var(--amber)]" />
                                </div>
                              )}
                            </div>

                            <div className="flex-1 min-w-0 space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[var(--t1)] font-medium truncate">
                                  {title}
                                  {actorHighlight && (
                                    <span className="font-mono text-[var(--gold2)] ms-1">
                                      {actorHighlight}
                                    </span>
                                  )}
                                </p>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <ChannelBadge channel={event.channel} size="sm" />
                                  <span className="text-[12px] font-mono text-[var(--t3)]">
                                    {timeAgo}
                                  </span>
                                </div>
                              </div>
                              {subtitle && (
                                <p
                                  className={cn(
                                    "text-[12px] truncate",
                                    isRtlSubtitle
                                      ? "text-[var(--t2)] font-arabic"
                                      : "text-[var(--t3)]"
                                  )}
                                  dir={isRtlSubtitle ? "rtl" : "auto"}
                                >
                                  {subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })
                    ) : (
                      <div className="p-8 text-center space-y-3">
                        <p className="text-[13px] text-[var(--t3)]">
                          {isAr
                            ? `لا يوجد نشاط بعد في ${dateRangeLabel}.`
                            : `No activity yet in ${dateRangeLabel}.`}
                        </p>
                        <Button asChild variant="default" size="sm">
                          <Link href="/dashboard/inbox">
                            <MessageSquare className="size-3.5" />
                            <span>{isAr ? "فتح صندوق الوارد" : "Open inbox"}</span>
                          </Link>
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Needs Attention & Channel Distribution (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Needs Attention Card */}
              <Card className="border-[var(--line)]">
                <CardHeader className="py-2.5 px-4 bg-[var(--s2)]/30 border-b border-[var(--line)] flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-[13px]">
                      {t.needsAttention || "Needs attention"}
                    </CardTitle>
                    <span className="size-4 rounded-full bg-[var(--s4)] border border-[var(--line2)] text-[12px] font-mono text-[var(--t2)] flex items-center justify-center">
                      {attentionItems.length}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-0 divide-y divide-[var(--line)]">
                  {attentionItems.length > 0 ? (
                    attentionItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 flex items-center justify-between gap-2.5 hover:bg-[var(--s2)]/30 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ChannelBadge channel={item.channel} size="sm" />
                          <span className="text-[12.5px] text-[var(--t1)] truncate">
                            {item.text}
                          </span>
                        </div>
                        <Button
                          asChild
                          size="sm"
                          variant="default"
                          className="shrink-0 h-[26px] text-[12px] px-2.5"
                        >
                          <Link href={item.actionHref}>{item.actionLabel}</Link>
                        </Button>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-[12.5px] text-[var(--t3)]">
                      {isAr ? "لا يوجد ما يحتاج انتباهك الآن." : "Nothing needs you right now."}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Conversations by Channel Card */}
              <Card className="border-[var(--line)]">
                <CardHeader className="py-2.5 px-4 bg-[var(--s2)]/30 border-b border-[var(--line)] flex flex-row items-center justify-between">
                  <CardTitle className="text-[13px]">
                    {t.conversationsByChannel || "Conversations by channel"}
                  </CardTitle>
                  <span className="text-[12px] font-mono text-[var(--t3)]">7d</span>
                </CardHeader>
                <CardContent className="p-4 space-y-3">
                  {channelBreakdown.length === 0 && (
                    <p className="text-[12px] text-[var(--t3)]">
                      {isAr ? "لا توجد محادثات بعد. اربط قناة لتبدأ." : "No conversations yet. Connect a channel to start."}
                    </p>
                  )}
                  {channelBreakdown.map((item) => {
                    const widthPercent = Math.min(
                      Math.round((item.count / maxChannelCount) * 100),
                      100
                    )
                    return (
                      <div key={item.channel} className="flex items-center gap-3 text-[12px]">
                        <div className="flex items-center gap-2 w-28 shrink-0">
                          <ChannelBadge channel={item.channel} size="sm" />
                          <span className="text-[var(--t2)] truncate">{item.name}</span>
                        </div>

                        <div className="flex-1 h-1 rounded-full bg-[var(--s4)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--t2)]/60 rounded-full transition-all duration-300"
                            style={{ width: `${widthPercent}%` }}
                          />
                        </div>

                        <span className="w-10 text-end font-mono text-[12px] text-[var(--t1)] tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function formatTimeAgo(isoString?: string): string {
  if (!isoString) return "now"
  const diff = Date.now() - new Date(isoString).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "now"
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}
