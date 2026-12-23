"use client"

import { useMemo, useState } from "react"
import { busyHours } from "@/lib/analytics/busy-hours"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { fillSlots, useTr } from "@/lib/i18n/useTr"
import { cn } from "@/lib/utils"

const STEPS = [0, 25, 50, 75, 100]
const fill = (share: number) => (share === 0 ? "var(--s2)" : `color-mix(in oklab, var(--violet) ${20 + share * 0.8}%, var(--s2))`)

/** When new conversations start, by weekday and hour, to plan shifts and broadcasts. */
export function BusyHoursChart({ starts, className }: { starts: string[]; className?: string }) {
  const { tr, trf } = useTr()
  const { language } = useLanguage()
  const locale = language === "ar" ? "ar-EG" : "en-GB"
  const { grid, max, total, peak } = useMemo(() => busyHours(starts), [starts])
  const [active, setActive] = useState<{ day: number; hour: number } | null>(null)

  // Jan 2 2000 was a Sunday, so index 0 is Sunday like Date.getDay().
  const days = useMemo(() => {
    const short = new Intl.DateTimeFormat(locale, { weekday: "short" })
    const long = new Intl.DateTimeFormat(locale, { weekday: "long" })
    return Array.from({ length: 7 }, (_, i) => ({ short: short.format(new Date(2000, 0, 2 + i)), long: long.format(new Date(2000, 0, 2 + i)) }))
  }, [locale])
  const hourName = (hour: number) => new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true }).format(new Date(2000, 0, 2, hour))
  const describe = (day: number, hour: number) =>
    fillSlots(tr("{day}, {hour}: {count} new"), { day: days[day].long, hour: hourName(hour), count: grid[day][hour] })

  return (
    <section className={cn("rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-5 surface", className)}>
      <h2 className="font-display text-[16px] font-medium text-[var(--t1)]">{tr("When customers write")}</h2>
      <p className="mt-1 min-h-5 text-[13px] text-[var(--t3)]" aria-live="polite">
        {total === 0
          ? tr("New conversations will fill this in.")
          : active
            ? describe(active.day, active.hour)
            : peak && trf("Busiest: {day} around {hour}", { day: days[peak.day].long, hour: hourName(peak.hour) })}
      </p>

      <div className="mt-4 space-y-[2px]" onMouseLeave={() => setActive(null)}>
        {grid.map((hours, day) => (
          <div key={day} className="flex items-center gap-2">
            <span className="w-12 shrink-0 truncate text-[12px] text-[var(--t3)]">{days[day].short}</span>
            <div className="grid min-w-0 flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px]" dir="ltr" role="img" aria-label={`${days[day].long}: ${hours.reduce((a, b) => a + b, 0)}`}>
              {hours.map((count, hour) => (
                <span
                  key={hour}
                  onMouseEnter={() => setActive({ day, hour })}
                  onTouchStart={() => setActive({ day, hour })}
                  title={describe(day, hour)}
                  className={cn("h-6 rounded-[3px]", active?.day === day && active.hour === hour && "outline outline-1 outline-[var(--t1)]")}
                  style={{ background: fill(max ? (count / max) * 100 : 0) }}
                />
              ))}
            </div>
          </div>
        ))}
        <div className="flex gap-2 pt-1.5">
          <span className="w-12 shrink-0" />
          <div className="grid flex-1 grid-cols-4 text-[12px] text-[var(--t3)]" dir="ltr">
            {[0, 6, 12, 18].map((hour) => (
              <span key={hour}>{hourName(hour)}</span>
            ))}
          </div>
        </div>
      </div>

      {total > 0 && (
        <div className="mt-3 flex items-center justify-end gap-1.5 text-[12px] text-[var(--t3)]">
          <span>{tr("Fewer")}</span>
          {STEPS.map((step) => (
            <span key={step} className="size-3 rounded-[3px]" style={{ background: fill(step) }} aria-hidden="true" />
          ))}
          <span>{tr("More")}</span>
        </div>
      )}
    </section>
  )
}
