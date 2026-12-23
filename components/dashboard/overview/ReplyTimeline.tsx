"use client"

import Link from "next/link"
import type { CSSProperties } from "react"
import { ContactAvatar, avatarSrc } from "@/components/ui/ContactAvatar"
import { CLOSING_SOON_MS, formatLeft, type ReplyWindow } from "@/lib/inbox/reply-window"
import { STANDARD_WINDOW_MS } from "@/lib/channels/window"
import { displayName } from "@/lib/ui/contactName"
import { fillSlots, useTr } from "@/lib/i18n/useTr"
import { cn } from "@/lib/utils"
import type { Conversation } from "@/types/db"

const LANES = 3
const LANE_HEIGHT = 46
/** Avatars nearer than this share of the line would touch, so the later one moves up a lane. */
const MIN_GAP = 0.1
const TICKS = [0, 6, 12, 18, 24]

/** Every waiting customer placed on the 24 hours they have left, "now" at the reading edge. */
export function ReplyTimeline({ rows }: { rows: Array<{ item: Conversation; window: ReplyWindow }> }) {
  const { tr, language } = useTr()
  const isAr = language === "ar"
  const lastInLane: number[] = Array(LANES).fill(-1)
  const placed = rows
    .filter((row) => row.window.state !== "human_only")
    .flatMap((row) => {
      const at = Math.min(1, row.window.msLeft / STANDARD_WINDOW_MS)
      const lane = lastInLane.findIndex((last) => last < 0 || at - last >= MIN_GAP)
      if (lane === -1) return []
      lastInLane[lane] = at
      return [{ ...row, at, lane }]
    })
  const lanes = Math.max(1, ...placed.map((row) => row.lane + 1))

  return (
    <div className="px-9 pb-1 pt-2">
      <div className="relative" style={{ height: lanes * LANE_HEIGHT + 14 }}>
        <div
          className="absolute inset-y-0 -start-4 rounded-[10px] bg-[var(--goldbg)]"
          style={{ width: `calc(${(CLOSING_SOON_MS / STANDARD_WINDOW_MS) * 100}% + 16px)` }}
          aria-hidden="true"
        />
        <div className="absolute inset-x-[-16px] bottom-0 h-px bg-[var(--line3)]" aria-hidden="true" />
        <ul>
          {placed.map(({ item, window, at, lane }, index) => {
            const name = displayName(item, isAr ? "ar" : "en")
            const closing = window.state === "closing"
            const label = `${name}: ${fillSlots(tr("{time} left to reply"), { time: formatLeft(window.msLeft, isAr) })}`
            return (
              <li
                key={item.id}
                className="timeline-pin absolute bottom-0 flex w-0 flex-col items-center"
                style={{ insetInlineStart: `${at * 100}%`, "--i": index } as CSSProperties}
              >
                <Link
                  href={`/dashboard/inbox?c=${encodeURIComponent(item.id)}`}
                  aria-label={label}
                  title={label}
                  className={cn(
                    "shrink-0 rounded-full border-2 bg-[var(--s1)] outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold2)]",
                    closing ? "border-[var(--gold)]" : "border-[var(--line3)] hover:border-[var(--t3)]"
                  )}
                >
                  <ContactAvatar name={name} src={avatarSrc(item.recipient_avatar_url, item.id)} className="size-8 border-0" textClassName="text-[12px]" />
                </Link>
                <span className={cn("w-px", closing ? "bg-[var(--gold)]" : "bg-[var(--line3)]")} style={{ height: lane * LANE_HEIGHT + 10 }} aria-hidden="true" />
              </li>
            )
          })}
        </ul>
      </div>
      <div className="relative mt-2 h-5 text-[12px] tabular-nums text-[var(--t3)]" aria-hidden="true">
        {TICKS.map((hour) => (
          <span key={hour} className="absolute flex w-0 justify-center whitespace-nowrap" style={{ insetInlineStart: `${(hour / 24) * 100}%` }}>
            {hour === 0 ? tr("Now") : formatLeft(hour * 3_600_000 - (hour === 24 ? 1 : 0), isAr).replace(/^23.*/, isAr ? "24 س" : "24h")}
          </span>
        ))}
      </div>
    </div>
  )
}
