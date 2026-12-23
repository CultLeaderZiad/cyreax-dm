"use client"

import type { CSSProperties } from "react"
import { formatLeft, type ReplyWindow } from "@/lib/inbox/reply-window"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { useTr } from "@/lib/i18n/useTr"
import { cn } from "@/lib/utils"

/** Time left to answer a customer: the words carry the meaning, the draining line makes a list scannable. */
export function ReplyWindowMeter({ window, className }: { window: ReplyWindow; className?: string }) {
  const { trf } = useTr()
  const { language } = useLanguage()
  const time = formatLeft(window.msLeft, language === "ar")
  const closing = window.state === "closing"
  const human = window.state === "human_only"

  return (
    <span className={cn("flex items-center gap-2 text-[12px]", className)}>
      <span className={cn("shrink-0 tabular-nums", closing ? "font-semibold text-[var(--gold)]" : "text-[var(--t3)]")}>
        {human ? trf("Team reply only, {time} left", { time }) : trf("{time} left to reply", { time })}
      </span>
      <span className="window-meter h-[3px] min-w-6 flex-1 overflow-hidden rounded-full bg-[var(--s4)]" aria-hidden="true">
        <span
          className={closing ? "bg-[var(--gold)]" : "bg-[var(--t4)]"}
          style={{ "--left": Math.max(window.left, 0.02) } as CSSProperties}
        />
      </span>
    </span>
  )
}
