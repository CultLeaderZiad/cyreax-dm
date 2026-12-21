"use client"

import React from "react"
import useSWR from "swr"
import { ArrowRight } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"
import { funnelSteps, type FunnelCounts } from "@/lib/analytics/funnel-steps"

/** Comment-to-DM funnel from the workspace's real automation events and leads. */
export function ReelOrderFunnel({ onFullInsights }: { onFullInsights?: () => void }) {
  const { tr } = useTr()
  const { data, isLoading } = useSWR<{ funnel?: FunnelCounts }>("/api/analytics/funnel", fetcher)
  const steps = funnelSteps(data?.funnel)

  if (isLoading || steps.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-5 select-none space-y-3 text-center">
        <h3 className="text-[13.5px] font-semibold text-[var(--t1)] tracking-tight">{tr("Reel → order funnel")}</h3>
        <p className="text-xs text-[var(--t3)] max-w-sm mx-auto">
          {isLoading ? tr("Loading...") : tr("The funnel appears once your comment-to-DM automations have run.")}
        </p>
        {!isLoading && (
          <Link href="/dashboard/automations">
            <Button variant="secondary" size="sm" className="h-[28px] text-xs mt-1">
              {tr("Open automations")}
            </Button>
          </Link>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 select-none space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-[13.5px] font-semibold text-[var(--t1)] tracking-tight">{tr("Reel → order funnel")}</h3>
          <p className="text-[11px] text-[var(--t3)] mt-0.5">{tr("All time · all automations")}</p>
        </div>
        <button
          type="button"
          onClick={onFullInsights}
          className="text-[11.5px] font-medium text-[var(--t3)] hover:text-[var(--t1)] flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span>{tr("Full insights")}</span>
          <ArrowRight className="w-3 h-3 text-[var(--t3)] rtl:rotate-180" />
        </button>
      </div>

      <div className="space-y-3 pt-1">
        {steps.map((step, i) => (
          <div key={step.key} className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-[var(--t2)] font-medium">{tr(step.label)}</span>
              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span className="text-[var(--t1)] font-semibold">{step.count.toLocaleString()}</span>
                <span className="text-[var(--t3)] w-9 text-end">{step.percent}%</span>
              </div>
            </div>
            <div className="h-4 rounded-md bg-[var(--s2)] overflow-hidden">
              <div
                className="h-full rounded-md bg-[var(--gold)] transition-all duration-500"
                style={{ width: `${step.percent}%`, opacity: 0.95 - i * 0.13 }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
