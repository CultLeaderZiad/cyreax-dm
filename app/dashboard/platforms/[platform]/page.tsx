"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { useInstagramSession } from "@/hooks/use-instagram-session"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import {
  Loader2,
  ArrowLeft,
  ExternalLink,
  Zap,
  MessageCircle,
  Activity,
  Users,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Settings,
  BarChart3,
} from "lucide-react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import ConnectPlatformEmptyState from "@/components/dashboard/ConnectPlatformEmptyState"
import { toast } from "sonner"
import type { Automation } from "@/lib/types"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

const PLATFORM_CONFIG: Record<string, { name: string; color: string; icon: string; description: string }> = {
  instagram: {
    name: "Instagram",
    color: "pink",
    icon: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z",
    description: "Automate Instagram Comments and DMs",
  },
  facebook: {
    name: "Facebook",
    color: "blue",
    icon: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
    description: "Automate Facebook Comments and Messenger",
  },
  telegram: {
    name: "Telegram",
    color: "cyan",
    icon: "M17.894 6.844l-2.73 12.836c-.208.92-.75.114-1.127-.156l-3.12-2.302-1.503 1.448c-.166.167-.306.307-.63.307l.223-3.178 5.792-5.234c.252-.224-.055-.348-.39-.124L7.25 15.002 4.167 14.04c-.67-.21-1.077-.45-1.077-.922 0-.472 1.345-1.066 1.76-1.22l12.444-4.8c.582-.225 1.122-.053 1.25.132.128.185.114.58-.088 1.09l-1.084-2.822z",
    description: "Automate Telegram Bot messages",
  },
  webchat: {
    name: "Website chat",
    color: "amber",
    icon: "M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z",
    description: "Automate the website chat widget",
  },
}

const COLOR_MAP: Record<string, { bg: string; text: string; border: string; badge: string }> = {
  pink: { bg: "bg-pink-500/10", text: "text-pink-500", border: "border-pink-500/20", badge: "bg-pink-500/10 text-pink-400" },
  blue: { bg: "bg-blue-500/10", text: "text-blue-500", border: "border-blue-500/20", badge: "bg-blue-500/10 text-blue-400" },
  cyan: { bg: "bg-[#2AABEE]/10", text: "text-[#2AABEE]", border: "border-[#2AABEE]/20", badge: "bg-[#2AABEE]/10 text-[#2AABEE]" },
  green: { bg: "bg-green-500/10", text: "text-green-500", border: "border-green-500/20", badge: "bg-green-500/10 text-green-400" },
  zinc: { bg: "bg-white/10", text: "text-white", border: "border-white/20", badge: "bg-white/10 text-white" },
  amber: { bg: "bg-[#e5a93c]/10", text: "text-[#e5a93c]", border: "border-[#e5a93c]/20", badge: "bg-[#e5a93c]/10 text-[#e5a93c]" },
}

export default function PlatformDashboardPage() {
  const { tr, trf } = useTr()
  const triggerLabel = (value: string) =>
    ({ comment: tr("Comment"), dm: tr("Direct message"), story: tr("Story"), keyword: tr("Keyword"), mention: tr("Mention"), reply_all: tr("Any message") } as Record<string, string>)[value] || value
  const params = useParams()
  const router = useRouter()
  const platform = params.platform as string
  const { userId, isLoading: isSessionLoading } = useInstagramSession()

  const config = PLATFORM_CONFIG[platform]
  const colors = COLOR_MAP[config?.color || "blue"]

  // Fetch connections
  const { data: connectionsData, isLoading: isConnLoading, mutate: mutateConnections } = useSWR("/api/user/connections", fetcher)
  const connections = connectionsData?.connections || []
  const platformConnections = connections.filter(
    (c: any) => c.platform === platform || (platform === "facebook" && c.platform === "messenger")
  )

  // Deduplicate twin facebook & messenger connections by page_id so business pages aren't shown twice
  const displayedConnections = (function() {
    const map = new Map<string, any>()
    for (const conn of platformConnections) {
      const key = conn.page_id || conn.id
      if (!map.has(key)) {
        map.set(key, { ...conn, platforms: [conn.platform] })
      } else {
        const existing = map.get(key)
        if (!existing.platforms.includes(conn.platform)) {
          existing.platforms.push(conn.platform)
        }
      }
    }
    return Array.from(map.values())
  })()

  const isConnected = displayedConnections.length > 0

  // Fetch automations scoped to this platform
  const { data: automationsData, isLoading: isAutoLoading } = useSWR<Automation[]>(
    userId ? `/api/automations?userId=${userId}` : null,
    fetcher
  )
  const automations = Array.isArray(automationsData) ? automationsData : []
  const platformAutomations = automations.filter((a) => (a.platform || "instagram") === platform)

  // Fetch recent activity and metrics for this specific platform
  const { data: statsData, isLoading: isStatsLoading } = useSWR(
    userId ? `/api/dashboard/stats?userId=${userId}&platform=${platform}` : null,
    fetcher
  )
  const recentActivity = statsData?.recentActivity || []
  // Disconnect handler
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [pendingDisconnect, setPendingDisconnect] = useState<{ id: string; name: string } | null>(null)

  const handleConfirmDisconnect = async () => {
    if (!pendingDisconnect) return
    const connectionId = pendingDisconnect.id
    const targetName = pendingDisconnect.name
    setDeletingId(connectionId)
    try {
      const res = await fetch(`/api/user/connections?id=${connectionId}`, { method: "DELETE" })
      if (res.ok) {
        toast.success(fillSlots(tr("Disconnected {name}. Automations stopped."), { name: targetName }))
        await mutateConnections()
        if (displayedConnections.length <= 1) {
          router.push("/dashboard/connected-platforms")
        }
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || "Failed to disconnect")
      }
    } catch (err) {
      console.error("Disconnect failed:", err)
      toast.error(tr("Failed to disconnect"))
    } finally {
      setDeletingId(null)
      setPendingDisconnect(null)
    }
  }

  // Loading state
  if (isSessionLoading || isConnLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 text-white/20 animate-spin" />
      </div>
    )
  }

  // Invalid platform
  if (!config) {
    return (
      <div className="p-8 max-w-5xl mx-auto space-y-6">
        <div className="text-center py-12">
          <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">{tr("Unknown Platform")}</h2>
          <p className="text-neutral-400 text-sm mb-6">
            {trf("“{platform}” is not a supported platform.", { platform })}
          </p>
          <Link
            href="/dashboard/connected-platforms"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-sm transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> {tr("Back to Connected Platforms")}
          </Link>
        </div>
      </div>
    )
  }

  // Not connected — show empty state
  if (!isConnected) {
    return (
      <div className="p-8 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center gap-3 mb-6">
          <Link
            href="/dashboard/connected-platforms"
            className="p-2 rounded-lg hover:bg-white/5 text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <ChannelBadge channel={platform} size="lg" className="w-10 h-10" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">{config.name}</h1>
            <p className="text-neutral-400 text-sm">{config.description}</p>
          </div>
        </div>
        <ConnectPlatformEmptyState description={fillSlots(tr("You need to connect your {name} account first."), { name: config.name })} />
      </div>
    )
  }

  const isLoading = isAutoLoading || isStatsLoading

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/connected-platforms"
            className="p-2 rounded-lg hover:bg-white/5 text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex items-center gap-3">
            <ChannelBadge channel={platform} size="lg" className="w-12 h-12" />
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">{trf("{name} Dashboard", { name: config.name })}</h1>
              <p className="text-neutral-400 text-sm">{config.description}</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/dashboard/automations?platform=${platform}`}
            className="flex items-center gap-2 px-4 py-2 bg-[#e5a93c] hover:bg-[#d4952b] text-black rounded-lg text-sm font-bold transition-all"
          >
            <Zap className="w-4 h-4" />
            {tr("New Rule")}
          </Link>
        </div>
      </div>

      {/* Connection Details */}
      <div className={`rounded-[16px] border ${colors.border} bg-[#0b0b0a] p-6`}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-400" />
            {tr("Connected Accounts")}
          </h2>
          <span className={`text-xs px-2 py-1 rounded-full ${colors.badge}`}>
            {trf("Accounts: {n}", { n: displayedConnections.length })}
          </span>
        </div>
        {platform === "webchat" && (
          <p className="mt-4 text-xs text-neutral-400 leading-relaxed">
            {tr("Copy the embed snippet from Connected Platforms. Visitors poll this server. They never receive another visitor's messages.")}
          </p>
        )}
        {platform === "telegram" && (
          <div className="mt-4 space-y-2">
            <p className="text-xs text-neutral-400 leading-relaxed">
              {trf("Telegram bot automations listen to incoming user messages, commands (e.g. {start}, {help}), and question keywords. Replies and AI Agent conversations stream instantly via Telegram Webhooks.", {
                start: <code>/start</code>,
                help: <code>/help</code>,
              })}
            </p>
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <Link
                href="/dashboard/automations?platform=telegram&intent=telegram_welcome"
                className="text-xs px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white transition-colors"
              >
                {tr("+ Welcome message (/start)")}
              </Link>
              <Link
                href="/dashboard/automations?platform=telegram&intent=telegram_faq"
                className="text-xs px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white transition-colors"
              >
                {tr("+ FAQ responder")}
              </Link>
              <Link
                href="/dashboard/ai-engine"
                className="text-xs px-2.5 py-1.5 rounded-lg bg-[#e5a93c]/20 hover:bg-[#e5a93c]/30 text-[#e5a93c] transition-colors"
              >
                {tr("Configure AI Agent for Telegram")}
              </Link>
            </div>
          </div>
        )}
        <div className="space-y-3">
          {displayedConnections.map((conn: any) => (
            <div key={conn.id} className="flex items-center justify-between bg-white/[0.03] p-4 rounded-[16px] border border-white/5">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full ${colors.bg} flex items-center justify-center ${colors.text}`}>
                  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path d={config.icon} />
                  </svg>
                </div>
                <div>
                  <p className="text-sm text-white font-medium">
                    {conn.metadata?.username || conn.metadata?.name || conn.page_id}
                  </p>
                  <p className="text-[12px] text-neutral-500">
                    {conn.metadata?.is_user_profile
                      ? tr("Facebook User Profile")
                      : conn.platforms?.length > 1
                      ? "Facebook & Messenger"
                      : conn.platform}{" "}
                    · {tr("Connected")} {conn.connected_at ? new Date(conn.connected_at).toLocaleDateString() : ""}
                  </p>
                </div>
              </div>
              <button
                onClick={() =>
                  setPendingDisconnect({
                    id: conn.id,
                    name: conn.metadata?.username || conn.metadata?.name || conn.page_id || config.name,
                  })
                }
                disabled={deletingId === conn.id}
                className="flex items-center gap-2 px-3 py-1.5 text-red-400 hover:bg-red-500/10 rounded-lg text-xs transition-colors"
              >
                {deletingId === conn.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                {tr("Disconnect")}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-5 bg-[#0b0b0a] border-white/10">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-[#e5a93c]" />
            <span className="text-xs text-neutral-500">{tr("Automations")}</span>
          </div>
          <p className="text-2xl font-bold tabular-nums text-white">{platformAutomations.length}</p>
        </Card>
        <Card className="p-5 bg-[#0b0b0a] border-white/10">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-green-400" />
            <span className="text-xs text-neutral-500">{tr("Active")}</span>
          </div>
          <p className="text-2xl font-bold tabular-nums text-white">
            {platformAutomations.filter((a) => a.is_active).length}
          </p>
        </Card>
        <Card className="p-5 bg-[#0b0b0a] border-white/10">
          <div className="flex items-center gap-2 mb-3">
            <MessageCircle className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-neutral-500">{tr("Messages")}</span>
          </div>
          <p className="text-2xl font-bold tabular-nums text-white">
            {statsData?.metrics?.messagesSent || 0}
          </p>
        </Card>
        <Card className="p-5 bg-[#0b0b0a] border-white/10">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-purple-400" />
            <span className="text-xs text-neutral-500">{tr("Audience")}</span>
          </div>
          <p className="text-2xl font-bold tabular-nums text-white">
            {statsData?.metrics?.audienceReached || 0}
          </p>
        </Card>
      </div>

      {/* Automations List */}
      <div className="rounded-[16px] border border-white/10 bg-[#0b0b0a] p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#e5a93c]" />
            {trf("{name} automations", { name: config.name })}
          </h2>
          <Link href={`/dashboard/automations?platform=${platform}`} className="text-xs text-[#e5a93c] hover:underline">
            {tr("View All →")}
          </Link>
        </div>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-neutral-500" />
          </div>
        ) : platformAutomations.length > 0 ? (
          <div className="space-y-3">
            {platformAutomations.slice(0, 5).map((auto) => (
              <div key={auto.id} className="flex items-center justify-between p-4 bg-white/[0.02] rounded-[16px] border border-white/5 hover:bg-white/[0.04] transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg ${auto.is_active ? "bg-green-500/10 text-green-400" : "bg-white/5 text-neutral-500"} flex items-center justify-center`}>
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm text-white font-medium">{auto.name || auto.trigger_value || tr("Untitled Rule")}</p>
                    <p className="text-[12px] text-neutral-500">
                      {triggerLabel(auto.trigger_source)} · {triggerLabel(auto.trigger_type)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[12px] px-2 py-1 rounded-full ${auto.is_active ? "bg-green-500/10 text-green-400" : "bg-white/5 text-neutral-500"}`}>
                    {auto.is_active ? tr("Active") : tr("Paused")}
                  </span>
                </div>
              </div>
            ))}
            {platformAutomations.length > 5 && (
              <Link href={`/dashboard/automations?platform=${platform}`} className="block text-center text-xs text-neutral-500 hover:text-white py-2 transition-colors">
                {trf("+ {n} more", { n: platformAutomations.length - 5 })}
              </Link>
            )}
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-neutral-500 text-sm mb-3">{trf("No automations for {name} yet", { name: config.name })}</p>
            <Link
              href={`/dashboard/automations?platform=${platform}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-lg text-xs transition-colors"
            >
              <Zap className="w-3.5 h-3.5" /> {tr("Create First Rule")}
            </Link>
          </div>
        )}
      </div>

      {/* Recent Activity */}
      <div className="rounded-[16px] border border-white/10 bg-[#0b0b0a] p-6">
        <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-5">
          <BarChart3 className="w-5 h-5 text-[#e5a93c]" />
          {tr("Recent Activity")}
        </h2>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-neutral-500" />
          </div>
        ) : recentActivity.length > 0 ? (
          <div className="space-y-3">
            {recentActivity.slice(0, 8).map((event: any) => (
              <div key={event.id} className="flex items-center gap-3 p-3 rounded-lg hover:bg-white/5 transition-colors">
                <div className="w-8 h-8 rounded-full bg-[#e5a93c]/10 flex items-center justify-center text-[#e5a93c] shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-white truncate">{event.content}</p>
                  <p className="text-[12px] text-neutral-500">
                    {new Date(event.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-neutral-500 text-sm">{trf("No recent activity for {name}", { name: config.name })}</p>
          </div>
        )}
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <Link href={`/dashboard/automations?platform=${platform}`} className="p-5 rounded-[16px] border border-white/10 bg-[#0b0b0a] hover:border-white/20 transition-colors group">
          <Zap className="w-6 h-6 text-neutral-400 group-hover:text-[#e5a93c] mb-3 transition-colors" />
          <p className="text-sm text-white font-medium">{tr("Automations")}</p>
          <p className="text-xs text-neutral-500">{trf("Manage rules for {name}", { name: config.name })}</p>
        </Link>
        <Link href={`/dashboard/inbox?platform=${platform}`} className="p-5 rounded-[16px] border border-white/10 bg-[#0b0b0a] hover:border-white/20 transition-colors group">
          <MessageCircle className="w-6 h-6 text-neutral-400 group-hover:text-[#e5a93c] mb-3 transition-colors" />
          <p className="text-sm text-white font-medium">{tr("Inbox")}</p>
          <p className="text-xs text-neutral-500">{trf("View {name} conversations", { name: config.name })}</p>
        </Link>
        <Link href="/dashboard/connected-platforms" className="p-5 rounded-[16px] border border-white/10 bg-[#0b0b0a] hover:border-white/20 transition-colors group">
          <Settings className="w-6 h-6 text-neutral-400 group-hover:text-[#e5a93c] mb-3 transition-colors" />
          <p className="text-sm text-white font-medium">{tr("Settings")}</p>
          <p className="text-xs text-neutral-500">{tr("Manage connections")}</p>
        </Link>
      </div>

      {/* Disconnect Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingDisconnect)}
        onOpenChange={(open) => !open && setPendingDisconnect(null)}
        title={fillSlots(tr("Disconnect {name}?"), { name: pendingDisconnect?.name || config.name })}
        description={tr("Automations on this account will stop immediately and new DMs will not arrive.")}
        confirmLabel={tr("Disconnect account")}
        variant="destructive"
        loading={Boolean(deletingId)}
        onConfirm={handleConfirmDisconnect}
      />
    </div>
  )
}
