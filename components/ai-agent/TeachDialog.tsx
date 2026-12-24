"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useTr } from "@/lib/i18n/useTr"

/** Saves an answer to one question, so the assistant knows it from the next message on. */
export function TeachDialog({ question, onClose, onSaved }: { question: string | null; onClose: () => void; onSaved: () => void }) {
  return (
    <Dialog open={Boolean(question)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
        {question && <TeachForm key={question} question={question} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  )
}

function TeachForm({ question, onClose, onSaved }: { question: string; onClose: () => void; onSaved: () => void }) {
  const { tr } = useTr()
  const [answer, setAnswer] = useState("")
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/ai-agent/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "faq", title: question, body: answer.trim() }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        toast.error(body.error || tr("Could not save Q&A"))
        return
      }
      toast.success(tr("The agent will use this answer from now on"))
      onSaved()
      onClose()
    } catch {
      toast.error(tr("Network error saving knowledge"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-base font-semibold">{tr("Teach the agent how to answer this customer query.")}</DialogTitle>
        <DialogDescription className="text-sm text-[var(--t2)]" dir="auto">“{question}”</DialogDescription>
      </DialogHeader>
      <textarea
        rows={4}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        placeholder={tr("Write the answer in your customers' dialect...")}
        aria-label={tr("Write the answer in your customers' dialect...")}
        dir="auto"
        className="w-full bg-[var(--s2)] border border-[var(--line2)] rounded-[12px] p-3 text-base sm:text-sm text-[var(--t1)] placeholder:text-[var(--t3)] focus:outline-none focus:border-[var(--gold)] resize-none leading-relaxed"
      />
      <DialogFooter className="gap-2">
        <Button variant="secondary" onClick={onClose}>{tr("Cancel")}</Button>
        <Button onClick={save} disabled={!answer.trim() || saving}>{tr("Save")}</Button>
      </DialogFooter>
    </>
  )
}
