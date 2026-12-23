"use client"

import type { ReactNode } from "react"
import { percentChange } from "@/lib/analytics/busy-hours"
import { useTr } from "@/lib/i18n/useTr"
import { cn } from "@/lib/utils"

export interface Kpi {
  id: string
  label: string
  value: string
  current: number | null
  previous: number | null
  /** "down" when a lower number is the better one (response time). */
  better?: "up" | "down"
  empty?: string
}

/** The headline numbers, each compared with the same length of time right before it. */
export function KpiStrip({ items }: { items: Kpi[] }) {
  return (
    <dl className="surface grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--line)] lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.id} className="flex flex-col bg-[var(--s1)] p-4 sm:p-5">
          <dt className="text-[13px] text-[var(--t3)]">{item.label}</dt>
          <dd className="font-display mt-3 text-[30px] font-medium leading-none tracking-[-0.03em] tabular-nums text-[var(--t1)] sm:text-[40px]" dir="ltr">
            <span className="block rtl:text-right">{item.value}</span>
          </dd>
          <Compare current={item.current} previous={item.previous} />
          <dd className="mt-3 text-[12px] leading-snug text-[var(--t3)]">
            <Change {...item} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** This period and the one before it as two bars on one scale, so the size of the change is visible. */
function Compare({ current, previous }: { current: number | null; previous: number | null }) {
  const top = Math.max(current ?? 0, previous ?? 0)
  return (
    <dd className="mt-5 space-y-1" aria-hidden="true">
      {[current, previous].map((value, i) => (
        <span key={i} className="block h-1 overflow-hidden rounded-full bg-[var(--s3)]">
          <span
            className={cn("grow-x block h-full rounded-full", i === 0 ? "bg-[var(--t1)]" : "bg-[var(--t4)]")}
            style={{ width: `${top > 0 && value ? (value / top) * 100 : 0}%` }}
          />
        </span>
      ))}
    </dd>
  )
}

function Change({ current, previous, better = "up", empty }: Kpi): ReactNode {
  const { tr, trf } = useTr()
  if (current == null) return empty ?? tr("No data in this period")
  const change = percentChange(current, previous)
  if (change == null) return tr("Nothing to compare with yet")
  if (change === 0) return tr("Same as the period before")
  const good = change > 0 === (better === "up")
  return (
    <>
      <span className={cn("font-semibold tabular-nums", good ? "text-[var(--green)]" : "text-[var(--red)]")}>
        {change > 0 ? trf("Up {percent}%", { percent: change }) : trf("Down {percent}%", { percent: -change })}
      </span>{" "}
      {tr("on the period before")}
    </>
  )
}
