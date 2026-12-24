"use client"

import { Inbox } from "lucide-react"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { useTr } from "@/lib/i18n/useTr"
import s from "./inbox.module.css"

export const INBOX_CHANNELS = ["instagram", "messenger", "telegram", "webchat"] as const
const EN: Record<string, string> = { all: "All", instagram: "Instagram", messenger: "Messenger", telegram: "Telegram", webchat: "Website" }
const AR: typeof EN = { all: "الكل", instagram: "إنستجرام", messenger: "ماسنجر", telegram: "تليجرام", webchat: "الموقع" }

/** Facebook conversations arrive through Messenger, so both share one inbox. */
export const inboxChannel = (platform?: string | null) => {
  const key = (platform || "instagram").toLowerCase()
  return key === "facebook" ? "messenger" : key
}

/** One inbox per platform. Empty ones stay listed, so a platform never seems to be missing. */
export function ChannelTabs({ conversations, value, onChange, side = false }: { conversations: Array<{ platform?: string | null; status?: string | null; unread?: boolean }>; value: string; onChange: (value: string) => void; side?: boolean }) {
  const { tr, trf } = useTr()
  const names = useLanguage().language === "ar" ? AR : EN
  const open = conversations.filter((item) => (item.status || "open") === "open")
  return (
    <div className={side ? s.rail : s.tabs} role="group" aria-label={tr("Channels")}>
      {["all", ...INBOX_CHANNELS].map((id) => {
        const mine = id === "all" ? open : open.filter((item) => inboxChannel(item.platform) === id)
        const unread = mine.filter((item) => item.unread).length
        return (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
            <span className={s.mark}>
              {id === "all" ? <Inbox aria-hidden="true" /> : <ChannelBadge channel={id} size="md" aria-hidden="true" />}
              {unread > 0 && <i><span className="sr-only">{trf("{count} unread", { count: unread })}</span></i>}
            </span>
            <span>{names[id]}</span>
            <small>{mine.length}</small>
          </button>
        )
      })}
    </div>
  )
}
