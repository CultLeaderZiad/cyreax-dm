"use client"

import React from "react"
import Link from "next/link"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { CopyButton } from "@/components/ui/CopyButton"
import { BRAND } from "@/lib/brand"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"

export function ClientPortalSettingsSection() {
  const { tr } = useTr()
  const { data, isLoading } = useSWR("/api/agency", fetcher)
  const domain: string | null = data?.agency?.custom_domain || null
  const address = domain ? `https://${domain}/portal` : `${BRAND.appUrl}/portal`

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">{tr("Client portal")}</h1>
        <p className="text-[12.5px] text-[var(--t2)]">{tr("A page where your clients see their numbers and change nothing.")}</p>
      </div>

      <div className="max-w-xl space-y-4">
        <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 space-y-1.5">
          <span className="block text-[12px] text-[var(--t3)]">{tr("Portal address")}</span>
          {isLoading ? (
            <div className="h-8 animate-pulse rounded bg-[var(--s2)]" />
          ) : (
            <div className="flex items-center justify-between gap-3">
              <bdi dir="ltr" className="min-w-0 break-all text-[13px] font-medium text-[var(--t1)]">{address}</bdi>
              <CopyButton value={address} label={tr("Portal address")} className="shrink-0" />
            </div>
          )}
        </div>
        <ol className="list-decimal space-y-2 ps-5 text-[13px] leading-relaxed text-[var(--t2)]">
          <li>{tr("Invite your client from Team and pick the Client-viewer role.")}</li>
          <li>{tr("They accept the invite, then open the portal address.")}</li>
          <li>{tr("To show your own name, logo and domain, fill in White-label.")}</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="primary" size="sm" className="h-[34px] px-3.5 text-xs"><Link href="/dashboard/settings/team">{tr("Invite a client")}</Link></Button>
          <Button asChild variant="secondary" size="sm" className="h-[34px] px-3.5 text-xs"><Link href="/dashboard/settings/white-label">{tr("Open White-label")}</Link></Button>
        </div>
      </div>
    </div>
  )
}
