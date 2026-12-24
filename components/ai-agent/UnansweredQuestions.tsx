"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { Pill } from "@/components/ui/Pill"
import { Button } from "@/components/ui/button"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"
import type { UnansweredQuestion } from "@/lib/ai-agent/unanswered"
import { TeachDialog } from "@/components/ai-agent/TeachDialog"

interface UnansweredResponse {
  questions: UnansweredQuestion[]
  windowDays?: number
  migration_required?: boolean
}

/** Real questions the agent handed off to a human, from its own answer log. */
export function UnansweredQuestions() {
  const { tr } = useTr()
  const { data, error, isLoading, mutate } = useSWR<UnansweredResponse>("/api/ai-agent/unanswered", fetcher)
  const [selected, setSelected] = useState<UnansweredQuestion | null>(null)
  const questions = data?.questions || []

  return (
    <div className="rounded-[18px] border border-[var(--line)] bg-[var(--s1)] p-[18px] select-none space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-[17px] font-semibold text-[var(--t1)] tracking-tight">
            {tr("Questions the agent couldn't answer")}
          </h3>
          {questions.length > 0 && (
            <Pill variant="amber" dot={false}>
              {questions.length}
            </Pill>
          )}
        </div>
        <p className="text-[14px] text-[var(--t3)]">{tr("Answer once, the agent learns it for this workspace")}</p>
      </div>

      <div className="divide-y divide-[var(--line)]">
        {isLoading ? (
          <div className="py-6 text-center text-xs text-[var(--t3)]">{tr("Loading...")}</div>
        ) : error || data?.migration_required ? (
          <div className="py-6 text-center text-xs text-[var(--t3)]">{tr("Could not load the questions right now.")}</div>
        ) : questions.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--t3)]">
            {tr("No unanswered questions in the last 30 days.")}
          </div>
        ) : (
          questions.map((q) => (
            <div key={q.question} className="py-3 flex items-center justify-between gap-4 px-2 -mx-2 rounded-lg transition-colors hover:bg-[var(--s2)]/50">
              <span dir="auto" className="min-w-0 text-[15px] font-medium text-[var(--t1)]">
                {q.question}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <bdi className="font-mono text-[12px] text-[var(--t3)] tabular-nums">{q.count}×</bdi>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSelected(q)
                  }}
                  className="h-11 px-4 text-[14px] font-medium"
                >
                  {tr("Add answer")}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <TeachDialog question={selected?.question || null} onClose={() => setSelected(null)} onSaved={() => void mutate()} />
    </div>
  )
}
