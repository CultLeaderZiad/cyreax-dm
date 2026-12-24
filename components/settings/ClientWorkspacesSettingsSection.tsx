"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Pill } from "@/components/ui/Pill"
import { Button } from "@/components/ui/button"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"

interface WorkspaceItem {
  id: string
  name: string
  role: string
}

export function ClientWorkspacesSettingsSection() {
  const { tr, trf } = useTr()
  const { data, error, isLoading } = useSWR<{ workspaces: WorkspaceItem[] }>("/api/workspaces", fetcher)
  const { data: me } = useSWR("/api/auth/me", fetcher)
  const workspaces = data?.workspaces || []
  const [name, setName] = useState("")
  const [busy, setBusy] = useState<string | null>(null)
  const roles: Record<string, string> = { owner: tr("Owner"), admin: tr("Admin"), member: tr("Agent"), "client-viewer": tr("Client-viewer") }

  // The whole app reads the active workspace, so a full load follows a change.
  const send = async (key: string, path: string, body: object) => {
    setBusy(key)
    try {
      const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      if (res.ok) {
        window.location.assign("/dashboard")
        return
      }
      const result = await res.json().catch(() => ({}))
      toast.error(res.status === 402 ? tr("Your plan does not cover this. You can upgrade from Billing.") : result.error || tr("Something went wrong. Please try again."))
    } catch {
      toast.error(tr("Network error. Please try again."))
    }
    setBusy(null)
  }

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">{tr("Client workspaces")}</h1>
        <p className="text-[12.5px] text-[var(--t2)]">{tr("Each client gets a separate place for channels, chats and automations.")}</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) send("new", "/api/workspaces", { name: name.trim() })
        }}
        className="flex max-w-xl flex-col gap-2 sm:flex-row sm:items-end"
      >
        <div className="flex-1 space-y-1.5">
          <label htmlFor="new-workspace" className="block text-[12px] font-medium text-[var(--t2)]">{tr("New workspace name")}</label>
          <input id="new-workspace" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} className="h-[36px] w-full rounded-[6px] border border-[var(--line2)] bg-[var(--s2)] px-3 text-[13px] text-[var(--t1)] outline-none focus:border-[var(--line3)]" />
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={busy !== null} className="h-[36px] px-4 text-xs">{busy === "new" ? tr("Saving...") : tr("Add workspace")}</Button>
      </form>

      <div className="max-w-3xl space-y-2">
        <p className="text-[12px] text-[var(--t3)]">{trf("Your workspaces: {n}", { n: workspaces.length })}</p>
        {isLoading ? (
          <div className="h-20 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--s1)]" />
        ) : error ? (
          <p role="alert" className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-5 text-[13px] text-[var(--red)]">{tr("Could not load your workspaces. Refresh the page.")}</p>
        ) : (
          <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-[var(--s1)]">
            {workspaces.map((ws) => (
              <li key={ws.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-[var(--t1)]"><bdi>{ws.name}</bdi></span>
                  <span className="block text-[12px] text-[var(--t3)]">{roles[ws.role] || ws.role}</span>
                </div>
                {ws.id === me?.workspace_id ? (
                  <Pill variant="green" dot className="text-[12px]">{tr("Open now")}</Pill>
                ) : (
                  <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => send(ws.id, "/api/workspaces/switch", { workspaceId: ws.id })} className="h-[34px] px-3 text-xs">{tr("Switch")}</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
