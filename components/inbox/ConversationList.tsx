"use client"

import Link from "next/link"
import { useEffect, useState, useRef, useMemo, useCallback } from "react"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import { Bot, Check, ChevronDown, Clock, MessageSquare, Search, SlidersHorizontal, UserRound, X } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Conversation } from "@/types/db"
import { mutate as globalMutate } from "swr"
import { useConversations } from "@/hooks/use-conversations"
import { useNow } from "@/hooks/use-now"
import { byDeadline, replyWindow } from "@/lib/inbox/reply-window"
import { ReplyWindowMeter } from "@/components/inbox/ReplyWindowMeter"
import { ConversationListSkeleton } from "@/components/ui/DashboardSkeleton"
import { EmptyState } from "@/components/ui/EmptyState"
import { ChannelBadge, type ChannelType } from "@/components/ui/ChannelBadge"
import { ContactAvatar, avatarSrc } from "@/components/ui/ContactAvatar"
import { Tag } from "@/components/ui/Tag"
import { displayName } from "@/lib/ui/contactName"
import { formatMessagePreview } from "@/lib/ui/eventLabels"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { useInstagramSession } from "@/hooks/use-instagram-session"
import { ConversationContextMenu } from "@/components/nav"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

interface ConversationListProps {
  /** The view a link asked for, such as "closing" from the overview. */
  initialView?: InboxView
  userId: string
  selectedId: string | null
  onSelect: (id: string, username: string, recipientId: string, platform: string) => void
}

const VIEWS = ["open", "needs_human", "mine", "closing", "unassigned", "ai", "snoozed", "done"] as const
export type InboxView = (typeof VIEWS)[number]

export function parseInboxView(value: string | null): InboxView {
  return VIEWS.includes(value as InboxView) ? (value as InboxView) : "open"
}

const normalizePlatform = (p?: string | null) => {
  const v = (p || "instagram").toLowerCase()
  return v === "facebook" ? "messenger" : v
}

const CHANNEL_LABELS: Record<string, string> = {
  instagram: "Instagram",
  messenger: "Messenger",
  telegram: "Telegram",
  webchat: "Website chat",
}

function formatRelativeTime(dateStr: string | undefined, ar: boolean): string {
  if (!dateStr) return ""
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return ""
  const now = new Date()
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (diffSec < 60) return ar ? "الآن" : "now"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}${ar ? " د" : "m"}`
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `${diffHours}${ar ? " س" : "h"}`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays}${ar ? " ي" : "d"}`
  return date.toLocaleDateString(ar ? "ar-EG" : "en-GB", { month: "short", day: "numeric" })
}

export function ConversationList({ userId, selectedId, onSelect, initialView = "open" }: ConversationListProps) {
  const { tr, trf } = useTr()
  const { language } = useLanguage()
  const isAr = language === "ar"
  const { accountId } = useInstagramSession()

  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedChannel, setSelectedChannel] = useState<string>("all")
  const [activeTab, setActiveTab] = useState<InboxView>(initialView)
  useEffect(() => setActiveTab(initialView), [initialView])
  const now = useNow()

  const { conversations: rawConversations, isLoading: loading } = useConversations(Boolean(userId))
  const refresh = useCallback(() => {
    void globalMutate((key) => typeof key === "string" && key.startsWith("/api/inbox/conversations"))
  }, [])

  const isOpen = (c: Conversation) => (c.status || "open") === "open"

  // One inbox per channel, always listed, so an empty one says so instead of disappearing.
  const channelTabs = useMemo(() => {
    const counts = new Map<string, { total: number; unread: number }>(
      ["instagram", "messenger", "telegram", "webchat"].map((key) => [key, { total: 0, unread: 0 }]),
    )
    for (const c of rawConversations) {
      const key = normalizePlatform(c.platform)
      const entry = counts.get(key) || { total: 0, unread: 0 }
      entry.total += 1
      if (c.unread && isOpen(c)) entry.unread += 1
      counts.set(key, entry)
    }
    return Array.from(counts.entries()).map(([value, v]) => ({ value, label: CHANNEL_LABELS[value] || value, ...v }))
  }, [rawConversations])

  // Filter conversations
  const filteredConversations = useMemo(() => {
    const list = rawConversations.filter((c) => {
      if (selectedChannel !== "all" && normalizePlatform(c.platform) !== selectedChannel) return false
      if (activeTab === "done" ? c.status !== "resolved" : activeTab === "snoozed" ? c.status !== "snoozed" : !isOpen(c)) return false
      if (activeTab === "closing" && !replyWindow(c, now)) return false
      if (activeTab === "needs_human" && !c.bot_paused) return false
      if (activeTab === "mine" && !(accountId && c.assigned_to === accountId)) return false
      if (activeTab === "unassigned" && c.assigned_to) return false
      if (activeTab === "ai" && c.bot_paused) return false

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchUser = c.recipient_username?.toLowerCase().includes(q)
        const matchPreview = c.last_message_preview?.toLowerCase().includes(q)
        if (!matchUser && !matchPreview) return false
      }
      return true
    })
    return activeTab === "closing" ? byDeadline(list, now).map((row) => row.item) : list
  }, [rawConversations, selectedChannel, searchQuery, activeTab, accountId, now])

  // Tab counts follow the channel that is selected, so the numbers match what the list shows.
  const counts = useMemo(() => {
    const inChannel = rawConversations.filter((c) => selectedChannel === "all" || normalizePlatform(c.platform) === selectedChannel)
    const open = inChannel.filter(isOpen)
    return {
      open: open.length,
      closing: open.filter((c) => replyWindow(c, now)).length,
      closingSoon: open.filter((c) => replyWindow(c, now)?.state === "closing").length,
      needs_human: open.filter((c) => c.bot_paused).length,
      mine: open.filter((c) => accountId && c.assigned_to === accountId).length,
      unassigned: open.filter((c) => !c.assigned_to).length,
      ai: open.filter((c) => !c.bot_paused).length,
      snoozed: inChannel.filter((c) => c.status === "snoozed").length,
      done: inChannel.filter((c) => c.status === "resolved").length,
    }
  }, [rawConversations, selectedChannel, accountId, now])

  // Auto-select first conversation on desktop load if available
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 768 && !selectedId) {
      if (filteredConversations.length > 0) {
        const first = filteredConversations[0]
        onSelect(
          first.id,
          first.recipient_username,
          first.recipient_id ? first.recipient_id.toString() : first.id,
          first.platform || "instagram"
        )
      }
    }
  }, [filteredConversations, selectedId, onSelect])

  // Keyboard navigation (J / K)
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase()
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") {
        return
      }

      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault()
        if (filteredConversations.length === 0) return
        const currentIndex = filteredConversations.findIndex((c) => c.id === selectedId)
        const nextIndex = currentIndex < filteredConversations.length - 1 ? currentIndex + 1 : 0
        const nextConv = filteredConversations[nextIndex]
        if (nextConv) {
          onSelect(
            nextConv.id,
            nextConv.recipient_username,
            nextConv.recipient_id.toString(),
            nextConv.platform || "instagram"
          )
        }
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault()
        if (filteredConversations.length === 0) return
        const currentIndex = filteredConversations.findIndex((c) => c.id === selectedId)
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : filteredConversations.length - 1
        const prevConv = filteredConversations[prevIndex]
        if (prevConv) {
          onSelect(
            prevConv.id,
            prevConv.recipient_username,
            prevConv.recipient_id.toString(),
            prevConv.platform || "instagram"
          )
        }
      } else if (e.key === "Enter") {
        if (filteredConversations.length === 0) return
        const currentConv = filteredConversations.find((c) => c.id === selectedId) || filteredConversations[0]
        if (currentConv) {
          onSelect(
            currentConv.id,
            currentConv.recipient_username,
            currentConv.recipient_id.toString(),
            currentConv.platform || "instagram"
          )
        }
      }
    },
    [filteredConversations, selectedId, onSelect]
  )

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])

  if (loading) {
    return (
      <div className="flex flex-col h-full border-e border-[var(--line)] bg-[var(--bg)] w-full  shrink-0">
        <div className="p-3.5 border-b border-[var(--line)] space-y-3">
          <div className="h-5 w-24 rounded bg-[var(--s2)] animate-pulse" />
          <div className="h-8 w-full rounded-[6px] bg-[var(--s2)] animate-pulse" />
          <div className="h-6 w-full rounded-[6px] bg-[var(--s2)] animate-pulse" />
        </div>
        <ConversationListSkeleton />
      </div>
    )
  }

  const displayItems = filteredConversations

  const viewLabels: Record<InboxView, string> = {
    open: tr("Open"),
    needs_human: tr("Needs human"),
    mine: tr("Mine"),
    closing: tr("Deadline"),
    unassigned: tr("Unassigned"),
    ai: tr("AI handling"),
    snoozed: tr("Snoozed"),
    done: tr("Done"),
  }
  // Three everyday views stay visible. Picking one from the menu shows it in the third place.
  const pinned: InboxView[] = ["open", "needs_human", ["open", "needs_human"].includes(activeTab) ? "mine" : activeTab]
  const menuViews = VIEWS.filter((view) => !pinned.includes(view))
  const channelLabel = selectedChannel === "all" ? tr("All channels") : tr(CHANNEL_LABELS[selectedChannel] || selectedChannel)
  const focusRing = "outline-none focus-visible:outline-2 focus-visible:outline-[var(--gold2)] focus-visible:-outline-offset-1"
  const menuItem = "flex h-9 cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] text-[var(--t1)] outline-none data-[highlighted]:bg-[var(--s2)]"
  const menuPanel = "motion-fade-in z-50 min-w-[210px] rounded-[12px] border border-[var(--line)] bg-[var(--s1)] p-1.5 shadow-[var(--shadow-pop)]"

  return (
    <div className="flex h-full w-full shrink-0 select-none flex-col overflow-hidden bg-[var(--s1)]">
      <div className="shrink-0 space-y-2.5 border-b border-[var(--line)] p-3">
        <div className="flex h-9 items-center justify-between gap-2">
          <h1 className="ps-1 text-[20px] font-medium text-[var(--t1)]">{tr("Inbox")}</h1>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" aria-label={fillSlots(tr("Channel: {name}"), { name: channelLabel })} className={cn("flex h-8 min-w-0 items-center gap-1.5 rounded-[8px] px-2 text-[13px] text-[var(--t2)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--t1)] cursor-pointer", focusRing)}>
                {selectedChannel !== "all" && <ChannelBadge channel={selectedChannel as ChannelType} size="sm" className="size-4" />}
                <span className="truncate">{channelLabel}</span>
                <ChevronDown className="size-3.5 shrink-0 text-[var(--t3)]" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={4} className={menuPanel}>
                <DropdownMenu.RadioGroup value={selectedChannel} onValueChange={setSelectedChannel}>
                  {[{ value: "all", label: "All channels", total: rawConversations.length, unread: 0 }, ...channelTabs].map((tab) => (
                    <DropdownMenu.RadioItem key={tab.value} value={tab.value} className={menuItem}>
                      {tab.value === "all" ? <span className="size-4" /> : <ChannelBadge channel={tab.value as ChannelType} size="sm" className="size-4" />}
                      <span className="flex-1">{tr(tab.label)}</span>
                      {tab.unread > 0 && <span className="text-[12px] text-[var(--gold)]">{trf("{count} unread", { count: tab.unread })}</span>}
                      <span className="tabular-nums text-[12px] text-[var(--t3)]">{tab.total}</span>
                      <DropdownMenu.ItemIndicator><Check className="size-3.5 text-[var(--gold)]" /></DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--t3)]" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={tr("Search conversations")}
            placeholder={tr("Search name or message")}
            className={cn("h-9 w-full rounded-[10px] border border-[var(--line)] bg-[var(--bg)] pe-9 ps-9 text-[13px] text-[var(--t1)] transition-colors placeholder:text-[var(--t4)] [&::-webkit-search-cancel-button]:hidden", focusRing)}
          />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery("")} aria-label={tr("Clear search")} className={cn("absolute end-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-[6px] text-[var(--t3)] hover:text-[var(--t1)] cursor-pointer", focusRing)}>
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1" role="group" aria-label={tr("Conversation views")}>
          <div className="flex min-w-0 flex-1 gap-1">
            {pinned.map((view) => (
              <button
                key={view}
                type="button"
                aria-pressed={activeTab === view}
                onClick={() => setActiveTab(view)}
                className={cn(
                  "flex h-8 items-center gap-1 whitespace-nowrap rounded-[8px] px-1.5 text-[13px] transition-colors cursor-pointer",
                  focusRing,
                  activeTab === view ? "bg-[var(--s3)] font-medium text-[var(--t1)]" : "text-[var(--t3)] hover:bg-[var(--s2)] hover:text-[var(--t1)]"
                )}
              >
                <span>{viewLabels[view]}</span>
                {counts[view] > 0 && <span className="text-[12px] tabular-nums text-[var(--t3)]">{counts[view]}</span>}
              </button>
            ))}
          </div>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" aria-label={tr("More views")} title={tr("More views")} className={cn("grid size-8 shrink-0 place-items-center rounded-[8px] text-[var(--t3)] transition-colors hover:bg-[var(--s2)] hover:text-[var(--t1)] cursor-pointer", focusRing)}>
                <SlidersHorizontal className="size-4" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={4} className={menuPanel}>
                {menuViews.map((view) => (
                  <DropdownMenu.Item key={view} onSelect={() => setActiveTab(view)} className={menuItem}>
                    <span className="flex-1">{viewLabels[view]}</span>
                    <span className="text-[12px] tabular-nums text-[var(--t3)]">{counts[view]}</span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      {counts.closingSoon > 0 && activeTab !== "closing" && (
        <button
          type="button"
          onClick={() => setActiveTab("closing")}
          className={cn("flex shrink-0 items-center gap-2 border-b border-[var(--goldline)] bg-[var(--goldbg)] px-4 py-2.5 text-start text-[13px] text-[var(--t1)] cursor-pointer", focusRing)}
        >
          <Clock className="size-4 shrink-0 text-[var(--gold)]" />
          <span className="flex-1">{trf("{count} close within 4 hours", { count: counts.closingSoon })}</span>
          <span className="font-medium text-[var(--gold)]">{tr("Show")}</span>
        </button>
      )}

      {/* Conversations List with .fade-b */}
      <div
        ref={listRef}
        className="flex-1 overflow-y-auto divide-y divide-[var(--line)] scrollbar-thin scrollbar-thumb-[var(--line2)] scrollbar-track-transparent"
      >
        {displayItems.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={MessageSquare}
              title={searchQuery ? tr("No matching conversations") : rawConversations.length > 0 ? tr("Nothing in this view") : tr("No conversations yet")}
              description={
                searchQuery
                  ? tr("Check the spelling, or search for fewer words.")
                  : rawConversations.length > 0
                    ? tr("Pick another view or channel above.")
                    : tr("Conversations appear here when someone messages or comments on a connected channel.")
              }
              compact
            />
            {!searchQuery && rawConversations.length === 0 && (
              <Link href="/dashboard/connected-platforms" className="mt-3 block text-center text-[13px] text-[var(--t2)] underline underline-offset-4">
                {tr("Check the channel connection")}
              </Link>
            )}
          </div>
        ) : (
          displayItems.map((conv, idx) => {
            const isSelected = selectedId === conv.id
            const rawPlatform = conv.platform || "instagram"
            const platform = rawPlatform === "facebook" ? "messenger" : rawPlatform.toLowerCase()

            const contactName = displayName(
              {
                recipient_username: conv.recipient_username,
                recipient_id: conv.recipient_id,
                platform: conv.platform,
              },
              isAr ? "ar" : "en"
            )

            const timeStr = formatRelativeTime(conv.last_message_at || conv.created_at, isAr)
            const previewText = formatMessagePreview(conv.last_message_preview, isAr ? "ar" : "en")

            // Real conversation status badges
            const hasUnread = Boolean((conv as any).unread)
            const isAiHandling = isOpen(conv) && !conv.bot_paused
            const isBotPaused = Boolean(conv.bot_paused)
            const window = replyWindow(conv, now)
            const tags = Array.isArray((conv as any).tags) ? (conv as any).tags : []
            const assignedTo = accountId && conv.assigned_to === accountId ? tr("Assigned to you") : conv.assigned_to ? tr("Assigned") : null

            return (
              <ConversationContextMenu
                key={conv.id}
                conversationId={conv.id}
                contactName={contactName}
                recipientId={conv.recipient_id ? String(conv.recipient_id) : undefined}
                platform={platform}
                status={conv.status}
                assignedTo={conv.assigned_to}
                myAccountId={accountId}
                botPaused={Boolean(conv.bot_paused)}
                onChanged={refresh}
                onReply={() =>
                  onSelect(
                    conv.id,
                    contactName,
                    conv.recipient_id ? conv.recipient_id.toString() : conv.id,
                    conv.platform || "instagram"
                  )
                }
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() =>
                    onSelect(
                      conv.id,
                      contactName,
                      conv.recipient_id ? conv.recipient_id.toString() : conv.id,
                      conv.platform || "instagram"
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      onSelect(
                        conv.id,
                        contactName,
                        conv.recipient_id ? conv.recipient_id.toString() : conv.id,
                        conv.platform || "instagram"
                      )
                    }
                  }}
                  className={cn(
                    "p-3 flex items-start gap-3 transition-colors cursor-pointer relative group outline-none focus-visible:outline-2 focus-visible:outline-[var(--gold2)] focus-visible:-outline-offset-2 min-h-[56px]",
                    isSelected
                      ? "bg-[var(--s2)] before:absolute before:inset-y-0 before:start-0 before:w-[2px] before:bg-[var(--gold)]"
                      : "hover:bg-[var(--s2)]"
                  )}
                >
                  {/* 36px Avatar with 14px ChannelBadge */}
                  <div className="relative shrink-0">
                    <ContactAvatar name={contactName} src={avatarSrc(conv.recipient_avatar_url, conv.id)} className="size-9" textClassName="text-[12px] group-hover:text-[var(--t1)] transition-colors" />
                    <div className="absolute -bottom-0.5 -end-0.5">
                      <ChannelBadge channel={platform} size="sm" className="size-3.5 rounded-full border border-[var(--bg)]" />
                    </div>
                  </div>

                  {/* Info Container */}
                  <div className="flex-1 min-w-0">
                    {/* Top Line: Name & Time */}
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className={cn("truncate text-[14px] text-[var(--t1)]", hasUnread ? "font-semibold" : "font-medium")}
                        >
                          {contactName}
                        </span>
                        {hasUnread && (
                          <span className="size-2 shrink-0 rounded-full bg-[var(--gold)]"><span className="sr-only">{tr("Unread message")}</span></span>
                        )}
                      </span>
                      <span className="shrink-0 text-[12px] tabular-nums text-[var(--t3)]">
                        {timeStr}
                      </span>
                    </div>

                    {/* Middle Line: Message Preview */}
                    <p
                      className={cn("mb-1.5 line-clamp-1 text-[13px] leading-snug", hasUnread ? "text-[var(--t2)]" : "text-[var(--t3)]")}
                    >
                      <bdi>{previewText}</bdi>
                    </p>

                    {window && <ReplyWindowMeter window={window} className="mb-1.5" />}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--t3)]">
                      {isAiHandling && (
                        <span className="flex items-center gap-1">
                          <Bot className="size-3.5" /> {tr("AI active")}
                        </span>
                      )}
                      {isBotPaused && (
                        <span className="flex items-center gap-1 font-medium text-[var(--amber)]">
                          <UserRound className="size-3.5" /> {tr("Needs human")}
                        </span>
                      )}
                      {assignedTo && <span>{assignedTo}</span>}
                      {tags.map((t: string) => (
                        <Tag key={t}>{t}</Tag>
                      ))}
                    </div>
                  </div>
                </div>
              </ConversationContextMenu>
            )

          })
        )}
      </div>
    </div>
  )
}
