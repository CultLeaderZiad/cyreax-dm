"use client"

import { useState } from "react"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { Layers, Send, Plus, Clock, Loader2, ShieldCheck, AlertCircle, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Pill, type PillVariant } from "@/components/ui/Pill"
import { ChannelBadge, type ChannelType } from "@/components/ui/ChannelBadge"
import { BRAND } from "@/lib/brand"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

interface BroadcastStats {
  queued?: number
  sent?: number
  failed?: number
  skipped?: number
  optedOut?: number
}

interface BroadcastRow {
  id: string
  name: string
  channel: string
  status?: string
  created_at?: string
  scheduled_at?: string | null
  content?: { message?: string } | null
  stats?: BroadcastStats | null
}

interface SequenceRow {
  id: string
  name: string
  channel: string
  status?: string
  steps?: Array<{ id?: string; delayMs?: number; text?: string }>
}

const STATUS_PILL: Record<string, { label: string; variant: PillVariant }> = {
  draft: { label: "Draft", variant: "neutral" },
  scheduled: { label: "Scheduled", variant: "gold" },
  sending: { label: "Sending", variant: "blue" },
  sent: { label: "Sent", variant: "green" },
  cancelled: { label: "Cancelled", variant: "red" },
  live: { label: "Live", variant: "green" },
  paused: { label: "Paused", variant: "amber" },
}

const DAY_MS = 24 * 60 * 60 * 1000

function formatNumber(value: number) {
  return value.toLocaleString("en-US")
}

export default function BroadcastsPage() {
  const { tr, trf } = useTr()
  const { data, mutate, isLoading, error } = useSWR("/api/broadcasts", fetcher)
  const sequences = useSWR("/api/sequences", fetcher)
  const [seqForm, setSeqForm] = useState({
    name: "",
    channel: "instagram",
    enroll: false,
    steps: [{ days: "1", text: "" }],
  })
  const [seqOpen, setSeqOpen] = useState(false)
  const [seqSubmitting, setSeqSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState<"campaigns" | "new" | "sequences">("campaigns")

  const [form, setForm] = useState({
    name: "",
    channel: "instagram",
    tag: "",
    text: "",
    templateName: "",
    messageTag: "HUMAN_AGENT",
    perMinute: "30",
    scheduledAt: "",
  })
  const [isSubmitting, setIsSubmitting] = useState(false)

  const broadcasts: BroadcastRow[] = Array.isArray(data?.broadcasts) ? data.broadcasts : []
  const sequenceRows: SequenceRow[] = Array.isArray(sequences.data?.sequences) ? sequences.data.sequences : []
  const migrationRequired = Boolean(data?.migration_required || sequences.data?.migration_required)

  const totals = broadcasts.reduce(
    (acc, b) => {
      acc.sent += b.stats?.sent || 0
      acc.failed += b.stats?.failed || 0
      acc.optedOut += b.stats?.optedOut || 0
      acc.queued += b.stats?.queued || 0
      return acc
    },
    { sent: 0, failed: 0, optedOut: 0, queued: 0 },
  )
  const attempted = totals.sent + totals.failed

  async function handleCreateSequence() {
    const steps = seqForm.steps
      .map((step, index) => ({
        id: `step_${index + 1}`,
        delayMs: Math.max(0, Math.round((Number(step.days) || 0) * DAY_MS)),
        text: step.text.trim(),
      }))
      .filter((step) => step.text)
    if (!seqForm.name.trim() || steps.length === 0) {
      toast.error(tr("Add a name and at least one step with a message"))
      return
    }
    setSeqSubmitting(true)
    try {
      const res = await fetch("/api/sequences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: seqForm.name.trim(), channel: seqForm.channel, steps, enroll: seqForm.enroll }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body.error || tr("Failed to create the sequence"))
        return
      }
      toast.success(seqForm.enroll ? fillSlots(tr("Sequence is live. Contacts enrolled: {count}"), { count: body.enrolled || 0 }) : tr("Sequence saved as a draft"))
      setSeqForm({ name: "", channel: "instagram", enroll: false, steps: [{ days: "1", text: "" }] })
      setSeqOpen(false)
      sequences.mutate()
    } catch {
      toast.error(tr("Network error creating the sequence"))
    } finally {
      setSeqSubmitting(false)
    }
  }

  async function handleSendBroadcast(e?: React.FormEvent) {
    if (e) e.preventDefault()
    if (!form.name.trim() || !form.text.trim()) {
      toast.error(tr("Please fill in the campaign name and message"))
      return
    }

    setIsSubmitting(true)
    const segment = form.tag
      ? { tags: [form.tag], tagMode: "any", channels: [form.channel] }
      : { all: true, channels: [form.channel] }

    try {
      const res = await fetch("/api/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          channel: form.channel,
          text: form.text.trim(),
          content: { message: form.text.trim() },
          templateName: form.templateName || null,
          messageTag: form.channel === "messenger" ? form.messageTag : null,
          perMinute: Number(form.perMinute) || 30,
          scheduledAt: form.scheduledAt || null,
          segment,
          send: true,
        }),
      })

      const body = await res.json()
      setIsSubmitting(false)

      if (res.ok) {
        toast.success(fillSlots(tr("Broadcast queued. Contacts: {count}"), { count: body.queued || 0 }))
        setForm({
          name: "",
          channel: "instagram",
          tag: "",
          text: "",
          templateName: "",
          messageTag: "HUMAN_AGENT",
          perMinute: "30",
          scheduledAt: "",
        })
        setActiveTab("campaigns")
        mutate()
      } else {
        toast.error(body.error || tr("Failed to queue broadcast"))
      }
    } catch {
      setIsSubmitting(false)
      toast.error(tr("Network error queuing broadcast"))
    }
  }

  return (
    <div className="min-h-[calc(100vh-var(--shell-top,52px))] bg-[var(--bg)] text-[var(--t1)] flex flex-col select-none">
      <div className="flex-1 p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 overflow-y-auto scrollbar-thin scrollbar-thumb-[var(--line2)]">
        {/* Top Header */}
        <div className="flex items-center justify-between flex-wrap gap-4 pt-1">
          <div className="space-y-1">
            <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-[-0.02em]">
              {tr("Broadcasts & Drip Campaigns")}
            </h1>
            <p className="text-[12.5px] text-[var(--t3)]">
              {tr("Send compliant mass messages across Instagram, Messenger, and Telegram.")}
            </p>
          </div>

        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 border-b border-[var(--line)] pb-px">
          {[
            { id: "campaigns" as const, label: tr("Campaigns"), count: broadcasts.length },
            { id: "new" as const, label: tr("New broadcast"), count: null },
            { id: "sequences" as const, label: tr("Drip Sequences"), count: sequenceRows.length },
          ].map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "h-[34px] px-3.5 text-[12.5px] font-medium transition-colors cursor-pointer border-b-2 -mb-px flex items-center gap-1.5",
                  isActive
                    ? "border-[var(--gold)] text-[var(--t1)] font-semibold"
                    : "border-transparent text-[var(--t3)] hover:text-[var(--t2)]"
                )}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <bdi className="text-[12px] opacity-75 tabular-nums">
                    {tab.count}
                  </bdi>
                )}
              </button>
            )
          })}
        </div>

        {/* Tab 1: Campaigns List */}
        {activeTab === "campaigns" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Meta Compliance Banner */}
            <div className="p-3.5 rounded-[16px] border border-[var(--goldline)] bg-[var(--goldbg)] flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[var(--gold)] shrink-0 mt-0.5" />
              <div className="text-[12px] text-[var(--t2)] leading-relaxed space-y-1">
                <span className="font-semibold text-[var(--t1)] block">{tr("Compliance & Policy Rules")}</span>
                <p>
                  {tr("Instagram & Messenger allow messaging contacts within the active 24-hour window, or up to 7 days when a person replies.")}
                </p>
              </div>
            </div>

            {/* Campaign Summary Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: tr("Broadcasts"), value: formatNumber(broadcasts.length) },
                { label: tr("Messages sent"), value: formatNumber(totals.sent) },
                { label: tr("Delivery rate"), value: attempted > 0 ? `${Math.round((totals.sent / attempted) * 100)}%` : "—" },
                { label: tr("Opted out"), value: formatNumber(totals.optedOut) },
              ].map((s, idx) => (
                <div key={idx} className="p-3.5 rounded-[16px] border border-[var(--line)] bg-[var(--s1)] space-y-1 surface">
                  <span className="text-[12px] text-[var(--t3)] font-medium">{s.label}</span>
                  <div className="font-display text-[28px] font-medium leading-tight text-[var(--t1)] tabular-nums">{s.value}</div>
                </div>
              ))}
            </div>

            {/* Campaigns Table / Cards */}
            {migrationRequired && (
              <div className="p-3.5 rounded-[16px] border border-[var(--line)] bg-[var(--s1)] text-xs text-[var(--t2)] flex items-start gap-2.5 surface">
                <AlertCircle className="w-4 h-4 text-[var(--amber)] shrink-0 mt-0.5" />
                <span>{tr("Broadcasts are not enabled on this database yet. Apply the broadcasts migration, then reload.")}</span>
              </div>
            )}
            {isLoading ? (
              <div className="h-40 flex items-center justify-center bg-[var(--s1)] border border-[var(--line)] rounded-[16px] surface">
                <Loader2 className="w-6 h-6 text-[var(--t3)] animate-spin" />
              </div>
            ) : error ? (
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-8 text-center space-y-3 surface">
                <AlertCircle className="w-5 h-5 text-[var(--red)] mx-auto" />
                <p className="text-xs text-[var(--t3)]">{tr("Could not load your broadcasts.")}</p>
                <Button variant="secondary" size="sm" onClick={() => mutate()} className="h-8 text-xs">
                  {tr("Try again")}
                </Button>
              </div>
            ) : broadcasts.length === 0 ? (
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-8 text-center space-y-3 surface">
                <div className="w-10 h-10 rounded-full bg-[var(--s2)] border border-[var(--line)] flex items-center justify-center mx-auto text-[var(--gold)]">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[var(--t1)]">{tr("No broadcasts yet")}</h3>
                  <p className="text-xs text-[var(--t3)] max-w-sm mx-auto">
                    {tr("Compose a broadcast campaign to reach all segmented contacts across your connected channels.")}
                  </p>
                </div>
                <Button variant="default" size="sm" onClick={() => setActiveTab("new")} className="h-8 text-xs font-medium">
                  {tr("Create first broadcast")}
                </Button>
              </div>
            ) : (
              <div className="grid gap-2.5">
                {broadcasts.map((b) => {
                  const pill = STATUS_PILL[b.status || ""] || { label: b.status || "Draft", variant: "neutral" as PillVariant }
                  const st = b.stats || {}
                  const parts = [
                    st.sent ? `${formatNumber(st.sent)} sent` : null,
                    st.queued ? `${formatNumber(st.queued)} queued` : null,
                    st.failed ? `${formatNumber(st.failed)} failed` : null,
                    st.skipped ? `${formatNumber(st.skipped)} skipped` : null,
                    st.optedOut ? `${formatNumber(st.optedOut)} opted out` : null,
                  ].filter(Boolean)
                  const when = b.status === "scheduled" && b.scheduled_at ? `Scheduled for ${new Date(b.scheduled_at).toLocaleString()}` : b.created_at ? new Date(b.created_at).toLocaleString() : ""
                  return (
                    <div key={b.id} className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-4 flex items-center justify-between gap-4 surface">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--t1)] truncate">{b.name}</span>
                          <ChannelBadge channel={(b.channel as ChannelType) || "instagram"} size="sm" />
                        </div>
                        <p className="text-xs text-[var(--t3)] line-clamp-1">{b.content?.message}</p>
                        <span className="text-[12px] text-[var(--t4)] tabular-nums block">
                          {[when, parts.join(" · ")].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      <Pill variant={pill.variant} dot={b.status === "sent"}>
                        {pill.label}
                      </Pill>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Compose New Broadcast */}
        {activeTab === "new" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-6">
              {/* Left Column: Form */}
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-5 space-y-4 surface">
                <h3 className="text-sm font-semibold text-[var(--t1)]">{tr("Campaign Details")}</h3>

                <div className="space-y-3.5">
                  <div>
                    <label className="text-xs text-[var(--t3)] block mb-1">{tr("Campaign Name")}</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder={tr("e.g. Ramadan Special Announcement")}
                      className="w-full h-9 px-3.5 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-[var(--t3)] block mb-1">{tr("Target Channel")}</label>
                      <select
                        value={form.channel}
                        onChange={(e) => setForm({ ...form, channel: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                      >
                        <option value="instagram">{tr("Instagram Direct")}</option>
                        <option value="messenger">{tr("Facebook Messenger")}</option>
                        <option value="telegram">{tr("Telegram Channel/Bot")}</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs text-[var(--t3)] block mb-1">{tr("Contact Tag Filter")}</label>
                      <input
                        type="text"
                        value={form.tag}
                        onChange={(e) => setForm({ ...form, tag: e.target.value })}
                        placeholder={tr("Leave empty for all contacts")}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-[var(--t3)] block mb-1">{tr("Broadcast Message")}</label>
                    <textarea
                      rows={4}
                      value={form.text}
                      onChange={(e) => setForm({ ...form, text: e.target.value })}
                      placeholder={tr("Write the message that will be broadcasted to your customers...")}
                      className="w-full p-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)] resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-[var(--t3)] block mb-1">{tr("Sending Speed")}</label>
                      <select
                        value={form.perMinute}
                        onChange={(e) => setForm({ ...form, perMinute: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                      >
                        <option value="15">{tr("15 messages / min (Safe)")}</option>
                        <option value="30">{tr("30 messages / min (Recommended)")}</option>
                        <option value="60">{tr("60 messages / min (Fast)")}</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs text-[var(--t3)] block mb-1">{tr("Schedule Dispatch")}</label>
                      <input
                        type="datetime-local"
                        value={form.scheduledAt}
                        onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveTab("campaigns")}
                      className="h-8 text-xs cursor-pointer"
                    >
                      {tr("Cancel")}
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      disabled={isSubmitting || !form.name.trim() || !form.text.trim()}
                      onClick={() => handleSendBroadcast()}
                      className="h-8 text-xs font-medium gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isSubmitting ? tr("Queueing...") : tr("Launch Broadcast")}</span>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Right Column: Live Message Preview */}
              <div className="space-y-4">
                <div className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-5 space-y-3.5 surface">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[var(--t1)]">{tr("Direct Message Preview")}</h4>
                    <ChannelBadge channel={(form.channel as ChannelType) || "instagram"} size="sm" />
                  </div>

                  {/* Phone preview card */}
                  <div className="rounded-[16px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-3 min-h-[200px] flex flex-col justify-end">
                    <div className="flex items-end gap-2">
                      <div className="w-6 h-6 rounded-full bg-[var(--gold)] text-black flex items-center justify-center text-[12px] font-bold shrink-0">
                        {BRAND.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="max-w-[85%] rounded-[16px] rounded-bl-none p-3 bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] leading-relaxed">
                        {form.text ? (
                          <p className="whitespace-pre-wrap">{form.text}</p>
                        ) : (
                          <p className="text-[var(--t4)] italic">{tr("Your message text will appear here...")}</p>
                        )}
                        <span className="text-[12px] text-[var(--t4)] block text-end mt-1">{tr("Just now")}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)]/40 p-3 text-[12px] text-[var(--t3)] space-y-1">
                    <div>{tr("✓ Unsubscribe opt-out supported (reply STOP)")}</div>
                    <div>{tr("✓ Batched queuing to protect account health")}</div>
                    <div>{tr("✓ Delivery tracked per recipient contact")}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Drip Sequences */}
        {activeTab === "sequences" && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-[var(--t3)] max-w-xl">
                {tr("Timed follow-ups (for example day 1, day 3, day 7). Contacts who opt out stop receiving them.")}
              </p>
              <Button variant="secondary" size="sm" onClick={() => setSeqOpen((open) => !open)} className="h-8 text-xs font-medium gap-1 shrink-0">
                <Plus className="w-3.5 h-3.5" />
                <span>{tr("New drip sequence")}</span>
              </Button>
            </div>

            {seqOpen && (
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-5 space-y-3.5 surface">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-[var(--t3)] block mb-1">{tr("Sequence name")}</label>
                    <input
                      type="text"
                      value={seqForm.name}
                      onChange={(e) => setSeqForm({ ...seqForm, name: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[var(--t3)] block mb-1">{tr("Channel")}</label>
                    <select
                      value={seqForm.channel}
                      onChange={(e) => setSeqForm({ ...seqForm, channel: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                    >
                      <option value="instagram">{tr("Instagram Direct")}</option>
                      <option value="messenger">{tr("Facebook Messenger")}</option>
                      <option value="telegram">{tr("Telegram")}</option>
                    </select>
                  </div>
                </div>
                {seqForm.steps.map((step, index) => (
                  <div key={index} className="grid grid-cols-[110px_1fr_auto] gap-2 items-start">
                    <div>
                      <label className="text-xs text-[var(--t3)] block mb-1">{tr("Wait (days)")}</label>
                      <input
                        type="number"
                        min={0}
                        value={step.days}
                        onChange={(e) => setSeqForm({ ...seqForm, steps: seqForm.steps.map((x, i) => (i === index ? { ...x, days: e.target.value } : x)) })}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)]"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[var(--t3)] block mb-1">{trf("Message {n}", { n: index + 1 })}</label>
                      <textarea
                        rows={2}
                        value={step.text}
                        onChange={(e) => setSeqForm({ ...seqForm, steps: seqForm.steps.map((x, i) => (i === index ? { ...x, text: e.target.value } : x)) })}
                        className="w-full p-3 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs text-[var(--t1)] focus:outline-none focus:border-[var(--gold)] resize-none"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={fillSlots(tr("Remove step {n}"), { n: index + 1 })}
                      disabled={seqForm.steps.length === 1}
                      onClick={() => setSeqForm({ ...seqForm, steps: seqForm.steps.filter((_, i) => i !== index) })}
                      className="mt-6 h-9 w-9 flex items-center justify-center rounded-lg text-[var(--t3)] hover:text-[var(--red)] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <Button variant="secondary" size="sm" onClick={() => setSeqForm({ ...seqForm, steps: [...seqForm.steps, { days: "1", text: "" }] })} className="h-8 text-xs gap-1">
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr("Add step")}</span>
                  </Button>
                  <label className="flex items-center gap-2 text-xs text-[var(--t2)] cursor-pointer">
                    <input type="checkbox" checked={seqForm.enroll} onChange={(e) => setSeqForm({ ...seqForm, enroll: e.target.checked })} />
                    <span>{tr("Go live and enroll my existing contacts on this channel now")}</span>
                  </label>
                </div>
                <div className="flex justify-end gap-2.5">
                  <Button variant="secondary" size="sm" onClick={() => setSeqOpen(false)} className="h-8 text-xs">
                    {tr("Cancel")}
                  </Button>
                  <Button size="sm" disabled={seqSubmitting} onClick={handleCreateSequence} className="h-8 text-xs font-medium">
                    {seqSubmitting ? tr("Saving...") : seqForm.enroll ? tr("Save and go live") : tr("Save as draft")}
                  </Button>
                </div>
              </div>
            )}

            {sequences.error ? (
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-6 text-center text-xs text-[var(--t3)] surface">{tr("Could not load your sequences.")}</div>
            ) : sequenceRows.length === 0 && !seqOpen ? (
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-6 text-center space-y-2 surface">
                <div className="w-10 h-10 rounded-full bg-[var(--s2)] border border-[var(--line)] flex items-center justify-center mx-auto text-[var(--gold)]">
                  <Clock className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-[var(--t1)]">{tr("No drip sequences yet")}</h3>
              </div>
            ) : (
              <div className="grid gap-2.5">
                {sequenceRows.map((row) => {
                  const pill = STATUS_PILL[row.status || ""] || { label: row.status || "Draft", variant: "neutral" as PillVariant }
                  const count = Array.isArray(row.steps) ? row.steps.length : 0
                  return (
                    <div key={row.id} className="rounded-[16px] border border-[var(--line)] bg-[var(--s1)] p-4 flex items-center justify-between gap-4 surface">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--t1)] truncate">{row.name}</span>
                          <ChannelBadge channel={(row.channel as ChannelType) || "instagram"} size="sm" />
                        </div>
                        <span className="text-[12px] text-[var(--t4)] tabular-nums block">{count} {count === 1 ? tr("step") : tr("steps")}</span>
                      </div>
                      <Pill variant={pill.variant} dot={row.status === "live"}>{pill.label}</Pill>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
