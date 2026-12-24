"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/Pill"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fetcher } from "@/lib/fetcher"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

type Role = "owner" | "admin" | "member" | "client-viewer"

interface TeamMember {
  id: string
  email: string
  name?: string | null
  photo?: string | null
  role: Role
  status: "active" | "invited"
}

const select = "h-[34px] cursor-pointer rounded-[6px] border border-[var(--line2)] bg-[var(--s2)] px-2 text-[12.5px] text-[var(--t1)] outline-none focus:border-[var(--line3)] disabled:opacity-50"

export function TeamSettingsSection() {
  const { tr, trf } = useTr()
  const { data, error, isLoading, mutate } = useSWR<{ members: TeamMember[]; limit: number | null }>("/api/team", fetcher)
  const members = data?.members || []
  const [inviteOpen, setInviteOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<Role>("member")
  const [busy, setBusy] = useState<string | null>(null)
  const [toRemove, setToRemove] = useState<TeamMember | null>(null)

  /** Sends the change, reports a real failure, and reloads the list either way. */
  const send = async (key: string, method: string, body: object | null, query = "") => {
    setBusy(key)
    try {
      const res = await fetch(`/api/team${query}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
      const result = await res.json().catch(() => ({}))
      if (res.ok) return result
      toast.error(res.status === 402 ? tr("Your plan does not cover this. You can upgrade from Billing.") : result.error || tr("Something went wrong. Please try again."))
    } catch {
      toast.error(tr("Network error. Please try again."))
    } finally {
      setBusy(null)
      mutate()
    }
    return null
  }

  const reportInvite = (sent: boolean, to: string) => {
    if (sent) toast.success(fillSlots(tr("Invite sent to {email}"), { email: to }))
    else toast.warning(tr("The invite is saved, but the email did not go out. Ask them to sign in with this email and accept it."))
  }

  const invite = async (event: React.FormEvent) => {
    event.preventDefault()
    const to = email.trim()
    const result = await send("invite", "POST", { email: to, permission_level: role })
    if (!result) return
    reportInvite(result.emailSent, to)
    setInviteOpen(false)
    setEmail("")
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">{tr("Team & roles")}</h1>
          <p className="text-[12.5px] text-[var(--t2)]">
            {data?.limit ? trf("{used} of {limit} seats used.", { used: members.length, limit: data.limit }) : tr("Who can work in this workspace, and what they can do.")}
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setInviteOpen(true)} className="h-[36px] gap-1.5 px-3.5 text-xs font-semibold">
          <Plus className="size-4" />
          {tr("Invite")}
        </Button>
      </div>

      {isLoading ? (
        <div className="h-24 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--s1)]" />
      ) : error ? (
        <p role="alert" className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-5 text-[13px] text-[var(--red)]">{tr("Could not load your team. Refresh the page.")}</p>
      ) : members.length === 0 ? (
        <p className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-6 text-[13px] text-[var(--t2)]">{tr("No team members yet. Invite someone to get started.")}</p>
      ) : (
        <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-[var(--s1)]" aria-label={tr("Agency team members")}>
          {members.map((m) => (
            <li key={m.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--s3)] text-[12px] font-semibold uppercase text-[var(--t1)]" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.photo ? <img src={m.photo} alt="" className="size-full object-cover" /> : (m.name || m.email || "?").slice(0, 2)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-[var(--t1)]"><bdi>{m.name || m.email}</bdi></span>
                  {m.name && <span className="block truncate text-[12px] text-[var(--t3)]"><bdi dir="ltr">{m.email}</bdi></span>}
                </span>
                {m.status === "invited" && <Pill variant="amber" dot={false} className="text-[12px]">{tr("Pending")}</Pill>}
              </div>

              {m.role === "owner" ? (
                <span className="text-[12.5px] font-medium text-[var(--t2)]">{tr("Owner")}</span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={tr("Role")}
                    value={m.role}
                    disabled={busy !== null}
                    onChange={async (e) => {
                      if (await send(m.id, "PATCH", { id: m.id, role: e.target.value })) toast.success(tr("Team member role updated"))
                    }}
                    className={select}
                  >
                    <option value="admin">{tr("Admin")}</option>
                    <option value="member">{tr("Agent")}</option>
                    <option value="client-viewer">{tr("Client-viewer")}</option>
                  </select>
                  {m.status === "invited" && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy !== null}
                      onClick={async () => {
                        const result = await send(m.id, "PATCH", { id: m.id, resend: true })
                        if (result) reportInvite(result.emailSent, m.email)
                      }}
                      className="h-[34px] px-3 text-xs"
                    >
                      {tr("Resend")}
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => setToRemove(m)} className="h-[34px] px-3 text-xs text-[var(--red)]">
                    {tr("Remove")}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="bg-[var(--s1)] border-[var(--line)] text-[var(--t1)] sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-[15px] font-semibold">{tr("Invite team member")}</DialogTitle>
            <DialogDescription className="text-[12px] text-[var(--t3)]">{tr("They sign in with this email and accept the invite.")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={invite} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label htmlFor="invite-email-input" className="text-[12px] font-medium text-[var(--t2)]">{tr("Email address")}</label>
              <input id="invite-email-input" type="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@yourcompany.com" className="h-[36px] w-full rounded-[6px] border border-[var(--line2)] bg-[var(--s2)] px-2.5 text-[13px] text-[var(--t1)] outline-none focus:border-[var(--line3)]" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="invite-role-select" className="text-[12px] font-medium text-[var(--t2)]">{tr("Role")}</label>
              <select id="invite-role-select" value={role} onChange={(e) => setRole(e.target.value as Role)} className={`${select} w-full`}>
                <option value="admin">{tr("Admin: settings, team and everything else")}</option>
                <option value="member">{tr("Agent: inbox, replies and automations")}</option>
                <option value="client-viewer">{tr("Client-viewer: sees numbers, changes nothing")}</option>
              </select>
            </div>
            <DialogFooter className="flex gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setInviteOpen(false)} className="h-[34px] text-xs">{tr("Cancel")}</Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy !== null} className="h-[34px] text-xs">{busy === "invite" ? tr("Sending...") : tr("Send invite")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(toRemove)}
        onOpenChange={(open) => !open && setToRemove(null)}
        title={fillSlots(tr("Remove {name}?"), { name: toRemove?.name || toRemove?.email || "" })}
        description={tr("They lose access to this workspace immediately.")}
        confirmLabel={tr("Remove member")}
        cancelLabel={tr("Keep member")}
        variant="destructive"
        onConfirm={async () => {
          if (!toRemove) return
          const label = toRemove.name || toRemove.email
          if (await send(toRemove.id, "DELETE", null, `?id=${encodeURIComponent(toRemove.id)}`)) {
            toast.success(fillSlots(tr("Removed {name} from the workspace"), { name: label }))
          }
          setToRemove(null)
        }}
      />
    </div>
  )
}
