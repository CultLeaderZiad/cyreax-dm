"use client"

import Link from "next/link"
import { ChannelBadge, type ChannelType } from "@/components/ui/ChannelBadge"
import { ContactAvatar, avatarSrc } from "@/components/ui/ContactAvatar"
import { ReplyTimeline } from "@/components/dashboard/overview/ReplyTimeline"
import { ReplyWindowMeter } from "@/components/inbox/ReplyWindowMeter"
import { useConversations } from "@/hooks/use-conversations"
import { useNow } from "@/hooks/use-now"
import { byDeadline } from "@/lib/inbox/reply-window"
import { displayName } from "@/lib/ui/contactName"
import { formatMessagePreview } from "@/lib/ui/eventLabels"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { useTr } from "@/lib/i18n/useTr"
import { cn } from "@/lib/utils"

const SHOWN = 4

/**
 * Instagram and Messenger stop accepting normal replies 24 hours after the
 * customer's last message. This lists who is waiting, closest deadline first.
 */
export function ReplyWindowPanel({ waitingForHuman, className }: { waitingForHuman: number; className?: string }) {
  const { tr, trf } = useTr()
  const { language } = useLanguage()
  const lang = language === "ar" ? "ar" : "en"
  const now = useNow()
  const { conversations, error, isLoading } = useConversations()
  const waiting = byDeadline(conversations, now)
  const closing = waiting.filter((row) => row.window.state === "closing").length

  return (
    <section className={cn("flex flex-col rounded-[16px] border border-[var(--line)] bg-[var(--s1)] surface", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
        <div>
          <h2 className="font-display text-[18px] font-medium text-[var(--t1)]">{tr("Reply before the window closes")}</h2>
          <p className="mt-1 text-[13px] text-[var(--t3)]">
            {closing > 0
              ? trf("{count} close within 4 hours", { count: closing })
              : tr("Instagram and Messenger allow normal replies for 24 hours.")}
          </p>
        </div>
        {waitingForHuman > 0 && (
          <Link href="/dashboard/inbox?view=needs_human" className="rounded-[8px] border border-[var(--goldline)] bg-[var(--goldbg)] px-3 py-1.5 text-[13px] font-medium text-[var(--gold)] transition-colors hover:border-[var(--gold)]">
            {trf("{count} handed over by the AI", { count: waitingForHuman })}
          </Link>
        )}
      </header>

      {isLoading ? (
        <div className="space-y-2 p-5 pt-2" aria-busy="true">
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-14 animate-pulse rounded-[10px] bg-[var(--s2)]" />
          ))}
        </div>
      ) : error ? (
        <p className="p-5 pt-2 text-[14px] text-[var(--red)]">{tr("Conversations did not load. Refresh the page to try again.")}</p>
      ) : waiting.length === 0 ? (
        <div className="flex flex-1 flex-col items-start justify-center px-5 pb-8 pt-4">
          <p className="text-[15px] font-medium text-[var(--t1)]">{tr("Every customer has an answer.")}</p>
          <p className="mt-1 text-[13px] text-[var(--t3)]">{tr("New messages show up here with the time left to reply.")}</p>
        </div>
      ) : (
        <>
        <ReplyTimeline rows={waiting} />
        <ul className="mt-3 flex-1 border-t border-[var(--line)] px-2 pt-2">
          {waiting.slice(0, SHOWN).map(({ item, window }) => {
            const name = displayName(item, lang)
            const channel = (item.platform === "facebook" ? "messenger" : item.platform || "instagram") as ChannelType
            return (
              <li key={item.id}>
                <Link
                  href={`/dashboard/inbox?c=${encodeURIComponent(item.id)}`}
                  className="flex items-center gap-3 rounded-[10px] px-3 py-2.5 outline-none transition-colors hover:bg-[var(--s2)] focus-visible:outline-2 focus-visible:outline-[var(--gold2)]"
                >
                  <span className="relative shrink-0">
                    <ContactAvatar name={name} src={avatarSrc(item.recipient_avatar_url, item.id)} className="size-9" textClassName="text-[12px]" />
                    <ChannelBadge channel={channel} size="sm" className="absolute -bottom-0.5 -end-0.5 size-3.5 rounded-full border border-[var(--s1)]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-[var(--t1)]"><bdi>{name}</bdi></span>
                    <span className="block truncate text-[13px] text-[var(--t3)]"><bdi>{formatMessagePreview(item.last_message_preview || "", lang)}</bdi></span>
                    <ReplyWindowMeter window={window} className="mt-1.5 sm:hidden" />
                  </span>
                  <ReplyWindowMeter window={window} className="hidden w-[230px] shrink-0 sm:flex" />
                </Link>
              </li>
            )
          })}
        </ul>
        </>
      )}

      {waiting.length > 0 && (
        <footer className="p-5 pt-3">
          <Link href="/dashboard/inbox?view=closing" className="text-[13px] font-medium text-[var(--t2)] underline-offset-4 hover:text-[var(--t1)] hover:underline">
            {trf("Open all {count} in the inbox", { count: waiting.length })}
          </Link>
        </footer>
      )}
    </section>
  )
}
