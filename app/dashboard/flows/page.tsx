"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import useSWR from "swr"
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { FlowPreview } from "@/components/flows/FlowPreview"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Switch } from "@/components/ui/switch"
import { useFlowCopy } from "@/components/flows/copy"
import { START_ICONS } from "@/components/flows/steps"
import { fetcher } from "@/lib/fetcher"
import { flowTemplates, type FlowTemplate } from "@/lib/flows/templates"
import type { FlowGraph, FlowTriggerType } from "@/lib/flows/types"
import s from "@/components/flows/list.module.css"

interface FlowRow { id: string; name: string; status: string; channel: string | null; trigger: { type?: FlowTriggerType } | null; updated_at: string | null }

const CHANNELS = ["instagram", "messenger", "telegram", "webchat"]

const en = {
  title: "Flows",
  sub: "A flow is a conversation that runs by itself: what starts it, and what the customer gets at each step.",
  create: "New flow",
  search: "Search flows",
  all: "All",
  live: "On",
  paused: "Off",
  draft: "Draft",
  turnOn: "Turn on",
  turnOff: "Turn off",
  onToast: "The flow is on. It now replies to customers.",
  offToast: "The flow is off. It sends nothing until you turn it on.",
  notReady: "This flow is not finished yet, so it cannot be turned on.",
  finish: "Finish it",
  changeFailed: "That did not work. Try again.",
  remove: "Delete",
  confirmTitle: (name: string) => `Delete “${name}”?`,
  confirmText: "The flow and its results are deleted for good. Customers in the middle of it get nothing more.",
  removed: "Flow deleted.",
  starts: "Starts with:",
  notSet: "not chosen yet",
  updated: "Edited",
  open: "Edit",
  emptyTitle: "No flows yet",
  emptyText: "Choose a ready one below. You can try it on the phone before anything is sent.",
  noMatch: "No flow matches that.",
  failed: "Your flows could not be loaded.",
  retry: "Try again",
  migration: "Flows are not set up on this database yet. Run the flows migration, then reload.",
  readyTitle: "Start from a ready flow",
  readyText: "Try it on the phone first. Then add your prices and details and publish it.",
  use: "Use this flow",
  nameLabel: "Flow name",
  namePlaceholder: "Eid offer replies",
  untitled: "New flow",
  channel: "Where does it work?",
  createOpen: "Create and open",
  creating: "Creating…",
  cancel: "Cancel",
  createFailed: "The flow was not created. Try again.",
  channels: { instagram: "Instagram", messenger: "Messenger", facebook: "Facebook", telegram: "Telegram", webchat: "Website chat" } as Record<string, string>,
}

const ar: typeof en = {
  title: "الـ Flows",
  sub: "الـ flow محادثة بتمشي لوحدها: إيه اللي يبدأها، والزبون يوصله إيه في كل خطوة.",
  create: "flow جديد",
  search: "دوّر في الـ flows",
  all: "الكل",
  live: "شغال",
  paused: "متوقف",
  draft: "مسودة",
  turnOn: "شغّل",
  turnOff: "وقّف",
  onToast: "الـ flow اشتغل، وبقى بيرد على الزباين.",
  offToast: "الـ flow اتوقف. مش هيبعت حاجة لحد ما تشغّله.",
  notReady: "الـ flow ده لسه ناقص، فمينفعش يشتغل.",
  finish: "كمّله",
  changeFailed: "منفعش. جرّب تاني.",
  remove: "امسح",
  confirmTitle: (name: string) => `تمسح "${name}"؟`,
  confirmText: "الـ flow ونتايجه هيتمسحوا نهائي. والزبون اللي في نص المحادثة مش هيوصله حاجة تاني.",
  removed: "الـ flow اتمسح.",
  starts: "بيبدأ بـ:",
  notSet: "لسه متحددش",
  updated: "اتعدّل",
  open: "تعديل",
  emptyTitle: "لسه مفيش flows",
  emptyText: "اختار واحد جاهز من تحت. تقدر تجرّبه على التليفون قبل ما أي حاجة تتبعت.",
  noMatch: "مفيش flow بالاسم ده.",
  failed: "مقدرناش نحمّل الـ flows.",
  retry: "جرّب تاني",
  migration: "الـ flows لسه متجهزتش على قاعدة البيانات دي. شغّل الـ migration بتاعها وبعدها حدّث الصفحة.",
  readyTitle: "ابدأ من flow جاهز",
  readyText: "جرّبه على التليفون الأول. بعدها حط أسعارك وتفاصيلك وانشره.",
  use: "استخدم ده",
  nameLabel: "اسم الـ flow",
  namePlaceholder: "ردود عرض العيد",
  untitled: "flow جديد",
  channel: "هيشتغل فين؟",
  createOpen: "اعمله وافتحه",
  creating: "بنعمله…",
  cancel: "إلغاء",
  createFailed: "الـ flow متعملش. جرّب تاني.",
  channels: { instagram: "إنستجرام", messenger: "ماسنجر", facebook: "فيسبوك", telegram: "تليجرام", webchat: "شات الموقع" },
}

export default function FlowsPage() {
  const { copy, rtl } = useFlowCopy()
  const t = rtl ? ar : en
  const router = useRouter()
  const { data, error, mutate, isLoading } = useSWR("/api/flows", fetcher)
  const [search, setSearch] = useState("")
  const [channel, setChannel] = useState("all")
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState("")
  const [target, setTarget] = useState("instagram")
  const [busy, setBusy] = useState(false)
  const templates = useMemo(() => flowTemplates(rtl ? "ar" : "en"), [rtl])
  const [shown, setShown] = useState(0)
  const [deleting, setDeleting] = useState<FlowRow | null>(null)
  const [pending, setPending] = useState<string | null>(null)

  const flows: FlowRow[] = Array.isArray(data?.flows) ? data.flows : []
  const used = Array.from(new Set(flows.map((flow) => flow.channel || "instagram")))
  const visible = flows.filter((flow) => flow.name.toLowerCase().includes(search.trim().toLowerCase()) && (channel === "all" || (flow.channel || "instagram") === channel))
  const day = new Intl.DateTimeFormat(rtl ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long" })
  const template: FlowTemplate = templates[shown]

  async function create(flow: { name: string; channel: string; graph?: FlowGraph }) {
    setBusy(true)
    try {
      const response = await fetch("/api/flows", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(flow) })
      const body = await response.json().catch(() => ({}))
      if (response.ok && body.id) return router.push(`/dashboard/flows/${body.id}`)
      toast.error(t.createFailed, { description: body.error })
    } catch {
      toast.error(t.createFailed)
    }
    setBusy(false)
  }

  async function turn(flow: FlowRow, on: boolean) {
    setPending(flow.id)
    const response = await (on
      ? fetch(`/api/flows/${flow.id}/publish`, { method: "POST" })
      : fetch(`/api/flows/${flow.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "paused" }) })
    ).catch(() => null)
    if (response?.ok) toast.success(on ? t.onToast : t.offToast)
    else if (response?.status === 409) toast.error(t.notReady, { action: { label: t.finish, onClick: () => router.push(`/dashboard/flows/${flow.id}`) } })
    else toast.error(t.changeFailed)
    await mutate()
    setPending(null)
  }

  async function remove(flow: FlowRow) {
    setPending(flow.id)
    const response = await fetch(`/api/flows/${flow.id}`, { method: "DELETE" }).catch(() => null)
    if (response?.ok) toast.success(t.removed)
    else toast.error(t.changeFailed)
    await mutate()
    setPending(null)
    setDeleting(null)
  }

  return (
    <div className={s.page}>
      <header className={s.top}>
        <div><h1>{t.title}</h1><p>{t.sub}</p></div>
        <button type="button" className={s.primary} aria-expanded={creating} onClick={() => setCreating(!creating)}><Plus aria-hidden="true" />{t.create}</button>
      </header>

      {creating && (
        <form className={s.create} onSubmit={(event) => { event.preventDefault(); void create({ name: name.trim() || t.untitled, channel: target }) }}>
          <label className={s.field}>{t.nameLabel}<input autoFocus value={name} maxLength={120} placeholder={t.namePlaceholder} dir="auto" onChange={(event) => setName(event.target.value)} /></label>
          <fieldset>
            <legend>{t.channel}</legend>
            <div className={s.channels}>
              {CHANNELS.map((id) => (
                <label key={id} data-on={target === id || undefined}><input type="radio" name="channel" checked={target === id} onChange={() => setTarget(id)} /><ChannelBadge channel={id} size="sm" />{t.channels[id]}</label>
              ))}
            </div>
          </fieldset>
          <div className={s.actions}>
            <button type="submit" className={s.primary} disabled={busy}>{busy ? t.creating : t.createOpen}</button>
            <button type="button" className={s.plain} onClick={() => setCreating(false)}>{t.cancel}</button>
          </div>
        </form>
      )}

      {isLoading && <div className={s.note} role="status"><Loader2 className="animate-spin" aria-hidden="true" /></div>}
      {!isLoading && error && <div className={s.note} role="alert"><p>{t.failed}</p><button type="button" className={s.plain} onClick={() => mutate()}>{t.retry}</button></div>}
      {!isLoading && !error && data?.migration_required && <div className={s.note} role="alert"><p>{t.migration}</p></div>}
      {!isLoading && !error && !data?.migration_required && !flows.length && <div className={s.note}><h2>{t.emptyTitle}</h2><p>{t.emptyText}</p></div>}

      {flows.length > 0 && (
        <section>
          <div className={s.filters}>
            <label className={s.search}><Search aria-hidden="true" /><input type="search" value={search} aria-label={t.search} placeholder={t.search} onChange={(event) => setSearch(event.target.value)} /></label>
            {used.length > 1 && ["all", ...used].map((id) => (
              <button key={id} type="button" aria-pressed={channel === id} onClick={() => setChannel(id)}>{id === "all" ? t.all : t.channels[id] || id}</button>
            ))}
          </div>
          <ul className={s.rows}>
            {visible.map((flow) => {
              const type = flow.trigger?.type
              return (
                <li key={flow.id} aria-busy={pending === flow.id || undefined}>
                  <Link href={`/dashboard/flows/${flow.id}`}>
                    <ChannelBadge channel={flow.channel || "instagram"} size="lg" />
                    <span className={s.rowText}>
                      <b><bdi>{flow.name}</bdi></b>
                      <small>{t.starts} {type ? copy.starts[type]?.name : t.notSet}{flow.updated_at ? `، ${t.updated} ${day.format(new Date(flow.updated_at))}`.replace("،", rtl ? "،" : ",") : ""}</small>
                    </span>
                  </Link>
                  <div className={s.controls}>
                    <label className={s.power}>
                      <span className={s.state} data-live={flow.status === "live" || undefined}>{flow.status === "live" ? t.live : flow.status === "paused" ? t.paused : t.draft}</span>
                      <Switch checked={flow.status === "live"} disabled={pending === flow.id} aria-label={`${flow.status === "live" ? t.turnOff : t.turnOn}: ${flow.name}`} onCheckedChange={(on) => turn(flow, on)} />
                    </label>
                    <Link className={s.act} href={`/dashboard/flows/${flow.id}`} title={t.open} aria-label={`${t.open}: ${flow.name}`}><Pencil aria-hidden="true" /></Link>
                    <button type="button" className={s.act} title={t.remove} aria-label={`${t.remove}: ${flow.name}`} disabled={pending === flow.id} onClick={() => setDeleting(flow)}><Trash2 aria-hidden="true" /></button>
                  </div>
                </li>
              )
            })}
          </ul>
          {!visible.length && <p className={s.none}>{t.noMatch}</p>}
        </section>
      )}

      <section className={s.ready}>
        <div>
          <h2>{t.readyTitle}</h2>
          <p>{t.readyText}</p>
          <div className={s.templates}>
            {templates.map((item, index) => {
              const type = (item.graph.nodes[0].data.trigger as { type: FlowTriggerType }).type
              const Icon = START_ICONS[type]
              return (
                <button key={item.id} type="button" aria-pressed={index === shown} onClick={() => setShown(index)}>
                  <Icon aria-hidden="true" />
                  <span><b>{item.name}</b><small>{item.about}</small></span>
                  <ChannelBadge channel={item.channel} size="sm" />
                </button>
              )
            })}
          </div>
          <button type="button" className={s.primary} disabled={busy} onClick={() => create({ name: template.name, channel: template.channel, graph: template.graph })}>{busy ? t.creating : t.use}</button>
        </div>
        <FlowPreview key={template.id + rtl} graph={template.graph} channel={template.channel} selected={null} framed />
      </section>

      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(open) => { if (!open) setDeleting(null) }}
          title={t.confirmTitle(`\u2068${deleting.name}\u2069`)}
          description={t.confirmText}
          confirmLabel={t.remove}
          cancelLabel={t.cancel}
          loading={pending === deleting.id}
          variant="destructive"
          onConfirm={() => remove(deleting)}
        />
      )}
    </div>
  )
}
