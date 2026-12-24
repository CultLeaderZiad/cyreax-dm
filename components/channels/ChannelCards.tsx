"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import {
  ExternalLink,
  Plus,
  RefreshCw,
  Check,
  Radio,
  FileCode,
  Shield,
  HelpCircle,
  Settings,
  Sliders,
  Send,
  Loader2,
} from "lucide-react"
import { Pill } from "@/components/ui/Pill"
import { Button, HoldToConfirm } from "@/components/ui/button"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { BRAND } from "@/lib/brand"
import { CopyButton } from "@/components/ui/CopyButton"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { TelegramGuide } from "@/components/channels/TelegramGuide"
import { TelegramTest } from "@/components/channels/TelegramTest"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { TELEGRAM_TOKEN_HELP, TELEGRAM_TOKEN_PATTERN } from "@/lib/telegram-token"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

interface Connection {
  id: string
  platform: string
  page_id?: string
  external_account_id?: string
  account_name?: string
  username?: string
  reconnect_required?: boolean
  status?: string
  phone_number_id?: string
  metadata?: any
  [key: string]: any
}

interface ChannelCardsProps {
  connections?: Connection[]
  onConnectInstagram?: () => void
  onConnectFacebook?: () => void
  onConnectTelegram?: () => void
  onDisconnect?: (id: string) => void
  onRefresh?: () => void
}

export function ChannelCards({
  connections = [],
  onConnectInstagram,
  onConnectFacebook,
  onConnectTelegram,
  onDisconnect,
  onRefresh,
}: ChannelCardsProps) {
  const { tr, trf } = useTr()
  const router = useRouter()

  // Dynamic connection filtering
  const igConnection = connections.find((c) => c.platform === "instagram")
  const fbConnections = connections.filter((c) => c.platform === "facebook")
  const tgConnection = connections.find((c) => c.platform === "telegram")

  // Telegram setup
  const [telegramModalOpen, setTelegramModalOpen] = useState(false)
  /** The bot is saved: the same window now tests it. */
  const [telegramTesting, setTelegramTesting] = useState(false)
  const isAr = useLanguage().language === "ar"
  const say = (ar: string, en: string) => (isAr ? ar : en)
  const [telegramToken, setTelegramToken] = useState("")
  const [telegramConnecting, setTelegramConnecting] = useState(false)
  const [telegramDisconnected, setTelegramDisconnected] = useState(false)

  // Facebook setup
  const [facebookModalOpen, setFacebookModalOpen] = useState(false)
  const [facebookPageIdInput, setFacebookPageIdInput] = useState("")
  const [facebookPageNameInput, setFacebookPageNameInput] = useState("")
  const [facebookAddingById, setFacebookAddingById] = useState(false)

  // Webchat widget
  const [widgetModalOpen, setWidgetModalOpen] = useState(false)
  const [widgetGuideOpen, setWidgetGuideOpen] = useState(false)
  const [widgetColor, setWidgetColor] = useState("#C9974C")
  const [widgetGreeting, setWidgetGreeting] = useState("Hello! How can we help you today?")

  const { data: widgetData } = useSWR("/api/webchat/widget", fetcher)
  const activeWidget = widgetData?.widgets?.[0]
  const scriptCode =
    activeWidget?.snippet ||
    `<script src="${BRAND.appUrl}/widget.js" data-cyreax-key="${activeWidget?.public_key || 'live'}" async></script>`

  // Disconnect handler
  const handleDisconnect = async (id: string, name: string) => {
    if (onDisconnect) {
      onDisconnect(id)
      return
    }
    try {
      const res = await fetch(`/api/user/connections?id=${id}`, { method: "DELETE" })
      if (res.ok) {
        toast.success(fillSlots(tr("Disconnected {name}"), { name }))
        onRefresh?.()
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || "Failed to disconnect")
      }
    } catch {
      toast.error(tr("Network error disconnecting"))
    }
  }

  // Connect Telegram handler
  const handleSaveTelegram = async () => {
    if (!telegramToken.trim()) {
      toast.error(tr("Please enter a bot token from @BotFather"))
      return
    }
    if (!TELEGRAM_TOKEN_PATTERN.test(telegramToken.trim())) {
      toast.error(say("التوكن ده مش كامل. شكله رقم، وبعده نقطتين، وبعدهم حروف كتير. انسخه كله من @BotFather.", TELEGRAM_TOKEN_HELP))
      return
    }

    setTelegramConnecting(true)
    try {
      const res = await fetch("/api/telegram/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botToken: telegramToken.trim() }),
      })
      const data = await res.json()
      if (res.ok) {
        setTelegramTesting(true)
        setTelegramDisconnected(false)
        setTelegramToken("")
        onRefresh?.()
      } else {
        toast.error(say("تليجرام مقبلش البوت ده. انسخ التوكن تاني من @BotFather وجرّب.", data.error || "Telegram did not accept this bot. Copy the token again from @BotFather."))
      }
    } catch {
      toast.error(tr("Network error connecting Telegram bot"))
    } finally {
      setTelegramConnecting(false)
    }
  }

  // Connect Facebook Page by ID handler
  const handleConnectPageById = async () => {
    if (!facebookPageIdInput.trim()) {
      toast.error(tr("Please enter a valid Facebook Page ID"))
      return
    }

    setFacebookAddingById(true)
    try {
      const res = await fetch("/api/facebook/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          page_id: facebookPageIdInput.trim(),
          name: facebookPageNameInput.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        toast.success(fillSlots(tr("Connected Facebook page {name}"), { name: data.page?.name || facebookPageIdInput }))
        setFacebookModalOpen(false)
        setFacebookPageIdInput("")
        setFacebookPageNameInput("")
        onRefresh?.()
      } else {
        toast.error(data.error || tr("Failed to connect Facebook page"))
      }
    } catch {
      toast.error(tr("Network error connecting Facebook page"))
    } finally {
      setFacebookAddingById(false)
    }
  }

  return (
    <>
      {/* Card Grid (responsive: 1 col < 768, 2 cols 768-1279, 3 cols >= 1280) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 select-none">
        {/* 1. Instagram Card */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 flex flex-col justify-between min-h-[176px] space-y-3.5">
          <div className="space-y-3">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <ChannelBadge channel="instagram" size="md" />
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--t1)]">{tr("Instagram")}</h3>
                  <p className="text-[12px] text-[var(--t3)]">{tr("Comments, DMs, stories")}</p>
                </div>
              </div>
              {igConnection ? (
                <Pill variant="green" dot>
                  {tr("Live")}
                </Pill>
              ) : (
                <Pill variant="neutral" dot={false}>
                  {tr("Not connected")}
                </Pill>
              )}
            </div>

            {/* Connected Account or Empty State */}
            {igConnection ? (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-full bg-[var(--s3)] border border-[var(--line2)] flex items-center justify-center tabular-nums text-[12px] font-semibold text-[var(--t1)] shrink-0">
                    {(igConnection.metadata?.username || "I")[0].toUpperCase()}
                  </div>
                  <span className="text-[12px] font-medium text-[var(--t1)] truncate">
                    @{igConnection.metadata?.username || "instagram_user"}
                  </span>
                </div>
                <span className="text-[12px] text-[var(--t3)] tabular-nums shrink-0">
                  {tr("Active")}
                </span>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[var(--line2)] p-2.5 text-center text-[12px] text-[var(--t3)]">
                {tr("No Instagram account connected. Connect to automate comments & DMs.")}
              </div>
            )}

            {igConnection?.reconnect_required && (
              <p className="text-[12px] font-medium text-[var(--red)]">{tr("Reconnect required")}</p>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
            {igConnection ? (
              <Button
                variant="gold"
                size="sm"
                onClick={() => {
                  window.location.href = "/api/instagram/auth"
                }}
                className="h-[28px] px-3 text-[12px] gap-1.5 font-semibold"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{tr("Reconnect")}</span>
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  window.location.href = "/api/instagram/auth"
                }}
                className="h-[28px] px-3 text-[12px] gap-1.5 font-semibold"
              >
                <span>{tr("Connect Instagram")}</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push("/dashboard/platforms/instagram")}
              className="h-[28px] px-2.5 text-[12px] font-medium"
            >
              {tr("Manage")}
            </Button>
          </div>
        </div>

        {/* 2. Facebook & Messenger Card */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 flex flex-col justify-between min-h-[176px] space-y-3.5">
          <div className="space-y-3">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <ChannelBadge channel="facebook" size="md" />
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--t1)]">
                    {tr("Facebook & Messenger")}
                  </h3>
                  <p className="text-[12px] text-[var(--t3)]">{tr("Page comments and Messenger")}</p>
                </div>
              </div>
              {fbConnections.length > 0 ? (
                <Pill variant="green" dot>
                  {tr("Live")}
                </Pill>
              ) : (
                <Pill variant="neutral" dot={false}>
                  {tr("Not connected")}
                </Pill>
              )}
            </div>

            {/* Connected Pages or Empty State */}
            {fbConnections.length > 0 ? (
              <div className="space-y-1.5 max-h-[110px] overflow-y-auto">
                {fbConnections.map((page) => {
                  const isUser = page.metadata?.is_user_profile
                  const isPending = page.metadata?.status === "pending_confirmation"
                  return (
                    <div
                      key={page.id}
                      className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-2 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-5 h-5 rounded-full bg-[var(--s3)] border border-[var(--line2)] flex items-center justify-center tabular-nums text-[12px] font-semibold text-[var(--t1)] shrink-0">
                          {(page.metadata?.name || page.page_id || "F")[0].toUpperCase()}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[12px] font-medium text-[var(--t1)] truncate">
                              {page.metadata?.name || `Facebook ${page.page_id}`}
                            </span>
                            {page.reconnect_required && (
                              <span className="text-[12px] px-1.5 py-0.5 rounded bg-[var(--redbg)] text-[var(--red)] font-medium shrink-0" title={tr("Meta rejected this token. Disconnect and connect again.")}>{tr("Reconnect required")}</span>
                            )}
                            {isPending && (
                              <span className="text-[12px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-medium shrink-0">
                                {tr("Pending")}
                              </span>
                            )}
                            {isUser && (
                              <span className="text-[12px] px-1.5 py-0.2 rounded bg-white/10 text-neutral-300 tabular-nums shrink-0">
                                {tr("User Account")}
                              </span>
                            )}
                          </div>
                          <span className="text-[12px] text-[var(--t3)] tabular-nums truncate">
                            {trf("ID: {id} · Associated with main account", { id: page.metadata?.facebook_id || page.page_id })}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <ChannelBadge channel="facebook" size="sm" className="w-4 h-4 rounded-full" />
                        <ChannelBadge channel="messenger" size="sm" className="w-4 h-4 rounded-full" />
                        <button
                          onClick={() => handleDisconnect(page.id, page.metadata?.name || "Facebook Page")}
                          title={tr("Disconnect page")}
                          className="text-[12px] text-[var(--t4)] hover:text-red-400 p-0.5 ms-1 transition-colors"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[var(--line2)] p-2.5 text-center text-[12px] text-[var(--t3)]">
                {tr("No Facebook pages connected. Connect a page to start automating comments and Messenger.")}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setFacebookModalOpen(true)}
              className="h-[28px] px-2.5 text-[12px] font-medium gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>{tr("Add page")}</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push("/dashboard/platforms/facebook")}
              className="h-[28px] px-2.5 text-[12px] font-medium"
            >
              {tr("Manage")}
            </Button>
          </div>
        </div>

        {/* 3. Telegram Card */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 flex flex-col justify-between min-h-[176px] space-y-3.5">
          <div className="space-y-3">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <ChannelBadge channel="telegram" size="md" />
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--t1)]">{tr("Telegram")}</h3>
                  <p className="text-[12px] text-[var(--t3)]">{tr("Bot DMs and channel broadcasts")}</p>
                </div>
              </div>
              {tgConnection && !telegramDisconnected ? (
                <Pill variant="green" dot>
                  {tr("Live")}
                </Pill>
              ) : (
                <Pill variant="neutral" dot={false}>
                  {tr("Not connected")}
                </Pill>
              )}
            </div>

            {/* Connected Bot or Empty State */}
            {tgConnection && !telegramDisconnected ? (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-full bg-[var(--s3)] border border-[var(--line2)] flex items-center justify-center tabular-nums text-[12px] font-semibold text-[var(--t1)] shrink-0">
                    B
                  </div>
                  <span className="text-[12px] font-medium text-[var(--t1)] truncate">
                    @{tgConnection.metadata?.username || tgConnection.page_id || "TelegramBot"}
                  </span>
                </div>

                <HoldToConfirm
                  label={tr("Hold to disconnect")}
                  confirmingLabel="Disconnecting..."
                  undoMessage="Telegram bot disconnected."
                  onConfirm={() => {
                    handleDisconnect(tgConnection.id, tgConnection.metadata?.username || "Telegram bot")
                  }}
                  className="h-[26px] px-2 text-[12px] shrink-0"
                />
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[var(--line2)] p-2.5 text-center text-[12px] text-[var(--t3)]">
                {tr("No bot connected. Add your bot token to start receiving messages.")}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => { setTelegramTesting(false); setTelegramModalOpen(true) }}
              className="h-[28px] px-2.5 text-[12px] font-medium gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>{tr("Add bot")}</span>
            </Button>

            {tgConnection && !telegramDisconnected && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => { setTelegramTesting(true); setTelegramModalOpen(true) }}
                className="h-[28px] px-2.5 text-[12px] font-medium gap-1"
              >
                <Send className="w-3 h-3" />
                <span>{say("جرّب البوت", "Test")}</span>
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push("/dashboard/platforms/telegram")}
              className="h-[28px] px-2.5 text-[12px] font-medium"
            >
              {tr("Manage")}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.open("https://t.me/BotFather", "_blank")}
              className="h-[28px] px-2 text-[12px] font-medium gap-1"
            >
              <span>@BotFather</span>
              <ExternalLink className="w-3 h-3 text-[var(--t3)]" />
            </Button>
          </div>
        </div>

        {/* 4. Website Chat Card */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 flex flex-col justify-between min-h-[176px] space-y-3.5">
          <div className="space-y-3">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <ChannelBadge channel="webchat" size="md" />
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--t1)]">{tr("Website chat")}</h3>
                  <p className="text-[12px] text-[var(--t3)]">{tr("Embeddable web chat widget")}</p>
                </div>
              </div>
              {activeWidget && activeWidget.enabled ? (
                <Pill variant="green" dot>
                  {tr("Live")}
                </Pill>
              ) : (
                <Pill variant="neutral" dot={false}>
                  {tr("Ready to embed")}
                </Pill>
              )}
            </div>

            {/* Script Snippet Block with CopyButton */}
            <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-2 font-mono text-[12px] text-[var(--t2)] flex items-center justify-between gap-2 overflow-hidden">
              <code dir="ltr" className="truncate max-w-[210px] text-[var(--t3)] select-all">
                {scriptCode}
              </code>
              <CopyButton value={scriptCode} label={tr("embed script")} />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWidgetModalOpen(true)}
              className="h-[28px] px-2.5 text-[12px] font-medium"
            >
              {tr("Customize")}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push("/dashboard/platforms/webchat")}
              className="h-[28px] px-2.5 text-[12px] font-medium"
            >
              {tr("Manage")}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWidgetGuideOpen(true)}
              className="h-[28px] px-2 text-[12px] font-medium"
            >
              {tr("Guide")}
            </Button>
          </div>
        </div>
      </div>

      {/* Telegram Add Bot Modal */}
      <Dialog open={telegramModalOpen} onOpenChange={setTelegramModalOpen}>
        <DialogContent className="sm:max-w-md bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {telegramTesting ? say("البوت اتربط", "The bot is connected") : tr("Connect Telegram Bot")}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--t3)]">
              {telegramTesting ? say("جرّبه دلوقتي، وبعدها اكتب أول رد أوتوماتيك.", "Test it now, then write its first automatic reply.") : tr("Provide your HTTP API token from BotFather to enable 2-way Telegram messaging.")}
            </DialogDescription>
          </DialogHeader>

          {telegramTesting ? <TelegramTest /> : <div className="space-y-3 py-2">
            <div>
              <label className="text-[12px] text-[var(--t2)] font-medium block mb-1">
                {tr("Telegram Bot Token")}
              </label>
              <input
                type="password"
                value={telegramToken}
                onChange={(e) => setTelegramToken(e.target.value)}
                placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                className="w-full h-8 bg-[var(--s2)] border border-[var(--line)] rounded-[6px] px-2.5 text-xs text-[var(--t1)] focus:outline-none"
              />
            </div>
            <TelegramGuide />
          </div>}

          <DialogFooter className="gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTelegramModalOpen(false)}
              className="h-[28px] text-xs"
            >
              {telegramTesting ? say("تمام", "Done") : tr("Cancel")}
            </Button>
            {telegramTesting ? (
              <Button variant="default" size="sm" onClick={() => router.push("/dashboard/automations?channel=telegram")} className="text-xs font-medium">
                {say("اكتب أول رد", "Write the first reply")}
              </Button>
            ) : (
            <Button
              variant="default"
              size="sm"
              onClick={handleSaveTelegram}
              disabled={telegramConnecting}
              className="h-[28px] text-xs font-medium"
            >
              {telegramConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : say("احفظ وجرّب", "Save and test")}
            </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Facebook Add Page Modal */}
      <Dialog open={facebookModalOpen} onOpenChange={setFacebookModalOpen}>
        <DialogContent className="sm:max-w-md bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {tr("Add Facebook & Messenger Page")}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--t3)]">
              {tr("Connect additional pages associated with your Meta Business account.")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs text-[var(--t2)]">
            <p className="leading-relaxed">
              {tr("Connect additional Facebook pages to automate comments and Messenger. All connected pages are associated with your main account.")}
            </p>

            <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-3 space-y-2.5">
              <span className="text-[12px] font-semibold text-[var(--t1)] block">{tr("Link Page by ID")}</span>
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder={tr("Facebook Page ID (e.g. 61595813917573)")}
                  value={facebookPageIdInput}
                  onChange={(e) => setFacebookPageIdInput(e.target.value)}
                  className="w-full h-8 bg-[var(--s3)] border border-[var(--line)] rounded-[6px] px-2.5 text-xs text-[var(--t1)] font-mono placeholder:text-[var(--t4)] focus:outline-none"
                />
                <input
                  type="text"
                  placeholder={tr("Page Name (e.g. Cultleaderzoz Connected Page)")}
                  value={facebookPageNameInput}
                  onChange={(e) => setFacebookPageNameInput(e.target.value)}
                  className="w-full h-8 bg-[var(--s3)] border border-[var(--line)] rounded-[6px] px-2.5 text-xs text-[var(--t1)] placeholder:text-[var(--t4)] focus:outline-none"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConnectPageById}
                  disabled={facebookAddingById || !facebookPageIdInput.trim()}
                  className="h-[28px] text-xs font-medium w-full"
                >
                  {facebookAddingById ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : tr("Link Page to Main Account")}
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[12px] text-[var(--t4)]">
              <div className="h-px bg-[var(--line)] flex-1" />
              <span>{tr("OR CONNECT VIA FACEBOOK LOGIN")}</span>
              <div className="h-px bg-[var(--line)] flex-1" />
            </div>

            <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-2.5 text-[12px] text-[var(--t3)] space-y-1">
              <div>✓ {tr("Automatically loads all Pages managed by your Facebook user profile")}</div>
              <div>✓ {tr("Enables instant Messenger and comment automation")}</div>
              <div className="text-[12px] text-[var(--gold)] pt-0.5">
                💡 <em>{tr("Make sure you are switched to the personal Facebook account that manages your Facebook Business Pages when authorizing.")}</em>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setFacebookModalOpen(false)}
              className="h-[28px] text-xs"
            >
              {tr("Cancel")}
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={() => {
                setFacebookModalOpen(false)
                if (onConnectFacebook) {
                  onConnectFacebook()
                } else {
                  window.location.href = "/api/facebook/auth"
                }
              }}
              className="h-[28px] text-xs font-medium"
            >
              {tr("Continue to Facebook")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Website Chat Widget Customizer */}
      <Dialog open={widgetModalOpen} onOpenChange={setWidgetModalOpen}>
        <DialogContent className="sm:max-w-md bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {tr("Customize Website Chat Widget")}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--t3)]">
              {tr("Adjust widget appearance and initial greeting for your website.")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="text-[12px] text-[var(--t2)] font-medium block mb-1">
                {tr("Accent Color")}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={widgetColor}
                  onChange={(e) => setWidgetColor(e.target.value)}
                  className="w-8 h-8 rounded border border-[var(--line)] bg-transparent cursor-pointer"
                />
                <span className="tabular-nums text-xs text-[var(--t3)]">{widgetColor}</span>
              </div>
            </div>

            <div>
              <label className="text-[12px] text-[var(--t2)] font-medium block mb-1">
                {tr("Welcome Greeting")}
              </label>
              <textarea
                rows={2}
                value={widgetGreeting}
                onChange={(e) => setWidgetGreeting(e.target.value)}
                className="w-full bg-[var(--s2)] border border-[var(--line)] rounded-[6px] p-2 text-xs text-[var(--t1)] focus:outline-none resize-none leading-relaxed"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWidgetModalOpen(false)}
              className="h-[28px] text-xs"
            >
              {tr("Cancel")}
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={() => {
                setWidgetModalOpen(false)
                toast.success(tr("Widget settings saved!"))
              }}
              className="h-[28px] text-xs font-medium"
            >
              {tr("Save settings")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Website Chat Install Guide */}
      <Dialog open={widgetGuideOpen} onOpenChange={setWidgetGuideOpen}>
        <DialogContent className="sm:max-w-md bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {tr("Install Chat Widget")}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--t3)]">
              {trf("Copy and paste the snippet right before the {tag} tag.", { tag: <bdi dir="ltr">&lt;/body&gt;</bdi> })}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs text-[var(--t2)]">
            <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-2.5 font-mono text-[12px] text-[var(--t1)] flex items-center justify-between">
              <code dir="ltr">{scriptCode}</code>
              <CopyButton value={scriptCode} label={tr("code snippet")} />
            </div>

            <div className="space-y-1.5 text-[12px] text-[var(--t3)]">
              <p>• <strong>{tr("Shopify:")}</strong> <bdi dir="ltr">Online Store → Themes → Edit code → theme.liquid</bdi></p>
              <p>• <strong>{tr("Salla / Zid:")}</strong> {tr("App store custom script settings")}</p>
              <p>• <strong>{tr("WordPress:")}</strong> {tr("Install Header and Footer Scripts plugin")}</p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWidgetGuideOpen(false)}
              className="h-[28px] text-xs"
            >
              {tr("Done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
