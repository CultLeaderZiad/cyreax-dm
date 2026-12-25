"use client"

import { use } from "react"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { BRAND } from "@/lib/brand"
import { useTr } from "@/lib/i18n/useTr"

export default function ShareReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { tr } = useTr()
  const { token } = use(params)
  const report = useSWR(`/api/share/report/${token}`, fetcher)
  const kpis = report.data?.kpis
  if (report.isLoading) return <main className="min-h-screen bg-white text-[#0f172a] p-10">{tr("Loading report…")}</main>
  if (!kpis) return <main className="min-h-screen bg-white text-[#0f172a] p-10">{tr("This report is not available.")}</main>
  return (
    <main className="min-h-screen bg-white text-[#0f172a] p-8 md:p-12" dir="auto">
      <p className="text-xs uppercase tracking-widest text-[#475569]">{BRAND.name}</p>
      <h1 className="text-3xl font-semibold mt-2">{tr("Client report")}</h1>
      <p className="text-[#475569] mt-1">{report.data.period}</p>
      <dl className="mt-8 grid sm:grid-cols-2 gap-4 max-w-2xl">
        <Row label={tr("Conversations")} value={kpis.conversations} />
        <Row label={tr("New contacts")} value={kpis.newContacts} />
        <Row label={tr("Orders")} value={kpis.orders} />
        <Row label={tr("Revenue (cents)")} value={kpis.revenueCents} />
        <Row label={tr("AI replies")} value={kpis.aiReplies} />
        <Row label={tr("Handoffs")} value={kpis.handoffs} />
      </dl>
      <a className="inline-block mt-8 text-sm underline" href={`/api/share/report/${token}?format=pdf`}>{tr("Download PDF")}</a>
    </main>
  )
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <dt className="text-xs uppercase tracking-wide text-[#475569]">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
