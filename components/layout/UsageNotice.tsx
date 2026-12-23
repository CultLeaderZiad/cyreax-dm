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
  used: number
}

export function UsageNotice() {
  const { tr, trf } = useTr()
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

  const names: Record<string, string> = {
    workspaces: tr("Workspaces"),
    channels: tr("Channels"),
    contacts: tr("Contacts"),
    aiReplies: tr("AI replies"),
    broadcasts: tr("Broadcasts"),
    seats: tr("Team seats"),
  }
  const describe = (warning: UsageMetric) => {
    const values = { name: names[warning.metric] || warning.metric, used: warning.used, limit: warning.limit }
    if (warning.message?.includes("paused")) return trf("{name}: paused until the subscription is active.", values)
    if (warning.level === "hard" || warning.remaining === 0) return trf("{name}: plan limit reached ({used}/{limit}).", values)
    return trf("{name}: close to the plan limit ({used}/{limit}).", values)
  }

  return (
    <div className="mx-4 mt-4 md:mx-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-[var(--line2)] bg-[var(--s1)] px-3.5 py-2.5 text-[13px] text-[var(--t2)]">
      <span className={`size-2 shrink-0 rounded-full ${hard ? "bg-[var(--red)]" : "bg-[var(--amber)]"}`} aria-hidden="true" />
      {warnings.map((warning) => (
        <span key={warning.metric}>{describe(warning)}</span>
      ))}
      <Link href="/dashboard/usage" className="ms-auto shrink-0 font-semibold text-[var(--gold)] hover:underline">
        {tr("View usage")}
      </Link>
    </div>
  )
}
