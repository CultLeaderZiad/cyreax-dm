"use client"

import React, { useState, useMemo } from "react"
import { Clock, Search, Plus } from "lucide-react"
import { mutate as globalMutate } from "swr"
import { useInstagramSession } from "@/hooks/use-instagram-session"
import { cn } from "@/lib/utils"
import { ContactAvatar, avatarSrc } from "@/components/ui/ContactAvatar"
import { ChannelBadge, type ChannelType } from "@/components/ui/ChannelBadge"
import { displayName as getDisplayName } from "@/lib/ui/contactName"
import { ConversationContextMenu } from "@/components/nav"
import { useTr } from "@/lib/i18n/useTr"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { useNow } from "@/hooks/use-now"
import { byDeadline, replyWindow } from "@/lib/inbox/reply-window"
import { ChannelTabs, inboxChannel } from "@/components/inbox/ChannelTabs"
import { ReplyWindowMeter } from "@/components/inbox/ReplyWindowMeter"
import { formatMessagePreview } from "@/lib/ui/eventLabels"
import type { InboxView } from "@/components/inbox/ConversationList"

export interface ConversationSummary {
  id: string
  recipient_name?: string
  recipient_username?: string
  recipient_id?: string
  platform?: string | null
  last_message_at?: string | null
  last_message_text?: string | null
  last_message_preview?: string | null
  unread_count?: number
  unread?: boolean
  ai_handled?: boolean
  bot_paused?: boolean
  recipient_avatar_url?: string | null
  status?: string | null
  assigned_to?: string | null
  last_inbound_at?: string | null
  last_message_direction?: "in" | "out" | null
  contact?: {
    display_name?: string
    channel?: string
  }
}


export interface MobileInboxViewProps {
  conversations: ConversationSummary[]
  activeConversationId?: string | null
  onSelectConversation: (id: string, name?: string, recipientId?: string, platform?: string) => void
  onNewConversation?: () => void
  loading?: boolean
  /** The view a link asked for, such as "closing" from the overview. */
  initialView?: InboxView
  className?: string
}

function formatRelativeTime(dateStr: string | null | undefined, ar: boolean): string {
  if (!dateStr) return ""
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return ""
  const now = Date.now()
  const diffSec = Math.floor((now - d.getTime()) / 1000)

  if (diffSec < 60) return ar ? "الآن" : "now"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}${ar ? " د" : "m"}`
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `${diffHours}${ar ? " س" : "h"}`
  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays}${ar ? " ي" : "d"}`
}

export function MobileInboxView({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  loading = false,
  initialView,
  className,
}: MobileInboxViewProps) {
  const { tr, trf } = useTr()
  const { language } = useLanguage()
  const isAr = language === "ar"
  const now = useNow()
  const { accountId } = useInstagramSession()
  const [activeChip, setActiveChip] = useState<string>(initialView === "closing" ? "closing" : initialView === "needs_human" ? "needs_human" : "all")
  const [channel, setChannel] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)

  // Filter conversations
  const filteredList = useMemo(() => {
    // Resolved and snoozed conversations leave the inbox until the customer writes again.
    let list = conversations.filter((c) => (c.status || "open") === "open" && (channel === "all" || inboxChannel(c.platform) === channel))

    if (activeChip === "unread") {
      list = list.filter((c) => c.unread)
    } else if (activeChip === "closing") {
      list = byDeadline(list, now).map((row) => row.item)
    } else if (activeChip === "needs_human") {
      list = list.filter((c) => c.bot_paused)
    } else if (activeChip === "ai") {
      list = list.filter((c) => !c.bot_paused)
    } else if (activeChip === "mine") {
      list = list.filter((c) => accountId && c.assigned_to === accountId)
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      list = list.filter((c) => {
        const name = (c.recipient_name || c.contact?.display_name || "").toLowerCase()
        const text = (c.last_message_text || c.last_message_preview || "").toLowerCase()
        return name.includes(q) || text.includes(q)
      })
    }

    return list
  }, [conversations, channel, activeChip, searchQuery, accountId, now])

  const openList = conversations.filter((c) => (c.status || "open") === "open" && (channel === "all" || inboxChannel(c.platform) === channel))
  const totalCount = openList.length
  const closingSoon = openList.filter((c) => replyWindow(c, now)?.state === "closing").length

  const CHIPS: { id: string; label: string }[] = [
    { id: "all", label: `${tr("All")} ${totalCount}` },
    { id: "closing", label: `${tr("Deadline")} ${byDeadline(openList, now).length}` },
    { id: "needs_human", label: `${tr("Needs human")} ${openList.filter((c) => c.bot_paused).length}` },
    { id: "unread", label: `${tr("Unread")} ${openList.filter((c) => c.unread).length}` },
    { id: "mine", label: tr("Mine") },
    { id: "ai", label: tr("AI handling") },
  ]

  return (
    <div className={cn("w-full h-full flex flex-col bg-[var(--bg)] select-none", className)}>
      {/* Top Header */}
      <div className="px-4 pt-4 pb-2.5 flex items-center justify-between border-b border-[var(--line)]/50 shrink-0">
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight leading-none">
          {tr("Inbox")}
        </h1>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSearchOpen(!searchOpen)}
            aria-label={tr("Search conversations")}
            className="w-11 h-11 rounded-[12px] text-[var(--t2)] hover:text-[var(--t1)] hover:bg-[var(--s2)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          {onNewConversation && (
            <button
              type="button"
              onClick={onNewConversation}
              aria-label={tr("New conversation")}
              className="w-11 h-11 rounded-[12px] text-[var(--t2)] hover:text-[var(--t1)] hover:bg-[var(--s2)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Search Input */}
      {searchOpen && (
        <div className="px-4 py-2 border-b border-[var(--line)] bg-[var(--s1)] animate-in fade-in duration-150 shrink-0">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr("Search conversations...")}
            autoFocus
            className="w-full h-8 px-3 rounded-[6px] bg-[var(--s2)] border border-[var(--line)] text-[12.5px] text-[var(--t1)] placeholder:text-[var(--t4)] focus:outline-none focus:border-[var(--line2)]"
          />
        </div>
      )}

      <ChannelTabs conversations={conversations} value={channel} onChange={setChannel} />

      {closingSoon > 0 && activeChip !== "closing" && (
        <button type="button" onClick={() => setActiveChip("closing")} className="mx-3 mb-1 flex min-h-11 shrink-0 items-center gap-2 rounded-[12px] border border-[var(--goldline)] bg-[var(--goldbg)] px-3 text-start text-[14px] text-[var(--t1)]">
          <Clock className="size-4 shrink-0 text-[var(--gold)]" />
          <span className="flex-1">{trf("{count} close within 4 hours", { count: closingSoon })}</span>
          <span className="font-medium text-[var(--gold)]">{tr("Show")}</span>
        </button>
      )}

      <div className="px-4 py-2.5 flex items-center gap-2 overflow-x-auto scrollbar-none border-b border-[var(--line)] shrink-0">
        {CHIPS.map((chip) => {
          const isActive = activeChip === chip.id
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveChip(chip.id)}
              className={cn(
                "h-10 px-3.5 rounded-[10px] text-[13.5px] font-medium transition-colors shrink-0 flex items-center justify-center cursor-pointer",
                isActive
                  ? "bg-[var(--s3)] text-[var(--t1)] font-semibold border border-[var(--line2)] shadow-xs"
                  : "bg-[var(--s1)] text-[var(--t3)] hover:text-[var(--t2)] hover:bg-[var(--s2)] border border-[var(--line)]"
              )}
            >
              <span>{chip.label}</span>
            </button>
          )
        })}
      </div>

      {/* 72px Conversation Rows List */}
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-[var(--line2)] scrollbar-track-transparent divide-y divide-[var(--line)]/50 pb-16">
        {loading ? (
          /* Loading skeletons */
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[72px] px-4 flex items-center gap-3 animate-pulse">
              <div className="size-10 rounded-full bg-[var(--s3)] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-28 bg-[var(--s3)] rounded" />
                <div className="h-3 w-44 bg-[var(--s3)] rounded" />
              </div>
            </div>
          ))
        ) : filteredList.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <p className="text-[14px] font-medium text-[var(--t2)]">{tr("No conversations")}</p>
            <p className="text-[12px] text-[var(--t3)] mt-1">
              {activeChip === "unread"
                ? tr("You have read every message.")
                : tr("Conversations appear here when someone messages or comments on a connected channel.")}
            </p>
          </div>
        ) : (
          filteredList.map((conv) => {
            const rawName = conv.recipient_name || conv.recipient_username || conv.contact?.display_name || "Customer"
            const name = getDisplayName(
              {
                display_name: rawName,
                recipient_id: conv.recipient_id || conv.recipient_username,
                platform: conv.platform,
              },
              isAr ? "ar" : "en"
            )

            const isUnread = Boolean(conv.unread)
            const window = replyWindow(conv, now)
            const isSelected = activeConversationId === conv.id
            const timeAgo = formatRelativeTime(conv.last_message_at, isAr)
            const badge = (conv.platform || conv.contact?.channel || "instagram") as ChannelType

            return (
              <ConversationContextMenu
                key={conv.id}
                conversationId={conv.id}
                contactName={name}
                recipientId={conv.recipient_id ? String(conv.recipient_id) : undefined}
                platform={conv.platform === "facebook" ? "messenger" : conv.platform || "instagram"}
                status={conv.status}
                assignedTo={conv.assigned_to}
                myAccountId={accountId}
                botPaused={Boolean(conv.bot_paused)}
                onChanged={() => void globalMutate((key) => typeof key === "string" && key.startsWith("/api/inbox/conversations"))}
                onReply={() =>
                  onSelectConversation(
                    conv.id,
                    name,
                    conv.recipient_id || conv.recipient_username || "",
                    conv.platform || "instagram"
                  )
                }
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectConversation(conv.id, name, conv.recipient_id || conv.recipient_username || "", conv.platform || "instagram")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      onSelectConversation(conv.id, name, conv.recipient_id || conv.recipient_username || "", conv.platform || "instagram")
                    }
                  }}
                  className={cn(
                    "min-h-[72px] px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer",
                    isSelected
                      ? "bg-[var(--s2)]"
                      : "hover:bg-[var(--s1)] active:bg-[var(--s2)]"
                  )}
                >
                  {/* Avatar + Channel Badge + Names */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <ContactAvatar name={name} src={avatarSrc(conv.recipient_avatar_url, conv.id)} className="size-12" textClassName="text-[15px] text-[var(--t1)]" />
                      {/* 18px Channel Badge */}
                      <div className="absolute -bottom-0.5 -end-0.5">
                        <ChannelBadge channel={badge} size="sm" className="w-[18px] h-[18px] border border-[var(--bg)]" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-[15.5px] font-semibold text-[var(--t1)] truncate leading-tight">
                          {name}
                        </h3>
                      </div>
                      <p className="text-[14px] text-[var(--t3)] truncate leading-normal mt-0.5" dir="auto">
                        {formatMessagePreview(conv.last_message_text || conv.last_message_preview || "", isAr ? "ar" : "en") || tr("No message yet")}
                      </p>
                      {window && <ReplyWindowMeter window={window} className="mt-1" />}
                    </div>
                  </div>

                  {/* Right: Timestamp + Unread Blue Dot */}
                  <div className="flex flex-col items-end justify-center gap-1.5 shrink-0 ps-2">
                    <span className="text-[12px] text-[var(--t3)] tabular-nums leading-none">
                      {timeAgo}
                    </span>
                    {isUnread ? (
                      <span
                        className="size-2 rounded-full bg-[var(--gold)]"
                        aria-label={tr("Unread message")}
                      />
                    ) : (
                      <span className="size-2 opacity-0" aria-hidden="true" />
                    )}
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
