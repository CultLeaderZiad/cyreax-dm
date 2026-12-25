"use client"

import { fillSlots, useTr } from "@/lib/i18n/useTr"

// Admin review of wallet / InstaPay payments. The parent layout
// (app/dashboard/admin/layout.tsx) redirects non-admins on the server, and
// every API call here is checked again with requireAdmin.
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { AlertTriangle, CheckCircle, ExternalLink, Loader2, RefreshCw, XCircle } from "lucide-react"
import { toast } from "sonner"

type Status = "pending" | "approved" | "rejected"

interface AdminPayment {
  id: string
  created_at: string
  status: Status
  plan_name: string | null
  plan_slug: string | null
  interval: string | null
  amount: number | null
  amount_egp: number | null
  amount_paid_egp: number | null
  payment_method: string | null
  sender_ref: string | null
  transaction_reference: string
  reference_code: string | null
  transferred_at: string | null
  proof_url: string | null
  admin_note: string | null
  rejection_reason: string | null
  note: string | null
  period_end: string | null
  accounts: { email: string | null; plan: string | null } | null
}

function formatWhen(iso: string | null, locale: string) {
  return iso ? new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—"
}

export default function AdminPaymentsPage() {
  const { tr, trf, language } = useTr()
  const when = (iso: string | null) => formatWhen(iso, language === "ar" ? "ar-EG-u-nu-latn" : "en-GB")
  const methodLabels: Record<string, string> = {
    wallet: tr("E-wallet"),
    instapay: "InstaPay",
    vodafone_cash: tr("Vodafone Cash (old form)"),
    email: tr("Email request (old form)"),
  }
  const statusLabels: Record<Status, string> = { pending: tr("Waiting"), approved: tr("Approved"), rejected: tr("Rejected") }
  const intervalLabels: Record<string, string> = { month: tr("Monthly"), monthly: tr("Monthly"), year: tr("Yearly"), yearly: tr("Yearly"), lifetime: tr("Lifetime") }
  const [status, setStatus] = useState<Status>("pending")
  const [payments, setPayments] = useState<AdminPayment[] | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setPayments(null)
    const res = await fetch(`/api/admin/payments?status=${status}`, { cache: "no-store" })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error || tr("Could not load payments"))
      setPayments([])
      return
    }
    setPayments(json.payments || [])
  }, [status, tr])

  useEffect(() => {
    load()
  }, [load])

  async function review(payment: AdminPayment, action: "approve" | "reject", override = false) {
    const note = (notes[payment.id] || "").trim()
    if (action === "reject" && !note) {
      toast.error(tr("Add a reason before rejecting. The customer sees it."))
      return
    }
    if (override && !note) {
      toast.error(tr("Write why you are approving less than the quote in the note first."))
      return
    }
    const label = payment.reference_code || payment.transaction_reference
    const question = override
      ? fillSlots(tr("Approve {ref}? The customer reports paying {paid}, and the price is {price} EGP. This is recorded with your note."), { ref: label, paid: payment.amount_paid_egp ?? tr("an unknown amount"), price: payment.amount_egp ?? payment.amount ?? "—" })
      : fillSlots(tr("Approve {ref} and activate the plan?"), { ref: label })
    if (action === "approve" && !window.confirm(question)) return
    setBusy(payment.id)
    try {
      const res = await fetch(`/api/admin/payments/${payment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note || undefined, override: override || undefined }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || tr("Review failed"))
        return
      }
      toast.success(json.alreadyReviewed ? fillSlots(tr("Already reviewed: {status}"), { status: statusLabels[json.status as Status] || json.status }) : action === "approve" ? tr("Approved and activated") : tr("Rejected"))
      setPayments((rows) => (rows || []).filter((row) => row.id !== payment.id))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="text-[var(--t1)]">
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/dashboard/admin" className="font-mono text-xs text-[var(--t3)] hover:text-white">{language === "ar" ? "→" : "←"} {tr("Admin")}</Link>
            <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em] mt-2">{tr("Payments")}</h1>
            <p className="text-sm text-[var(--t3)] mt-1">{tr("E-wallet and InstaPay transfers waiting for review. A plan activates only when you approve.")}</p>
          </div>
          <button onClick={load} className="inline-flex items-center gap-2 text-sm border border-[var(--line)] rounded-lg px-3 py-2 hover:bg-white/5">
            <RefreshCw className="w-4 h-4" /> {tr("Refresh")}
          </button>
        </div>

        <div className="flex gap-2" role="tablist">
          {(["pending", "approved", "rejected"] as const).map((s) => (
            <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
              className={`px-4 py-2 rounded-lg text-sm capitalize border ${status === s ? "border-[#e5a93c] bg-[#e5a93c]/10 font-semibold text-[var(--gold)]" : "border-[var(--line)] text-[var(--t2)] hover:text-white"}`}>
              {statusLabels[s]}
            </button>
          ))}
        </div>

        {payments === null ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[var(--t3)]" /></div>
        ) : payments.length === 0 ? (
          <p className="text-[var(--t3)] text-sm py-12 text-center">{status === "pending" ? tr("No payments waiting for review.") : status === "approved" ? tr("No approved payments.") : tr("No rejected payments.")}</p>
        ) : (
          <ul className="space-y-4">
            {payments.map((p) => {
              const expected = p.amount_egp ?? p.amount
              const paid = p.amount_paid_egp
              const mismatch = expected != null && paid != null && Number(paid) !== Number(expected)
              // Mirrors cyreax_review_payment: less than the quote (or unknown) needs an override.
              const underpaid = p.amount_egp != null && (paid == null || Number(paid) < Number(p.amount_egp))
              return (
                <li key={p.id} className="border border-[var(--line)] rounded-2xl bg-[var(--s2)] overflow-hidden">
                  <div className="grid md:grid-cols-[260px_1fr]">
                    <div className="bg-black/40 border-b md:border-b-0 md:border-e border-[var(--line)] flex items-center justify-center min-h-48">
                      {p.proof_url ? (
                        <a href={p.proof_url} target="_blank" rel="noopener noreferrer" className="block w-full h-full relative group">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.proof_url} alt={fillSlots(tr("Transfer proof {ref}"), { ref: p.reference_code || "" })} className="w-full h-full max-h-96 object-contain" />
                          <span data-keep-dark className="absolute bottom-2 end-2 inline-flex items-center gap-1 text-[12px] text-white bg-black/70 rounded px-2 py-1 opacity-0 group-hover:opacity-100">
                            {tr("Open")} <ExternalLink className="w-3 h-3" />
                          </span>
                        </a>
                      ) : (
                        <span className="text-xs text-[var(--t3)] p-6 text-center">{tr("No screenshot (older form)")}</span>
                      )}
                    </div>
                    <div className="p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{p.accounts?.email || tr("Unknown account")}</p>
                          <p className="text-xs text-[var(--t3)]">{trf("Submitted {date}", { date: when(p.created_at) })}</p>
                        </div>
                        {p.reference_code && <code className="font-mono text-[var(--gold)] text-sm border border-[#e5a93c]/30 rounded px-2 py-1">{p.reference_code}</code>}
                      </div>

                      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                        <div><dt className="text-[var(--t3)] text-xs">{tr("Plan")}</dt><dd>{p.plan_name || p.plan_slug || "—"} {p.interval ? <span className="text-[var(--t3)]">· {intervalLabels[p.interval] || p.interval}</span> : null}</dd></div>
                        <div><dt className="text-[var(--t3)] text-xs">{tr("Method")}</dt><dd>{methodLabels[p.payment_method || ""] || p.payment_method || "—"}</dd></div>
                        <div><dt className="text-[var(--t3)] text-xs">{tr("Expected")}</dt><dd className="tabular-nums">{trf("EGP {amount}", { amount: expected ?? "—" })}</dd></div>
                        <div>
                          <dt className="text-[var(--t3)] text-xs">{tr("Customer says they sent")}</dt>
                          <dd className={`tabular-nums ${mismatch ? "text-red-700 dark:text-red-400" : ""}`}>
                            {paid != null ? trf("EGP {amount}", { amount: paid }) : "—"}
                            {mismatch && <span className="inline-flex items-center gap-1 ms-2 text-xs"><AlertTriangle className="w-3 h-3" />{tr("differs")}</span>}
                          </dd>
                        </div>
                        <div><dt className="text-[var(--t3)] text-xs">{tr("Sent from")}</dt><dd className="font-mono"><bdi dir="ltr">{p.sender_ref || "—"}</bdi></dd></div>
                        <div><dt className="text-[var(--t3)] text-xs">{tr("Transaction number")}</dt><dd className="font-mono"><bdi dir="ltr">{p.transaction_reference}</bdi></dd></div>
                        <div><dt className="text-[var(--t3)] text-xs">{tr("Transferred at")}</dt><dd>{when(p.transferred_at)}</dd></div>
                        {p.note && <div className="sm:col-span-2"><dt className="text-[var(--t3)] text-xs">{tr("Note (older form)")}</dt><dd className="break-words">{p.note}</dd></div>}
                        {status !== "pending" && (
                          <div className="sm:col-span-2">
                            <dt className="text-[var(--t3)] text-xs">{status === "approved" ? tr("Active until") : tr("Reason")}</dt>
                            <dd>{status === "approved" ? when(p.period_end) : p.admin_note || p.rejection_reason || "—"}</dd>
                          </div>
                        )}
                      </dl>

                      {status === "pending" && (
                        <div className="space-y-3 border-t border-[var(--line)] pt-4">
                          {underpaid && (
                            <p role="alert" className="flex items-start gap-2 text-sm rounded-lg border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 p-3">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>
                                {trf("Underpaid: the customer reports {paid}, and the price is {price} EGP.", { paid: paid != null ? trf("EGP {amount}", { amount: paid }) : tr("no amount"), price: p.amount_egp })}{" "}
                        {tr("Normal approval is blocked. Reject it, or write the reason in the note and use “Approve anyway”.")}
                              </span>
                            </p>
                          )}
                          <label className="block">
                            <span className="text-xs text-[var(--t3)]">{tr("Note (required to reject, shown to the customer)")}</span>
                            <textarea rows={2} maxLength={500} value={notes[p.id] || ""}
                              onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))}
                              className="mt-1 w-full rounded-lg bg-[var(--s2)] border border-[var(--line)] p-2.5 text-sm outline-none focus:border-[#e5a93c]/50" />
                          </label>
                          <div className="flex flex-wrap gap-3">
                            {underpaid ? (
                              <button disabled={busy === p.id} onClick={() => review(p, "approve", true)}
                                className="inline-flex items-center gap-2 border border-amber-400/50 text-amber-700 dark:text-amber-300 hover:bg-amber-400/10 font-semibold text-sm px-4 py-2 rounded-lg disabled:opacity-50">
                                {busy === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />} {tr("Approve anyway (override)")}
                              </button>
                            ) : (
                              <button disabled={busy === p.id} onClick={() => review(p, "approve")}
                                className="inline-flex items-center gap-2 bg-green-500/90 hover:bg-green-500 text-black font-semibold text-sm px-4 py-2 rounded-lg disabled:opacity-50">
                                {busy === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} {tr("Approve")}
                              </button>
                            )}
                            <button disabled={busy === p.id} onClick={() => review(p, "reject")}
                              className="inline-flex items-center gap-2 border border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-500/10 text-sm px-4 py-2 rounded-lg disabled:opacity-50">
                              <XCircle className="w-4 h-4" /> {tr("Reject")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <p className="text-xs text-[var(--t3)]">{tr("Screenshot links expire after 2 minutes. Refresh to get new ones.")}</p>
      </div>
    </div>
  )
}
