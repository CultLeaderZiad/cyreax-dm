"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Pill } from "@/components/ui/Pill"
import { Button } from "@/components/ui/button"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"
import type { UnansweredQuestion } from "@/lib/ai-agent/unanswered"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"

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
  const [answer, setAnswer] = useState("")
  const [saving, setSaving] = useState(false)

  const questions = data?.questions || []

  const save = async () => {
    if (!selected || !answer.trim()) return
    setSaving(true)
    try {
      const res = await fetch("/api/ai-agent/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "faq", title: selected.question, body: answer.trim() }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        toast.error(body.error || tr("Could not save Q&A"))
        return
      }
      toast.success(tr("The agent will use this answer from now on"))
      setSelected(null)
      setAnswer("")
      await mutate()
    } catch {
      toast.error(tr("Network error saving knowledge"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 select-none space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-[13.5px] font-semibold text-[var(--t1)] tracking-tight">
            {tr("Questions the agent couldn't answer")}
          </h3>
          {questions.length > 0 && (
            <Pill variant="amber" dot={false}>
              {questions.length}
            </Pill>
          )}
        </div>
        <p className="text-[11px] text-[var(--t3)]">{tr("Answer once, the agent learns it for this workspace")}</p>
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
              <span dir="auto" className="text-[13px] font-medium text-[var(--t1)] truncate">
                {q.question}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <bdi className="font-mono text-[11px] text-[var(--t3)] tabular-nums">{q.count}×</bdi>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSelected(q)
                    setAnswer("")
                  }}
                  className="h-[26px] px-2.5 text-[11px] font-medium"
                >
                  {tr("Add answer")}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="sm:max-w-md bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">{tr("Teach the agent how to answer this customer query.")}</DialogTitle>
            <DialogDescription className="text-xs text-[var(--t3)]" dir="auto">
              “{selected?.question}”
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <textarea
              rows={3}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={tr("Write the answer in your customers' dialect...")}
              dir="auto"
              className="w-full bg-[var(--s2)] border border-[var(--line)] rounded-[6px] p-2.5 text-xs text-[var(--t1)] placeholder:text-[var(--t4)] focus:outline-none resize-none leading-relaxed"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSelected(null)} className="h-[28px] text-xs">
              {tr("Cancel")}
            </Button>
            <Button size="sm" onClick={save} disabled={!answer.trim() || saving} className="h-[28px] text-xs">
              {tr("Save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
