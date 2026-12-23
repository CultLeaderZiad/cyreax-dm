"use client"

import Link from "next/link"
import { Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTr } from "@/lib/i18n/useTr"

export function WebhooksSettingsSection() {
  const { tr } = useTr()
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">{tr("Webhooks")}</h1>
        <p className="text-[12.5px] text-[var(--t2)]">
          {tr("Real-time event subscriptions dispatched directly to your HTTP server or automation runner.")}
        </p>
      </div>
      <div className="rounded-[10px] border border-[var(--line)] bg-[var(--s1)] p-5 flex items-start gap-4">
        <Share2 className="size-5 text-[var(--gold)] shrink-0 mt-0.5" />
        <div className="space-y-3">
          <p className="text-[12.5px] text-[var(--t2)] leading-relaxed">
            {tr("Outgoing webhooks are created and managed under Integrations. Each one is signed with its own secret and retried when your server is down.")}
          </p>
          <Button asChild size="sm" variant="primary" className="h-[30px] text-xs">
            <Link href="/dashboard/integrations">{tr("Open Integrations")}</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
