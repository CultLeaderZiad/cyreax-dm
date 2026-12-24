"use client"

import React, { useState, useEffect, useCallback } from "react"
import * as ContextMenu from "@radix-ui/react-context-menu"
import * as Dialog from "@radix-ui/react-dialog"
import { cn } from "@/lib/utils"
import {
  CornerUpLeft,
  UserPlus,
  Check,
  Clock,
  Pause,
  Trash2,
  AlertTriangle,
} from "lucide-react"
import { toast } from "sonner"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

export interface ConversationContextMenuProps {
  children: React.ReactNode
  conversationId?: string
  contactName?: string
  /** The customer on the other end, so tr("Pause AI") can find their contact record. */
  recipientId?: string
  platform?: string
  status?: string | null
  assignedTo?: string | null
  /** The signed-in account id, so "Assign to me" can tell whether it already is. */
  myAccountId?: string | null
  botPaused?: boolean
  onReply?: () => void
  /** Called after any action that changed the conversation, so the list refreshes. */
  onChanged?: () => void
  isFocused?: boolean
}

export function ConversationContextMenu({
  children,
  conversationId,
  contactName = "conversation",
  recipientId,
  platform,
  status,
  assignedTo,
  myAccountId,
  botPaused = false,
  onReply,
  onChanged,
  isFocused = false,
}: ConversationContextMenuProps) {
  const { tr, trf } = useTr()
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const assignedToMe = Boolean(myAccountId && assignedTo === myAccountId)
  const resolved = status === "resolved"

  const patch = useCallback(
    async (body: Record<string, unknown>, success: string) => {
      if (!conversationId) return
      const res = await fetch(`/api/inbox/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => null)
      const data = await res?.json().catch(() => ({}))
      if (!res?.ok) {
        toast.error(data?.error || tr("Could not update the conversation"))
        return
      }
      toast.success(success)
      onChanged?.()
    },
    [conversationId, onChanged],
  )

  const handleReply = useCallback(() => onReply?.(), [onReply])
  const handleAssign = useCallback(
    () => patch({ assignedTo: assignedToMe ? null : "me" }, assignedToMe ? "Unassigned" : `Assigned ${contactName} to you`),
    [patch, assignedToMe, contactName],
  )
  const handleMarkDone = useCallback(
    () => patch({ status: resolved ? "open" : "resolved" }, resolved ? "Conversation reopened" : "Marked as done. It reopens if the customer writes again."),
    [patch, resolved],
  )
  const handleSnooze = useCallback((hours: number, label: string) => patch({ snoozeHours: hours }, `Snoozed ${label}`), [patch])

  const handlePauseAi = useCallback(async () => {
    if (!recipientId || !platform) return
    const channel = platform === "facebook" ? "messenger" : platform
    const res = await fetch("/api/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, externalId: recipientId, displayName: contactName, bot_paused: !botPaused }),
    }).catch(() => null)
    if (!res?.ok) {
      toast.error(tr("Could not change the AI setting for this chat"))
      return
    }
    toast.success(botPaused ? tr("AI resumed for this chat") : tr("AI paused for this chat. A person replies now."))
    onChanged?.()
  }, [recipientId, platform, botPaused, contactName, onChanged])

  const handleDeleteTrigger = useCallback(() => {
    setDeleteConfirmOpen(true)
  }, [])

  const handleConfirmDelete = async () => {
    setDeleteConfirmOpen(false)
    if (!conversationId) return
    const res = await fetch(`/api/inbox/conversations/${conversationId}`, { method: "DELETE" }).catch(() => null)
    if (!res?.ok) {
      toast.error(tr("Could not delete the conversation"))
      return
    }
    toast.success(fillSlots(tr("Deleted conversation with {name}"), { name: contactName }))
    onChanged?.()
  }

  // Keyboard shortcut listener when conversation element is focused
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // Don't intercept if user is typing in an input/textarea
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
      if (tag === "input" || tag === "textarea") return

      const key = e.key.toLowerCase()
      if (key === "r" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        handleReply()
      } else if (key === "a" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        void handleAssign()
      } else if (key === "e" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        void handleMarkDone()
      } else if (key === "h" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        void handleSnooze(24, "until tomorrow")
      } else if (key === "p" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        void handlePauseAi()
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault()
        handleDeleteTrigger()
      }
    },
    [handleReply, handleAssign, handleMarkDone, handleSnooze, handlePauseAi, handleDeleteTrigger]
  )

  return (
    <>
      <ContextMenu.Root>
        <ContextMenu.Trigger asChild onKeyDown={handleKeyDown}>
          {children}
        </ContextMenu.Trigger>

        <ContextMenu.Portal>
          <ContextMenu.Content
            className="z-50 w-[240px] bg-[var(--s1)] border border-[var(--line)] rounded-[12px] p-2 shadow-[var(--shadow-pop)] text-[var(--t1)] select-none focus:outline-none animate-in fade-in-50 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-120"
          >
            {/* Reply */}
            <ContextMenu.Item
              onSelect={handleReply}
              className="h-[40px] rounded-[8px] px-3 flex items-center justify-between text-[13px] text-[var(--t1)] hover:bg-[var(--s3)] focus:bg-[var(--s3)] focus:outline-none cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <CornerUpLeft className="size-[17px] text-[var(--t2)]" />
                <span>{tr("Reply")}</span>
              </div>
              <span className="text-[12px] tabular-nums text-[var(--t3)]">R</span>
            </ContextMenu.Item>

            {/* Assign to... */}
            <ContextMenu.Item
              onSelect={() => void handleAssign()}
              className="h-[40px] rounded-[8px] px-3 flex items-center justify-between text-[13px] text-[var(--t1)] hover:bg-[var(--s3)] focus:bg-[var(--s3)] focus:outline-none cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <UserPlus className="size-[17px] text-[var(--t2)]" />
                <span>{assignedToMe ? tr("Unassign") : tr("Assign to me")}</span>
              </div>
              <span className="text-[12px] tabular-nums text-[var(--t3)]">A</span>
            </ContextMenu.Item>

            {/* Mark as done */}
            <ContextMenu.Item
              onSelect={() => void handleMarkDone()}
              className="h-[40px] rounded-[8px] px-3 flex items-center justify-between text-[13px] text-[var(--t1)] hover:bg-[var(--s3)] focus:bg-[var(--s3)] focus:outline-none cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Check className="size-[17px] text-[var(--t2)]" />
                <span>{resolved ? tr("Reopen") : tr("Mark as done")}</span>
              </div>
              <span className="text-[12px] tabular-nums text-[var(--t3)]">E</span>
            </ContextMenu.Item>

            {/* Snooze */}
            <ContextMenu.Item
              onSelect={() => void handleSnooze(1, "for 1 hour")}
              className="h-[40px] rounded-[8px] px-3 flex items-center justify-between text-[13px] text-[var(--t1)] hover:bg-[var(--s3)] focus:bg-[var(--s3)] focus:outline-none cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Clock className="size-[17px] text-[var(--t2)]" />
                <span>{tr("Snooze 1 hour")}</span>
              </div>
            </ContextMenu.Item>
            <ContextMenu.Item
              onSelect={() => void handleSnooze(24, "until tomorrow")}
              className="h-[40px] rounded-[8px] px-3 flex items-center justify-between text-[13px] text-[var(--t1)] hover:bg-[var(--s3)] focus:bg-[var(--s3)] focus:outline-none cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Clock className="size-[17px] text-[var(--t2)]" />
                <span>{tr("Snooze until tomorrow")}</span>
              </div>
              <span className="text-[12px] tabular-nums text-[var(--t3)]">H</span>
            </ContextMenu.Item>

            {/* Pause AI for chat */}
            <ContextMenu.Item
              onSelect={() => void handlePauseAi()}
              className="h-[40px] rounded-[8px] px-3 flex items-center justify-between text-[13px] text-[var(--t1)] hover:bg-[var(--s3)] focus:bg-[var(--s3)] focus:outline-none cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Pause className="size-[17px] text-[var(--t2)]" />
                <span>{botPaused ? tr("Resume AI for chat") : tr("Pause AI for chat")}</span>
              </div>
              <span className="text-[12px] tabular-nums text-[var(--t3)]">P</span>
            </ContextMenu.Item>

            {/* 1px Separator */}
            <ContextMenu.Separator className="h-[1px] bg-[var(--line)] my-1.5" />

            {/* Delete conversation (red) */}
            <ContextMenu.Item
              onSelect={handleDeleteTrigger}
              className="h-[40px] rounded-[8px] px-3 flex items-center justify-between text-[13px] text-[var(--red)] hover:bg-[var(--redbg)] focus:bg-[var(--redbg)] focus:outline-none cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Trash2 className="size-[17px] text-[var(--red)]" />
                <span className="font-medium">{tr("Delete conversation")}</span>
              </div>
              <span className="text-[12px] tabular-nums text-[var(--red)]">⌫</span>
            </ContextMenu.Item>
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>

      {/* Delete Confirmation Step Dialog */}
      <Dialog.Root open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 animate-in fade-in-0 duration-140" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-[360px] bg-[var(--s1)] border border-[var(--line)] rounded-[12px] p-5 shadow-[0_20px_40px_rgba(0,0,0,0.8)] text-[var(--t1)] space-y-4 focus:outline-none">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-[var(--redbg)] border border-[rgba(242,85,90,0.25)] flex items-center justify-center text-[var(--red)] shrink-0">
                <AlertTriangle className="size-5" />
              </div>
              <div>
                <Dialog.Title className="text-[15px] font-semibold text-[var(--t1)]">
                  {tr("Delete conversation")}
                </Dialog.Title>
                <Dialog.Description className="text-[12px] text-[var(--t2)] mt-0.5">
                  {trf("Are you sure you want to delete the conversation with {name}? This action cannot be undone.", { name: contactName })}
                </Dialog.Description>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="px-3.5 py-2 rounded-[10px] bg-[var(--s2)] hover:bg-[var(--s3)] text-[12.5px] font-medium text-[var(--t2)] hover:text-[var(--t1)] transition-colors cursor-pointer"
                >
                  {tr("Cancel")}
                </button>
              </Dialog.Close>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-[10px] bg-[var(--red)] hover:bg-red-600 text-[12.5px] font-medium text-white transition-colors cursor-pointer"
              >
                {tr("Delete")}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
