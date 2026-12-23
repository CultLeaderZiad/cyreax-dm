"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useTr } from "@/lib/i18n/useTr"

interface UsageMetric {
  metric: string
  level: "ok" | "soft" | "hard"
  message: string
  remaining: number | null
  limit: number
}

export function UsageNotice() {
  const { tr } = useTr()
  const [warnings, setWarnings] = useState<UsageMetric[]>([])

  useEffect(() => {
    let cancelled = false
    fetch("/api/billing/usage")
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        if (cancelled || !Array.isArray(json?.metrics)) return
        setWarnings(
          json.metrics.filter((metric: UsageMetric) => metric.level === "soft" || metric.level === "hard" || (metric.limit >= 0 && metric.remaining === 0)),
        )
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (!warnings.length) return null
  const hard = warnings.some((warning) => warning.level === "hard" || warning.remaining === 0)

  return (
    <div className="mx-4 mt-4 md:mx-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-[var(--line2)] bg-[var(--s1)] px-3.5 py-2.5 text-[13px] text-[var(--t2)]">
      <span className={`size-2 shrink-0 rounded-full ${hard ? "bg-[var(--red)]" : "bg-[var(--amber)]"}`} aria-hidden="true" />
      {warnings.map((warning) => (
        <span key={warning.metric}>{warning.message || `${warning.metric} is at the plan limit.`}</span>
      ))}
      <Link href="/dashboard/usage" className="ms-auto shrink-0 font-semibold text-[var(--gold)] hover:underline">
        {tr("View usage")}
      </Link>
    </div>
  )
}
