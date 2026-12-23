"use client"

import { describeMessage } from "@/lib/ui/eventLabels"
import { Fragment, useEffect, useState, useRef, useMemo } from "react"
import {
  Send,
  Loader2,
  ChevronLeft,
  MessageSquare,
  Clock,
  Sparkles,
  Smile,
  ShoppingCart,
  Zap,
  Check,
  CheckCheck,
  Bot,
  User,
  X,
  Package,
  Info, LayoutTemplate, MousePointerClick
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/Pill"
import { Tag } from "@/components/ui/Tag"
import { ChannelBadge, type ChannelType } from "@/components/ui/ChannelBadge"
import { cn } from "@/lib/utils"
import type { Message } from "@/types/db"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { getSupabaseBrowserClient } from "@/lib/supabase-client"
import { toast } from "sonner"
import { displayName as getDisplayName } from "@/lib/ui/contactName"
import { getWindowCountdown } from "@/lib/ui/eventLabels"
import { formatLeft } from "@/lib/inbox/reply-window"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { ContactAvatar, avatarSrc } from "@/components/ui/ContactAvatar"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

interface ChatWindowProps {
  conversationId: string | null
  recipientId?: string
  recipientName: string | null
  platform?: string
  userId: string
  onBack?: () => void
  contactContext?: any
  mutateContact?: () => void
  onInsertTextIntoComposer?: (text: string) => void
  onOpenContextRail?: () => void
  /** The customer's picture as stored on the conversation (https URL or tg:<file_id>). */
  recipientAvatar?: string | null
  conversationStatus?: string | null
  /** Called after Resolve / Reopen so the list refreshes. */
  onConversationChanged?: () => void
}

const PLATFORM_THEMES: Record<
  string,
  {
    name: string
    badge: ChannelType
    color: string
    subtitle: string
    placeholder: string
    focusBorder: string
    sendBg: string
    sendText: string
    outBubble: string
  }
> = {
  instagram: {
    name: "Instagram",
    badge: "instagram",
    color: "#E1306C",
    subtitle: "Instagram DM · 24h Meta Window",
    placeholder: "Reply on Instagram DM…",
    focusBorder: "focus-within:border-pink-500/40",
    sendBg: "bg-[var(--t1)] text-[#09090B]",
    outBubble: "bg-[var(--bubble-out)] text-[var(--t1)] border-[var(--line2)]",
    sendText: "text-[#09090B]",
  },
  telegram: {
    name: "Telegram",
    badge: "telegram",
    color: "#229ED9",
    subtitle: "Telegram Bot Direct · Real-time",
    placeholder: "Send Telegram message (supports Markdown)…",
    focusBorder: "focus-within:border-cyan-500/40",
    sendBg: "bg-[#229ED9] text-white",
    outBubble: "bg-[var(--bubble-out)] text-[var(--t1)] border-[var(--line2)]",
    sendText: "text-white",
  },
  facebook: {
    name: "Messenger",
    badge: "messenger",
    color: "#0084FF",
    subtitle: "Facebook Messenger · Page conversation",
    placeholder: "Reply on Messenger…",
    focusBorder: "focus-within:border-blue-500/40",
    sendBg: "bg-[#0084FF] text-white",
    outBubble: "bg-[var(--bubble-out)] text-[var(--t1)] border-[var(--line2)]",
    sendText: "text-white",
  },
  messenger: {
    name: "Messenger",
    badge: "messenger",
    color: "#0084FF",
    subtitle: "Facebook Messenger · Page conversation",
    placeholder: "Reply on Messenger…",
    focusBorder: "focus-within:border-blue-500/40",
    sendBg: "bg-[#0084FF] text-white",
    outBubble: "bg-[var(--bubble-out)] text-[var(--t1)] border-[var(--line2)]",
    sendText: "text-white",
  },
  webchat: {
    name: "WebChat",
    badge: "webchat",
    color: "#F5A623",
    subtitle: "Website Live Visitor Session",
    placeholder: "Reply to website visitor…",
    focusBorder: "focus-within:border-amber-500/40",
    sendBg: "bg-[var(--gold)] text-black",
    outBubble: "bg-[var(--goldbg)] text-[var(--t1)] border-[var(--goldline)]",
    sendText: "text-black",
  },
}

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text)
}

function formatMsgTime(dateStr: string): string {
  if (!dateStr) return ""
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return ""
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })
}

export function ChatWindow({
  conversationId,
  recipientId,
  recipientName,
  platform = "instagram",
  userId,
  onBack,
  recipientAvatar,
  conversationStatus,
  onConversationChanged,
  contactContext: externalContactContext,
  mutateContact: externalMutateContact,
  onInsertTextIntoComposer,
  onOpenContextRail,
}: ChatWindowProps) {
  const { tr } = useTr()
  const { language } = useLanguage()
  const isAr = language === "ar"

  const channel = platform === "facebook" ? "messenger" : platform.toLowerCase()
  const platformKey = channel || "instagram"
  const platformTheme = PLATFORM_THEMES[platformKey] || PLATFORM_THEMES.instagram

  // Real messages query
  const {
    data: messagesData,
    mutate: mutateMessages,
    isLoading: loading,
    error: messagesError,
  } = useSWR(
    conversationId
      ? `/api/inbox/messages?conversationId=${conversationId}`
      : null,
    fetcher
  )
  const messages: Message[] = Array.isArray(messagesData) ? messagesData : []

  // Automations query for quick snippets
  const { data: automationsData } = useSWR(
    userId ? `/api/automations?userId=${userId}` : null,
    fetcher
  )
  const automations = Array.isArray(automationsData) ? automationsData : []

  // Contact context query (if not passed from parent)
  const { data: fetchedContactContext, mutate: internalMutateContact } = useSWR(
    !externalContactContext && recipientId
      ? `/api/contacts?externalId=${encodeURIComponent(recipientId)}&channel=${encodeURIComponent(
          channel
        )}&conversationId=${encodeURIComponent(conversationId || "")}`
      : null,
    fetcher
  )
  const contactContext = externalContactContext || fetchedContactContext
  const mutateContact = externalMutateContact || internalMutateContact

  const windowStatus = contactContext?.window?.status as string | undefined
  const [internalBotPaused, setInternalBotPaused] = useState<boolean>(false)
  const botPaused =
    contactContext?.contact?.bot_paused !== undefined
      ? Boolean(contactContext?.contact?.bot_paused)
      : internalBotPaused


  const [inputText, setInputText] = useState("")
  const [rewriting, setRewriting] = useState(false)
  const [lastFailedText, setLastFailedText] = useState("")
  const [composerMode, setComposerMode] = useState<"reply" | "note">("reply")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState("")
  const [isAutomationOpen, setIsAutomationOpen] = useState(false)
  const [copilotDismissed, setCopilotDismissed] = useState(false)
  const [isAtBottom, setIsAtBottom] = useState(true)
  const [hasNewMessages, setHasNewMessages] = useState(false)

  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // Scroll to bottom helper
  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    setHasNewMessages(false)
  }

  // Initial scroll to bottom on mount or conversation change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "instant" as any, block: "nearest" })
    setCopilotDismissed(false)
    setHasNewMessages(false)
    setIsAtBottom(true)
  }, [conversationId])

  // Track user scroll position to avoid breaking manual browsing
  const handleScroll = () => {
    if (!scrollContainerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current
    const atBottom = scrollHeight - scrollTop - clientHeight < 64
    setIsAtBottom(atBottom)
    if (atBottom) {
      setHasNewMessages(false)
    }
  }

  // Realtime Supabase subscription
  useEffect(() => {
    if (!conversationId) return

    const supabase = getSupabaseBrowserClient()
    const realtimeChannel = supabase
      .channel(`conversation-${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const newMsg = payload.new as Message
          mutateMessages((prev: Message[] = []) => {
            const exists = prev.find(
              (m) =>
                m.id === newMsg.id ||
                (m.content === newMsg.content &&
                  (m.direction === "out" || !m.is_from_instagram) &&
                  m.id.toString().startsWith("temp_"))
            )
            if (exists) {
              return prev.map((m) => (m.id === exists.id ? newMsg : m))
            }
            return [...prev, newMsg]
          }, false)

          if (isAtBottom) {
            setTimeout(scrollToBottom, 50)
          } else {
            setHasNewMessages(true)
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(realtimeChannel)
    }
  }, [conversationId, mutateMessages, isAtBottom])

  // Visual viewport handling so virtual keyboard on mobile doesn't obscure the composer
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return

    const handleViewportResize = () => {
      if (isAtBottom) {
        bottomRef.current?.scrollIntoView({ behavior: "instant" as any, block: "nearest" })
      }
    }

    window.visualViewport.addEventListener("resize", handleViewportResize)
    return () => {
      window.visualViewport?.removeEventListener("resize", handleViewportResize)
    }
  }, [isAtBottom])

  // Send message handler
  const handleSendMessage = async (text: string = inputText) => {
    if (!text.trim() || !recipientId || !userId || !conversationId) return

    setSending(true)
    setSendError("")
    setLastFailedText(text)
    try {
      const res = await fetch("/api/inbox/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          recipientId,
          conversationId,
          channel,
          message: text,
        }),
      })

      if (res.ok) {
        setInputText("")
        setLastFailedText("")
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto"
        }
        const newMsg: Message = {
          id: `temp_${Date.now()}`,
          conversation_id: conversationId!,
          user_id: userId,
          sender_id: "me",
          sender_username: "Me",
          content: text,
          is_from_instagram: false,
          direction: "out",
          created_at: new Date().toISOString(),
        }
        mutateMessages((prev: any) => [...(prev || []), newMsg], false)
        setTimeout(scrollToBottom, 50)
      } else {
        const data = await res.json().catch(() => ({}))
        setSendError(data.error || "Message was not sent")
      }
    } catch (e) {
      console.error("Send failed", e)
      setSendError("Network error. Please try again.")
    } finally {
      setSending(false)
      setIsAutomationOpen(false)
    }
  }

  // Handle textarea text change and auto-growing height up to 5 lines (~120px)
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value)
    const target = e.target
    target.style.height = "auto"
    const newHeight = Math.min(target.scrollHeight, 120)
    target.style.height = `${Math.max(newHeight, 44)}px`
  }

  // Insert suggested text into composer
  const handleInsertSuggestion = (text: string) => {
    setInputText(text)
    if (textareaRef.current) {
      textareaRef.current.focus()
      textareaRef.current.style.height = "auto"
      const newHeight = Math.min(textareaRef.current.scrollHeight, 120)
      textareaRef.current.style.height = `${Math.max(newHeight, 44)}px`
    }
    if (onInsertTextIntoComposer) {
      onInsertTextIntoComposer(text)
    }
  }

  // Rewrite the draft in a friendly Egyptian dialect with AI. The agent reviews it before sending.
  const handleRewriteInEgyptian = async () => {
    if (!inputText.trim()) {
      toast.info(tr("Type a response first to polish in Egyptian dialect"))
      return
    }
    setRewriting(true)
    try {
      const res = await fetch("/api/inbox/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.text) {
        toast.error(data.error || "Could not rewrite right now. Try again in a moment.")
        return
      }
      setInputText(data.text)
      toast.success(tr("Rewritten. Review it before you send."))
    } catch {
      toast.error(tr("Network error while rewriting"))
    } finally {
      setRewriting(false)
    }
  }

  // Resolve or reopen the conversation. It comes back on its own when the customer writes again.
  const isResolved = conversationStatus === "resolved"
  const handleToggleResolved = async () => {
    if (!conversationId) return
    const res = await fetch(`/api/inbox/conversations/${conversationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: isResolved ? "open" : "resolved" }),
    }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    if (!res?.ok) {
      toast.error(data?.error || "Could not update the conversation")
      return
    }
    toast.success(isResolved ? "Conversation reopened" : "Conversation resolved. It reopens if the customer writes again.")
    onConversationChanged?.()
  }

  // Toggle Bot Pause / Resume
  const handleToggleBot = async () => {
    const nextState = !botPaused
    setInternalBotPaused(nextState)

    const contactId = contactContext?.contact?.id
    if (contactId) {
      await fetch(`/api/contacts/${contactId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot_paused: nextState }),
      }).catch(() => {})
    } else if (recipientId) {
      await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          externalId: recipientId,
          displayName: recipientName,
          bot_paused: nextState,
        }),
      }).catch(() => {})
    }
    if (mutateContact) mutateContact()
    toast.success(nextState ? "AI Agent paused for this contact" : "AI Agent resumed")
  }

  // HOOKS MUST RUN UNCONDITIONALLY BEFORE ANY RETURN STATEMENT (Fixes React Error #310)
  const resolvedDisplayName = useMemo(() => {
    if (!recipientName && !recipientId) return "Customer"
    return getDisplayName(
      {
        display_name: recipientName,
        recipient_id: recipientId,
        platform: channel,
      },
      isAr ? "ar" : "en"
    )
  }, [recipientName, recipientId, channel, isAr])

  // 24h Meta window countdown
  const lastInboundMsg = useMemo(() => {
    return [...messages].reverse().find((m) => m.direction === "in" || m.is_from_instagram)
  }, [messages])

  const countdown = useMemo(() => {
    if (channel === "telegram" || channel === "webchat") {
      return { formatted: tr("No reply deadline"), isClosed: false, isWarning: false, hours: 24, minutes: 0 }
    }
    if (windowStatus === "closed") {
      return { formatted: tr("Reply window closed"), isClosed: true, isWarning: false, hours: 0, minutes: 0 }
    }
    const lastTime =
      contactContext?.window?.last_inbound_at ||
      lastInboundMsg?.created_at ||
      null
    if (!lastTime) {
      return { formatted: tr("24-hour reply window"), isClosed: false, isWarning: false, hours: 24, minutes: 0 }
    }
    const left = getWindowCountdown(lastTime)
    if (left.isClosed) return { ...left, formatted: tr("Reply window closed") }
    const time = formatLeft((left.hours * 60 + left.minutes) * 60_000, isAr)
    return { ...left, formatted: fillSlots(tr("{time} left to reply"), { time }) }
  }, [tr, isAr, windowStatus, contactContext?.window?.last_inbound_at, lastInboundMsg?.created_at, channel])

  // Copilot suggestions
  const copilotSuggestion = useMemo(() => {
    if (copilotDismissed || !contactContext?.suggestion) return null
    return contactContext.suggestion
  }, [copilotDismissed, contactContext?.suggestion])

  if (!conversationId) {
    return (
      <div className="flex-1 flex items-center justify-center flex-col gap-3.5 text-center bg-[var(--bg)] h-full p-6 select-none">
        <div className="w-12 h-12 rounded-xl bg-[var(--s2)] border border-[var(--line)] flex items-center justify-center text-[var(--t3)]">
          <MessageSquare className="w-6 h-6" />
        </div>
        <div className="max-w-xs">
          <h3 className="text-sm font-semibold text-[var(--t1)] mb-1">{tr("Select a conversation")}</h3>
          <p className="text-xs text-[var(--t3)] leading-relaxed">
            {tr("Choose a thread from the inbox to read, copilot draft, or resolve live.")}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-[var(--bg)] overflow-hidden relative">
      {/* 1. Header (56px sticky, --bg, bottom border) matching 08-mobile-inbox.png */}
      <div className="h-[56px] border-b border-[var(--line)] px-2.5 sm:px-4 flex items-center justify-between bg-[var(--bg)] shrink-0 z-20 sticky top-0">
        {/* Left: Back chevron + 40px Avatar + Name & Subtitle */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={isAr ? "الرجوع إلى صندوق الوارد" : "Back to inbox"}
              className="w-11 h-11 -ms-1 rounded-[6px] text-[var(--t2)] hover:text-[var(--t1)] hover:bg-[var(--s2)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
          )}

          {/* Contact Tap Area: opens contact/copilot sheet */}
          <button
            type="button"
            onClick={onOpenContextRail}
            className="flex items-center gap-2.5 min-w-0 text-start hover:opacity-90 transition-opacity cursor-pointer group"
          >
            {/* 40px Avatar */}
            <div className="relative shrink-0">
              <ContactAvatar name={resolvedDisplayName} src={avatarSrc(recipientAvatar, conversationId)} className="size-10" textClassName="text-[13px] text-[var(--t1)]" />
            </div>

            {/* Name + Second Line (Channel + Timer) */}
            <div className="min-w-0">
              <h1 className="text-[16px] font-semibold text-[var(--t1)] truncate leading-tight">
                {resolvedDisplayName}
              </h1>
              <div className="flex items-center gap-1.5 text-[12px] text-[var(--t3)] leading-tight mt-0.5">
                <ChannelBadge
                  channel={platformTheme.badge}
                  size="sm"
                  className="size-3.5 rounded-full shrink-0"
                />
                <span className="truncate">
                  {platformTheme.name}
                  {" · "}
                  <span
                    className={
                      countdown.isClosed
                        ? "text-[var(--red)]"
                        : countdown.isWarning
                        ? "text-[var(--amber)]"
                        : "text-[var(--t3)]"
                    }
                  >
                    {countdown.formatted}
                  </span>
                </span>
              </div>
            </div>
          </button>
        </div>

        {/* Right: Status Pill inline-end (gold-outline "AI paused" / tr("AI handling") / "Resolved") */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleBot}
            aria-label={botPaused ? tr("Resume AI") : tr("Pause AI")}
            className={cn(
              "h-8 px-3 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-1 leading-none",
              botPaused
                ? "border border-[var(--goldline)] bg-[var(--goldbg)]/40 text-[var(--gold)] hover:bg-[var(--goldbg)]"
                : "border border-[var(--line2)] bg-[var(--s2)] text-[var(--t1)] hover:bg-[var(--s3)]"
            )}
          >
            <span>{botPaused ? tr("AI paused") : tr("AI handling")}</span>
          </button>

          {/* Desktop Resolve Button */}
          <Button
            variant={isResolved ? "secondary" : "default"}
            size="sm"
            onClick={handleToggleResolved}
            className="hidden md:inline-flex"
          >
            <Check className="w-3.5 h-3.5" />
            <span className="sr-only lg:not-sr-only">{isResolved ? tr("Reopen") : tr("Resolve")}</span>
          </Button>

          {/* Desktop/Tablet Context Rail button */}
          {onOpenContextRail && (
            <button
              type="button"
              onClick={onOpenContextRail}
              aria-label={tr("Conversation context")}
              className="hidden sm:flex min-[1400px]:hidden w-8 h-8 rounded-[6px] text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s2)] items-center justify-center transition-colors cursor-pointer"
            >
              <Info className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Messages Stream */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-3.5 sm:p-5 scrollbar-thin scrollbar-thumb-[var(--line2)] scrollbar-track-transparent"
      >
        {loading ? (
          /* Skeleton bubbles on loading */
          <div className="space-y-4 py-3 animate-pulse">
            <div className="flex flex-col items-start max-w-[82%] space-y-1.5">
              <div className="h-3 w-20 rounded bg-[var(--s3)]" />
              <div className="h-12 w-56 rounded-2xl rounded-tl-xs bg-[var(--s3)] border border-[var(--line)]" />
            </div>
            <div className="flex flex-col items-end ms-auto max-w-[82%] space-y-1.5">
              <div className="h-3 w-24 rounded bg-[var(--goldbg)]" />
              <div className="h-16 w-64 rounded-2xl rounded-tr-xs bg-[var(--goldbg)] border border-[var(--goldline)]" />
            </div>
            <div className="flex flex-col items-start max-w-[82%] space-y-1.5">
              <div className="h-3 w-16 rounded bg-[var(--s3)]" />
              <div className="h-10 w-48 rounded-2xl rounded-tl-xs bg-[var(--s3)] border border-[var(--line)]" />
            </div>
          </div>
        ) : messagesError ? (
          /* Error state */
          <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
            <p className="text-[13px] text-[var(--red)]">{tr("This conversation did not load.")}</p>
            <button
              type="button"
              onClick={() => mutateMessages()}
              className="px-3.5 py-1.5 rounded-[6px] bg-[var(--s2)] border border-[var(--line)] text-[12px] text-[var(--t1)] hover:bg-[var(--s3)] transition-colors cursor-pointer"
            >
              {tr("Retry")}
            </button>
          </div>
        ) : messages.length === 0 ? (
          /* Real authentic empty conversation state for the selected platform */
          <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 text-center select-none my-auto">
            <div className="relative mb-3">
              <ContactAvatar name={resolvedDisplayName} src={avatarSrc(recipientAvatar, conversationId)} className="size-14 bg-[var(--s2)]" textClassName="text-base text-[var(--t1)]" />
              <div className="absolute -bottom-1 -end-1">
                <ChannelBadge channel={platformTheme.badge} size="sm" className="size-4 rounded-full border border-[var(--bg)]" />
              </div>
            </div>
            <h4 className="text-[14px] font-semibold text-[var(--t1)]">
              {resolvedDisplayName}
            </h4>
            <p className="text-[12px] text-[var(--t3)] mt-0.5 flex items-center gap-1.5 justify-center">
              <span>{platformTheme.name}</span>
              <span>·</span>
              <span>{countdown.formatted}</span>
            </p>
            <div className="mt-4 px-3.5 py-2 rounded-full bg-[var(--s2)] border border-[var(--line)] text-[12px] text-[var(--t3)] max-w-sm">
              {tr("No messages exchanged yet in this conversation. Type a message below to start chatting.")}
            </div>
          </div>
        ) : (
          /* Render loaded real database messages */
          <div className="mx-auto w-full max-w-[760px] flex flex-col">
            {messages.map((msg, index) => {
              const isMe = msg.direction ? msg.direction === "out" : !msg.is_from_instagram
              const isAi =
                (msg as any).is_ai_agent ||
                (msg.sender_username && msg.sender_username.toLowerCase().includes("ai"))
              const timeStr = formatMsgTime(msg.created_at)
              const system = describeMessage(msg.content, isAr ? "ar" : "en")
              const isArabic = isArabicText(system?.label ?? msg.content)
              const previous = messages[index - 1]
              const day = new Date(msg.created_at).toDateString()
              const newDay = !previous || new Date(previous.created_at).toDateString() !== day
              // Consecutive messages from one side share a single name and time line.
              const grouped =
                !newDay &&
                previous.direction === msg.direction &&
                previous.sender_username === msg.sender_username &&
                new Date(msg.created_at).getTime() - new Date(previous.created_at).getTime() < 5 * 60_000

              return (
                <Fragment key={msg.id}>
                  {newDay && (
                    <div className="flex items-center gap-3 py-3 text-[12px] text-[var(--t4)]">
                      <span className="h-px flex-1 bg-[var(--line)]" />
                      {new Date(msg.created_at).toLocaleDateString(isAr ? "ar-EG" : "en-GB", { day: "numeric", month: "long" })}
                      <span className="h-px flex-1 bg-[var(--line)]" />
                    </div>
                  )}
                  {system?.kind === "event" ? (
                    <div className="self-center my-2 flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--s2)] px-3 py-1 text-[12px] text-[var(--t3)]">
                      <MousePointerClick className="size-3.5" />
                      <span dir="auto">{system.label}</span>
                      <span className="text-[var(--t4)]">{timeStr}</span>
                    </div>
                  ) : (
                    <div className={cn("flex flex-col max-w-[78%]", isMe ? "items-end self-end" : "items-start self-start", grouped ? "mt-1" : "mt-3")}>
                      {!grouped && (
                        <span className="text-[12px] text-[var(--t4)] mb-1 px-1">
                          {isAi ? tr("AI Agent") : isMe ? (msg as any).sender_username || tr("You") : resolvedDisplayName}
                          {timeStr ? ` · ${timeStr}` : ""}
                        </span>
                      )}
                      <div
                        dir={isArabic ? "rtl" : "auto"}
                        data-keep-dark={isMe && !isAi && platformTheme.outBubble.includes("text-white") ? true : undefined}
                        className={cn(
                          "rounded-[18px] px-3.5 py-2 text-[14.5px] leading-[1.6] border whitespace-pre-wrap break-words",
                          isArabic && "font-arabic",
                          isAi
                            ? "rounded-ee-md bg-[var(--goldbg)] text-[var(--t1)] border-[var(--goldline)]"
                            : isMe
                            ? cn("rounded-ee-md", platformTheme.outBubble)
                            : "rounded-es-md bg-[var(--s3)] text-[var(--t1)] border-transparent"
                        )}
                      >
                        {system ? (
                          <span className="flex items-center gap-2">
                            <LayoutTemplate className="size-4 shrink-0 opacity-70" />
                            <span>{system.label}</span>
                          </span>
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                  )}
                </Fragment>
              )
            })}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Floating "New messages ↓" pill */}
      {hasNewMessages && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[var(--s3)] border border-[var(--goldline)] text-[var(--gold)] text-[12px] font-medium shadow-[var(--shadow-pop)] hover:bg-[var(--s4)] flex items-center gap-1.5 transition-colors motion-fade-in-up cursor-pointer"
        >
          <span>{tr("New messages")} ↓</span>
        </button>
      )}

      {/* 3. Copilot Card pinned above composer matching 08-mobile-inbox.png */}
      {copilotSuggestion && (
        <div className="mx-3.5 mb-2.5 p-3 rounded-[12px] bg-[var(--s1)] border border-[var(--goldline)] shrink-0 z-20 shadow-lg relative">
          {/* Card Header: ✦ Copilot · {intent} + Dismiss X */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12.5px] truncate">
              <span className="text-[var(--gold)] font-medium flex items-center gap-1 shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                <span>{tr("Copilot")}</span>
              </span>
              <span className="text-[var(--t3)] truncate">· {copilotSuggestion.intent}</span>
            </div>

            <button
              type="button"
              onClick={() => setCopilotDismissed(true)}
              aria-label={tr("Dismiss suggestion")}
              className="w-11 h-11 -my-2.5 -me-2.5 rounded-full text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s2)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Suggestion Bubble inside (--s2, RTL, tap inserts into composer) */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => handleInsertSuggestion(copilotSuggestion.text)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                handleInsertSuggestion(copilotSuggestion.text)
              }
            }}
            dir="rtl"
            className="mt-2.5 p-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-[14px] sm:text-[15px] leading-[1.6] text-[var(--t1)] font-arabic cursor-pointer hover:bg-[var(--s3)] transition-colors active:scale-[0.99] focus:outline-none focus:ring-1 focus:ring-[var(--gold)]"
            title={tr("Tap to insert suggestion into reply box")}
          >
            {copilotSuggestion.text}
          </div>
        </div>
      )}

      {/* Quick Automations Popup */}
      {isAutomationOpen && (
        <div className="absolute bottom-24 start-4 end-4 md:left-auto md:right-4 md:w-80 bg-[var(--s2)] border border-[var(--line)] rounded-xl shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-2.5 py-1.5 text-[12px] tabular-nums text-[var(--t3)] flex items-center justify-between border-b border-[var(--line)] mb-1">
            <span className="flex items-center gap-1.5 text-[var(--gold)]">
              <Zap className="w-3 h-3" /> {tr("Quick Automations")}
            </span>
            <button
              type="button"
              onClick={() => setIsAutomationOpen(false)}
              className="hover:text-[var(--t1)]"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto space-y-1 p-1 scrollbar-thin scrollbar-thumb-[var(--line2)]">
            {automations.map((auto: any) => (
              <button
                key={auto.id}
                type="button"
                onClick={() => {
                  handleInsertSuggestion(auto.response_content?.message || auto.name)
                  setIsAutomationOpen(false)
                }}
                className="w-full text-start px-2.5 py-2 rounded-[6px] hover:bg-[var(--s3)] text-[12px] text-[var(--t1)] transition-colors flex items-center gap-2"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[var(--t3)] shrink-0" />
                <span className="truncate flex-1">{auto.name}</span>
              </button>
            ))}
            {automations.length === 0 && (
              <div className="px-3 py-4 text-center text-[var(--t3)] text-xs">
                {tr("No automations configured yet.")}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Composer pinned to bottom with env(safe-area-inset-bottom) ≥ 26px */}
      <div className="border-t border-[var(--line)] bg-[var(--bg)] shrink-0 z-20 px-3 pt-2.5 pb-[max(26px,calc(env(safe-area-inset-bottom)+8px))]">
        {sendError && (
          <div className="flex items-center justify-between text-[12px] text-[var(--red)] px-2 pb-2">
            <span>{sendError}</span>
            <button
              type="button"
              onClick={() => handleSendMessage(lastFailedText || inputText)}
              className="underline font-medium hover:text-[var(--t1)] cursor-pointer ms-2"
            >
              {tr("Retry")}
            </button>
          </div>
        )}

        {/* Mobile Composer Row (+ Attach, Pill Input, Circular Send Button) */}
        <div className="flex items-end gap-2 max-w-full">

          {/* Pill Input (radius 22, --s2, auto-grows up to 5 lines then scrolls) */}
          <div className={cn(
            "flex-1 min-w-0 rounded-[22px] bg-[var(--s2)] border border-[var(--line)] px-4 py-2.5 transition-colors flex items-center",
            platformTheme.focusBorder
          )}>
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={handleTextareaChange}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !sending) {
                  e.preventDefault()
                  handleSendMessage()
                }
              }}
              placeholder={isAr ? "اكتب رد…" : platformTheme.placeholder}
              className="w-full bg-transparent text-[15px] text-[var(--t1)] placeholder:text-[var(--t4)] focus:outline-none resize-none leading-normal font-arabic max-h-[120px] scrollbar-none"
              dir="auto"
              disabled={sending}
            />
          </div>

          {/* 44px Circular Primary Send Button */}
          <button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={sending || !inputText.trim()}
            aria-label={`Send via ${platformTheme.name}`}
            className={cn(
              "w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-sm active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed",
              platformTheme.sendBg,
              platformTheme.sendText
            )}
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Desktop Quick Tools Toolbar (shown on md: screens for power tools) */}
        <div className="hidden md:flex items-center justify-between pt-2 border-t border-[var(--line)]/50 mt-2 px-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setInputText((prev) => prev + " 👋")}
              className="p-1.5 rounded-[5px] text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s3)] transition-colors cursor-pointer"
              title={tr("Insert emoji")}
              aria-label={tr("Insert emoji")}
            >
              <Smile className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setInputText((prev) => prev + (prev ? "\n" : "") + "Payment link: ")
                textareaRef.current?.focus()
              }}
              className="p-1.5 rounded-[5px] text-[var(--t3)] hover:text-[var(--t1)] hover:bg-[var(--s3)] transition-colors cursor-pointer"
              title={tr("Insert payment link")}
              aria-label={tr("Insert payment link")}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsAutomationOpen(!isAutomationOpen)}
              className="p-1.5 rounded-[5px] text-[var(--t3)] hover:text-[var(--gold)] hover:bg-[var(--s3)] transition-colors cursor-pointer"
              title={tr("Quick automations")}
              aria-label={tr("Quick automations")}
            >
              <Zap className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRewriteInEgyptian}
              disabled={rewriting}
              className="h-[24px] disabled:opacity-60 px-2 rounded-[5px] border border-[var(--line)] bg-[var(--s1)] hover:bg-[var(--s3)] text-[12px] font-medium text-[var(--t2)] hover:text-[var(--gold2)] flex items-center gap-1.5 transition-colors cursor-pointer ms-1"
              title={tr("Rewrite message in friendly Egyptian dialect")}
            >
              {rewriting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-[var(--gold)]" />}
              <span>{rewriting ? tr("Rewriting…") : tr("Rewrite in Egyptian")}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[12px] text-[var(--t3)]">
            <span>{tr("Ctrl + Enter to send")}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
