"use client"

import React, { useState } from "react"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useTr } from "@/lib/i18n/useTr"

/** Only alerts the server really sends are listed (lib/notifications/handoff.ts). */
export function NotificationsSettingsSection() {
  const { tr } = useTr()
  const { data, isLoading, mutate } = useSWR("/api/notifications/settings", fetcher)
  const [saving, setSaving] = useState(false)
  const settings = data?.settings || {}
  const handoff = settings.email_alerts !== false && settings.handoff_alerts !== false

  const toggle = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: { ...settings, email_alerts: true, handoff_alerts: !handoff } }),
      })
      if (!res.ok) throw new Error()
      await mutate()
      toast.success(tr("Notification preferences saved"))
    } catch {
      toast.error(tr("Failed to save notification preferences"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">{tr("Notifications")}</h1>
        <p className="text-[12.5px] text-[var(--t2)]">{tr("Choose what we email you about.")}</p>
      </div>

      <div className="max-w-xl space-y-3">
        <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-lg border border-[var(--line)] bg-[var(--s1)] p-4">
          <span className="space-y-0.5">
            <span className="block text-[13px] font-medium text-[var(--t1)]">{tr("A customer needs a person")}</span>
            <span className="block text-[12px] text-[var(--t3)]">{tr("We email you when the AI stops and hands the chat to you.")}</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={handoff}
            disabled={saving || isLoading}
            onClick={toggle}
            className={cn("relative flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors disabled:opacity-50", handoff ? "bg-[var(--green)]" : "bg-[var(--s3)]")}
          >
            <span className={cn("size-5 rounded-full bg-black transition-transform", handoff && "translate-x-5 rtl:-translate-x-5")} />
          </button>
        </label>
        <p className="text-[12px] text-[var(--t3)]">{tr("New messages and plan limits show inside the app, in the bell and at the top of the page.")}</p>
      </div>
    </div>
  )
}
