"use client"

import { useState } from "react"
import useSWR from "swr"
import { UserPlus } from "lucide-react"
import { toast } from "sonner"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"

interface Invite {
  id: string
  workspace_name: string | null
}

/** Invitations sent to the signed-in email. The only place to accept a team seat. */
export function TeamInviteNotice() {
  const { tr, trf } = useTr()
  const { data, mutate } = useSWR<{ invites: Invite[] }>("/api/team/invites", fetcher, { shouldRetryOnError: false })
  const [busy, setBusy] = useState(false)
  const invite = data?.invites?.[0]
  if (!invite) return null

  const accept = async () => {
    setBusy(true)
    try {
      const res = await fetch("/api/team/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: invite.id }) })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        if (body.workspaceId) {
          await fetch("/api/workspaces/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId: body.workspaceId }) })
        }
        window.location.assign("/dashboard")
        return
      }
      toast.error(body.error || tr("Something went wrong. Please try again."))
      mutate()
    } catch {
      toast.error(tr("Network error. Please try again."))
    }
    setBusy(false)
  }

  return (
    <div role="status" data-shell-notice className="relative z-20 flex flex-wrap items-center justify-center gap-3 border-b border-[var(--goldline)] bg-[var(--s2)] px-4 py-2.5 text-[13px] text-[var(--t1)]">
      <UserPlus className="size-4 shrink-0 text-[var(--gold)]" />
      <span>{trf("You are invited to join {name}.", { name: <bdi key="n" className="font-semibold">{invite.workspace_name || tr("a team")}</bdi> })}</span>
      <button type="button" disabled={busy} onClick={accept} className="min-h-9 cursor-pointer rounded-[8px] bg-[var(--gold)] px-4 text-[12.5px] font-semibold text-black disabled:opacity-60">
        {busy ? tr("Saving...") : tr("Accept")}
      </button>
    </div>
  )
}
