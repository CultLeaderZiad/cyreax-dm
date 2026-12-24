"use client"

import { fillSlots, useTr } from "@/lib/i18n/useTr"

// Admin -> Onboarding: every customer who sent their account details (and
// recent signups who have not yet), so the accounts can be connected by hand.
// The admin layout redirects non-admins and every API call re-checks admin.
import { useEffect, useState } from "react"
import useSWR from "swr"
import { Check, Copy, Eye, Loader2, Send } from "lucide-react"
import { toast } from "sonner"
import { fetcher } from "@/lib/fetcher"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

type State = "awaiting_form" | "awaiting_access" | "access_granted" | "submitted" | "approved" | "link_sent" | "connected"
interface Item {
  accountId: string
  email: string | null
  accountCreatedAt: string | null
  state: State
  fullName?: string
  company?: string | null
  instagramUsername?: string | null
  facebookId?: string | null
  telegramToken?: string | null
  note?: string | null
  submittedAt?: string
  seen?: boolean
}

function CopyValue({ label, value }: { label: string; value: string }) {
  const { tr } = useTr()
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--s2)] px-3 py-2">
      <div className="min-w-0">
        <p className="text-[12px] text-[var(--t3)]">{label}</p>
        <p className="truncate tabular-nums text-[13px] text-[var(--t1)]"><bdi dir="ltr">{value}</bdi></p>
      </div>
      <button
        type="button"
        onClick={() => { void navigator.clipboard.writeText(value); toast.success(tr("Copied")) }}
        className="shrink-0 cursor-pointer text-[var(--t2)] transition-colors hover:text-white"
        aria-label={fillSlots(tr("Copy {label}"), { label })}
      >
        <Copy className="size-4" />
      </button>
    </div>
  )
}

function Row({ item, onChanged }: { item: Item; onChanged: () => void }) {
  const { tr, language } = useTr()
  const locale = language === "ar" ? "ar-EG-u-nu-latn" : undefined
  const [note, setNote] = useState(item.note || "")
  const [busy, setBusy] = useState(false)
  const [token, setToken] = useState<string | null>(null)

  // Opening a request marks it as seen, which clears it from the badge.
  useEffect(() => {
    if (item.state !== "awaiting_form" && !item.seen) {
      void fetch(`/api/admin/onboarding/${item.accountId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seen: true }) }).then(onChanged)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function patch(body: Record<string, unknown>, ok: string) {
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/onboarding/${item.accountId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      if (!res.ok) { toast.error((await res.json().catch(() => ({}))).error || tr("Failed")); return }
      toast.success(ok)
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  async function reveal() {
    const res = await fetch(`/api/admin/onboarding/${item.accountId}/reveal`, { method: "POST" })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { toast.error(data.error || tr("Could not show the token")); return }
    setToken(data.token)
  }

  const labels: Record<State, { text: string; cls: string }> = {
    awaiting_form: { text: tr("Signed up, has not paid"), cls: "bg-neutral-500/20 text-[var(--t2)]" },
    awaiting_access: { text: tr("Paid: approve access"), cls: "bg-amber-500/20 text-amber-700 dark:text-amber-300" },
    access_granted: { text: tr("Access approved: waiting for details"), cls: "bg-blue-500/20 text-blue-700 dark:text-blue-300" },
    submitted: { text: tr("Details received: review"), cls: "bg-amber-500/20 text-amber-700 dark:text-amber-300" },
    approved: { text: tr("Approved"), cls: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" },
    link_sent: { text: tr("Invitation sent"), cls: "bg-blue-500/20 text-blue-700 dark:text-blue-300" },
    connected: { text: tr("Connected"), cls: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" },
  }
  const label = labels[item.state]
  return (
    <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--s1)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold text-[var(--t1)]">{item.fullName || item.email || tr("New customer")}{item.company ? <span className="font-normal text-[var(--t2)]"> · {item.company}</span> : null}</p>
          <p className="text-xs text-[var(--t3)]">{item.email}{item.accountCreatedAt ? ` · ${fillSlots(tr("signed up {date}"), { date: new Date(item.accountCreatedAt).toLocaleString(locale) })}` : ""}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-[12px] font-semibold ${label.cls}`}>{label.text}</span>
      </div>

      {item.state === "awaiting_form" ? (
        <p className="text-[13px] text-[var(--t2)]">{tr("This customer created an account but has not paid yet. The details form opens only after they pay and you approve access.")}</p>
      ) : item.state === "awaiting_access" || item.state === "access_granted" ? (
        <div className="space-y-3">
          <p className="text-[13px] text-[var(--t2)]">
            {item.state === "awaiting_access"
              ? tr("This customer paid. Approve access so they can send the details we need to connect their accounts.")
              : tr("Access is approved. The customer has not sent their details yet.")}
          </p>
          {item.state === "awaiting_access" && (
            <Button size="sm" disabled={busy} onClick={() => patch({ status: "access_granted" }, tr("Access approved: the customer can now send their details"))}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="me-1.5 size-3.5" />} {tr("Approve access")}
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {item.instagramUsername && <CopyValue label={tr("Instagram username")} value={item.instagramUsername} />}
            {item.facebookId && <CopyValue label={tr("Facebook Page ID")} value={item.facebookId} />}
            {item.telegramToken && (
              <div className="space-y-2 sm:col-span-2">
                {token ? <CopyValue label={tr("Telegram bot token")} value={token} /> : (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--s2)] px-3 py-2">
                    <div><p className="text-[12px] text-[var(--t3)]">{tr("Telegram bot token")}</p><p className="font-mono text-[13px] text-[var(--t1)]"><bdi dir="ltr">{item.telegramToken}</bdi></p></div>
                    <Button type="button" size="sm" variant="secondary" onClick={reveal}><Eye className="me-1.5 size-3.5" /> {tr("Show")}</Button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-xs text-[var(--t2)]" htmlFor={`note-${item.accountId}`}>{tr("Message shown to the customer (optional)")}</label>
            <Textarea id={`note-${item.accountId}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={tr("For example: open the invitation on Instagram under notifications and tap Accept.")} />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || item.state !== "submitted"} onClick={() => patch({ status: "approved", note }, tr("Details approved: the customer can now use the app"))}>
              <Check className="me-1.5 size-3.5" /> {tr("Approve details")}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy || item.state === "connected"} onClick={() => patch({ status: "link_sent", note }, tr("Customer told to accept the invitation"))}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="me-1.5 size-3.5" />} {tr("I sent the invitation")}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy || item.state === "connected"} onClick={() => patch({ status: "connected", note }, tr("Marked as connected"))}>
              <Check className="me-1.5 size-3.5" /> {tr("Connected")}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => patch({ note }, tr("Message saved"))}>{tr("Save message")}</Button>
          </div>
        </>
      )}
    </div>
  )
}

export default function AdminOnboardingPage() {
  const { tr } = useTr()
  const { data, error, isLoading, mutate } = useSWR<{ items: Item[]; attention: number }>("/api/admin/onboarding", fetcher, { refreshInterval: 60_000 })
  const items = data?.items || []
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em] text-[var(--t1)]">{tr("Onboarding")}</h1>
        <p className="mt-1 text-xs text-[var(--t3)]">{tr("After a customer pays, approve their access. They then send their account details; approve those, connect their accounts, send the invitation, then mark them connected.")}</p>
      </div>
      {isLoading ? (
        <div className="h-32 animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--s1)]" />
      ) : error ? (
        <p className="text-sm text-red-700 dark:text-red-400">{tr("Could not load onboarding requests.")}</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-[var(--line)] bg-[var(--s1)] p-6 text-sm text-[var(--t2)]">{tr("No new signups in the last 14 days and no pending requests.")}</p>
      ) : (
        <div className="space-y-4">{items.map((item) => <Row key={item.accountId} item={item} onChanged={() => void mutate()} />)}</div>
      )}
    </div>
  )
}
