"use client"

import Link from "next/link"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"

interface Log { id: string; question: string; answer: string; handoff: boolean }

/** What the assistant was asked and what it answered, newest first. */
export default function AiLogsPage() {
  const { tr } = useTr()
  const { data, error, isLoading } = useSWR<{ logs?: Log[]; migration_required?: boolean }>("/api/ai-agent/logs", fetcher)
  const logs = data?.logs || []
  const failed = error || data?.migration_required
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-medium text-[var(--t1)]">{tr("Recent answers")}</h1>
        <Link href="/dashboard/ai-engine" className="inline-flex h-11 items-center rounded-[12px] border border-[var(--line2)] bg-[var(--s2)] px-4 text-[14px] font-semibold text-[var(--t1)] hover:bg-[var(--s3)]">{tr("Assistant settings")}</Link>
      </div>
      {isLoading || failed || logs.length === 0 ? (
        <p role="status" className="rounded-[18px] border border-[var(--line)] bg-[var(--s1)] p-6 text-[15px] text-[var(--t3)]">
          {isLoading ? tr("Loading...") : failed ? tr("Could not load the answers right now.") : tr("The assistant has not answered anyone yet.")}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)] rounded-[18px] border border-[var(--line)] bg-[var(--s1)]">
          {logs.map((log) => (
            <li key={log.id} className="space-y-1.5 p-4 text-[15px] leading-relaxed">
              <p dir="auto" className="font-semibold text-[var(--t1)]">{log.question}</p>
              {log.answer && <p dir="auto" className="text-[var(--t2)]">{log.answer}</p>}
              {log.handoff && <p className="text-[14px] text-[var(--amber)]">{tr("Handed to your team")}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
