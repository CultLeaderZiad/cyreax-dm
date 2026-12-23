"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

const WIDTH = 100
const HEIGHT = 40

/** Smooth line through the points without overshooting below zero. */
function linePath(points: Array<[number, number]>): string {
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`
      const [px, py] = points[i - 1]
      const mid = (px + x) / 2
      return `C${mid},${py} ${mid},${y} ${x},${y}`
    })
    .join(" ")
}

/** New conversations per day: one series, read by hover, touch or the day labels. */
export function TrendChart({ days }: { days: Array<{ key: string; label: string; count: number }> }) {
  const [hovered, setHovered] = useState<number | null>(null)
  const active = hovered ?? days.length - 1
  const top = Math.max(...days.map((day) => day.count), 1)
  const x = (i: number) => ((i + 0.5) / days.length) * WIDTH
  const y = (count: number) => HEIGHT - (count / top) * (HEIGHT - 4) - 1
  const points = days.map((day, i) => [x(i), y(day.count)] as [number, number])
  const line = linePath(points)
  const dense = days.length > 10

  return (
    <div dir="ltr">
      <div className="relative h-[200px]" onMouseLeave={() => setHovered(null)}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="chart-reveal absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <path d={`${line} L${points[points.length - 1][0]},${HEIGHT} L${points[0][0]},${HEIGHT} Z`} fill="var(--violet)" opacity="0.12" />
          <path d={line} fill="none" stroke="var(--violet)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute inset-y-0 w-px bg-[var(--line3)]" style={{ left: `${x(active)}%` }} aria-hidden="true" />
        <span
          className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--s1)] bg-[var(--violet)]"
          style={{ left: `${x(active)}%`, top: `${(y(days[active].count) / HEIGHT) * 100}%` }}
          aria-hidden="true"
        />
        <span
          className={cn(
            "absolute top-0 -translate-y-full whitespace-nowrap rounded-[8px] border border-[var(--line2)] bg-[var(--s2)] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[var(--t1)]",
            active > days.length / 2 ? "-translate-x-full" : ""
          )}
          style={{ left: `${x(active)}%` }}
          aria-hidden="true"
        >
          {days[active].count}
        </span>
        <ul className="absolute inset-0 flex">
          {days.map((day, i) => (
            <li key={day.key} className="h-full flex-1" onMouseEnter={() => setHovered(i)} onTouchStart={() => setHovered(i)}>
              <span className="sr-only">{`${day.label}: ${day.count}`}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-2 flex h-4 text-[12px] leading-4" aria-hidden="true">
        {days.map((day, i) => (
          <span key={day.key} className={cn("flex-1 whitespace-nowrap text-center", i === active ? "text-[var(--t1)]" : "text-[var(--t3)]")}>
            {!dense || i % 5 === 4 ? day.label : ""}
          </span>
        ))}
      </div>
    </div>
  )
}
