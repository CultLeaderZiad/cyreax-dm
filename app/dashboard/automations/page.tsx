"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import useSWR from "swr"
import { Copy, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import ConnectPlatformEmptyState from "@/components/dashboard/ConnectPlatformEmptyState"
import { IceBreakersManager } from "@/components/dashboard/IceBreakersManager"
import { RuleForm, RULE_ICONS } from "@/components/automations/RuleForm"
import { RulePreview } from "@/components/automations/RulePreview"
import { readRule, ruleSteps, type RuleStep } from "@/components/automations/rule"
import { stepSummary, useRuleCopy } from "@/components/automations/rule-copy"
import { ruleTemplates } from "@/components/automations/templates"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ContentCardSkeleton } from "@/components/ui/DashboardSkeleton"
import { Switch } from "@/components/ui/switch"
import { useInstagramSession } from "@/hooks/use-instagram-session"
import { fetcher } from "@/lib/fetcher"
import type { Automation } from "@/lib/types"
import f from "@/components/flows/flow.module.css"
import s from "@/components/automations/rule.module.css"

const en = {
  title: "Automations",
  sub: "If someone writes this, we reply with that. Press any step to change it.",
  create: "New automation",
  newTitle: "New automation",
  editTitle: "Edit the automation",
  allChannels: "All",
  types: { all: "Everything", comment: "Comments", dm: "Messages", story: "Story", ice_breaker: "Opening questions" } as Record<string, string>,
  runs: (count: number) => `${count} times in 7 days`,
  turnOn: "Turn on",
  turnOff: "Turn off",
  edit: "Edit",
  copy: "Copy",
  remove: "Delete",
  copied: (name: string) => `${name} (copy)`,
  onToast: "The automation is on",
  offToast: "The automation is off",
  failed: "That did not work. Try again.",
  deleted: "Deleted",
  confirmTitle: (name: string) => `Delete “${name}”?`,
  confirmText: "It stops replying and cannot be brought back.",
  cancel: "Cancel",
  steps: "The steps",
  stepsHint: "Press a step to see it on the phone, or edit it.",
  emptyTitle: "No automations yet",
  emptyText: "Start from a ready one below, or make your own.",
  none: "Nothing here with these filters.",
  loadFailed: "Your automations could not be loaded.",
  retry: "Try again",
  ready: "Start from a ready one",
  readyText: "It opens for you to add your words and prices. It does not run until you start it.",
  connect: "Connect a channel to create and manage automations.",
}

const ar: typeof en = {
  title: "الأتمتة",
  sub: "لو حد كتب كذا، نرد عليه بكذا. دوس على أي خطوة عشان تغيّرها.",
  create: "أتمتة جديدة",
  newTitle: "أتمتة جديدة",
  editTitle: "تعديل الأتمتة",
  allChannels: "الكل",
  types: { all: "كل الأنواع", comment: "كومنتات", dm: "رسايل", story: "ستوري", ice_breaker: "أسئلة البداية" },
  runs: (count) => `اشتغلت ${count} مرة في 7 أيام`,
  turnOn: "شغّل",
  turnOff: "وقّف",
  edit: "تعديل",
  copy: "نسخة",
  remove: "امسح",
  copied: (name) => `${name} (نسخة)`,
  onToast: "الأتمتة اشتغلت",
  offToast: "الأتمتة وقفت",
  failed: "محصلش. جرّب تاني.",
  deleted: "اتمسحت",
  confirmTitle: (name) => `تمسح «${name}»؟`,
  confirmText: "هتبطّل ترد، ومش هتقدر ترجّعها.",
  cancel: "إلغاء",
  steps: "الخطوات",
  stepsHint: "دوس على خطوة تشوفها على التليفون، أو عدّلها.",
  emptyTitle: "لسه مفيش أتمتة",
  emptyText: "ابدأ من واحدة جاهزة تحت، أو اعمل واحدة من عندك.",
  none: "مفيش حاجة هنا بالاختيارات دي.",
  loadFailed: "مقدرناش نحمّل الأتمتة بتاعتك.",
  retry: "جرّب تاني",
  ready: "ابدأ من واحدة جاهزة",
  readyText: "بتتفتحلك عشان تحط كلامك وأسعارك. ومش بتشتغل غير لما تشغّلها.",
  connect: "وصّل قناة عشان تعمل أتمتة.",
}

type Row = Automation & { runs_7d?: number | null }
interface Editing { source: Partial<Automation>; isNew: boolean; step?: RuleStep; intent?: string }

function Automations() {
  const { copy, rtl } = useRuleCopy()
  const t = rtl ? ar : en
  const router = useRouter()
  const params = useSearchParams()
  const { userId, username, isLoading: starting } = useInstagramSession()
  const { data: me } = useSWR("/api/auth/me", fetcher)
  const canEdit = (me?.permission_level || "admin") !== "viewer"
  const { data, error, mutate, isLoading } = useSWR<Row[]>(userId ? `/api/automations?userId=${userId}` : null, fetcher)
  const rows = useMemo(() => (Array.isArray(data) ? data : []), [data])
  const templates = useMemo(() => ruleTemplates(rtl ? "ar" : "en"), [rtl])

  const channel = params.get("channel") || params.get("platform") || "all"
  const type = params.get("type") || "all"
  const intent = params.get("intent") || undefined
  const [editing, setEditing] = useState<Editing | null>(() => (intent ? { source: { platform: channel === "all" ? "instagram" : channel }, isNew: true, intent } : null))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [shown, setShown] = useState<RuleStep>("message")
  const [deleting, setDeleting] = useState<Row | null>(null)

  const platformOf = (row: Row) => (row.platform || "instagram").toLowerCase()
  const channels = Array.from(new Set(rows.map(platformOf)))
  const visible = rows.filter((row) => (channel === "all" || platformOf(row) === channel) && (type === "all" || row.trigger_source === type))
  const selected = visible.find((row) => row.id === selectedId) || visible[0]
  const rule = selected && selected.trigger_source !== "ice_breaker" ? readRule(selected) : null
  const steps = rule ? ruleSteps(rule) : []

  useEffect(() => { window.scrollTo({ top: 0 }) }, [editing])

  function filter(key: "channel" | "type", value: string) {
    const next = new URLSearchParams(params.toString())
    if (key === "channel") next.delete("platform")
    if (value === "all") next.delete(key)
    else next.set(key, value)
    router.replace(`/dashboard/automations${next.size ? `?${next}` : ""}`, { scroll: false })
  }

  function edit(row: Row, step?: RuleStep) {
    // Opening questions have their own editor on this page.
    if (row.trigger_source === "ice_breaker") return filter("type", "ice_breaker")
    setEditing({ source: row, isNew: false, step })
  }

  async function send(method: "PATCH" | "DELETE", row: Row, body?: unknown) {
    const response = await fetch(method === "DELETE" ? `/api/automations?id=${row.id}` : "/api/automations", { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null)
    if (!response?.ok) toast.error(t.failed)
    await mutate()
    return Boolean(response?.ok)
  }

  async function turn(row: Row, on: boolean) {
    void mutate((list) => (list || []).map((item) => (item.id === row.id ? { ...item, is_active: on } : item)), false)
    if (await send("PATCH", row, { id: row.id, is_active: on })) toast.success(on ? t.onToast : t.offToast)
  }

  if (!starting && !userId) return <div className={s.page}><ConnectPlatformEmptyState description={t.connect} /></div>

  if (editing && userId) {
    return (
      <div className={s.page}>
        <header className={s.top}><h1>{editing.isNew ? t.newTitle : t.editTitle}</h1></header>
        <RuleForm userId={userId} username={username} source={editing.source} isNew={editing.isNew} firstStep={editing.step} intent={editing.intent} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); void mutate() }} />
      </div>
    )
  }

  return (
    <div className={s.page}>
      <header className={s.top}>
        <div><h1>{t.title}</h1><p>{t.sub}</p></div>
        {canEdit && <button type="button" className={`${f.button} ${s.primary}`} onClick={() => setEditing({ source: { platform: channel === "all" ? "instagram" : channel }, isNew: true })}><Plus aria-hidden="true" />{t.create}</button>}
      </header>

      {(rows.length > 0 || type !== "all") && (
        <div className={s.filters}>
          {channels.length > 1 && ["all", ...channels].map((id) => (
            <button key={id} type="button" aria-pressed={channel === id} onClick={() => filter("channel", id)}>
              {id !== "all" && <ChannelBadge channel={id} size="sm" />}{id === "all" ? t.allChannels : copy.channels[id] || id}<small>{id === "all" ? rows.length : rows.filter((row) => platformOf(row) === id).length}</small>
            </button>
          ))}
          <div className={s.types}>
            {Object.entries(t.types).map(([id, label]) => <button key={id} type="button" aria-pressed={type === id} onClick={() => filter("type", id)}>{label}</button>)}
          </div>
        </div>
      )}

      {(starting || isLoading) && <ContentCardSkeleton />}
      {!isLoading && error && <div className={s.empty} role="alert"><p>{t.loadFailed}</p><button type="button" className={f.button} onClick={() => mutate()}>{t.retry}</button></div>}
      {!starting && !isLoading && !error && !rows.length && <div className={s.empty}><h2>{t.emptyTitle}</h2><p>{t.emptyText}</p></div>}
      {rows.length > 0 && !visible.length && type !== "ice_breaker" && <p className={s.empty}>{t.none}</p>}

      {visible.length > 0 && (
        <div className={s.split}>
          <ul className={s.rows}>
            {visible.map((row) => (
              <li key={row.id} data-on={row.id === selected?.id || undefined}>
                <button type="button" className={s.open} aria-pressed={row.id === selected?.id} onClick={() => (window.matchMedia("(max-width: 1100px)").matches && canEdit ? edit(row) : setSelectedId(row.id))}>
                  <ChannelBadge channel={platformOf(row)} size="lg" />
                  <span>
                    <b dir="auto">{row.name}</b>
                    <small>{row.trigger_source === "ice_breaker" ? t.types.ice_breaker : stepSummary(readRule(row), "start", copy)}</small>
                    {row.runs_7d != null && <small>{t.runs(Number(row.runs_7d))}</small>}
                  </span>
                </button>
                {canEdit && (
                  <>
                    <Switch checked={row.is_active} aria-label={`${row.is_active ? t.turnOff : t.turnOn}: ${row.name}`} onCheckedChange={(on) => turn(row, on)} />
                    <button type="button" className={s.act} title={t.edit} aria-label={`${t.edit}: ${row.name}`} onClick={() => edit(row)}><Pencil aria-hidden="true" /></button>
                    {row.trigger_source !== "ice_breaker" && <button type="button" className={s.act} title={t.copy} aria-label={`${t.copy}: ${row.name}`} onClick={() => setEditing({ source: { ...row, id: undefined, automation_variants: [], name: t.copied(row.name) }, isNew: true })}><Copy aria-hidden="true" /></button>}
                    <button type="button" className={s.act} title={t.remove} aria-label={`${t.remove}: ${row.name}`} onClick={() => setDeleting(row)}><Trash2 aria-hidden="true" /></button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {rule && (
            <aside className={s.side}>
              <div>
              <h2>{t.steps}</h2>
              <p className={s.stepsHint}>{t.stepsHint}</p>
              <ol className={s.steps}>
                {steps.map((step) => {
                  const [Icon, tone] = RULE_ICONS[step]
                  return (
                    <li key={step} data-shown={shown === step || undefined}>
                      <div className={s.face}>
                        <button type="button" className={s.pick} aria-pressed={shown === step} onClick={() => setShown(step)}>
                          <span className={f.tile} data-tone={tone}><Icon aria-hidden="true" /></span>
                          <span className={s.faceText}><b>{copy.steps[step]}</b><span dir="auto">{stepSummary(rule, step, copy)}</span></span>
                        </button>
                        {canEdit && <button type="button" className={s.edit} aria-label={`${t.edit}: ${copy.steps[step]}`} onClick={() => edit(selected, step)}>{t.edit}</button>}
                      </div>
                    </li>
                  )
                })}
              </ol>
              </div>
              <RulePreview rule={rule} step={steps.includes(shown) ? shown : "message"} username={username} />
            </aside>
          )}
        </div>
      )}

      {type === "ice_breaker" && <section className={s.section}><IceBreakersManager /></section>}

      {canEdit && type !== "ice_breaker" && (
        <section className={s.section}>
          <h2>{t.ready}</h2>
          <p>{t.readyText}</p>
          <div className={s.templates}>
            {templates.map((item) => <button key={item.id} type="button" onClick={() => setEditing({ source: item.rule, isNew: true, step: "message" })}><ChannelBadge channel="instagram" size="md" /><span><b>{item.rule.name}</b><small>{item.about}</small></span></button>)}
          </div>
        </section>
      )}

      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(open) => { if (!open) setDeleting(null) }}
          title={t.confirmTitle(deleting.name)}
          description={t.confirmText}
          confirmLabel={t.remove}
          cancelLabel={t.cancel}
          variant="destructive"
          onConfirm={async () => { const row = deleting; setDeleting(null); if (await send("DELETE", row)) toast.success(t.deleted) }}
        />
      )}
    </div>
  )
}

export default function AutomationsPage() {
  return <Suspense fallback={<div className={s.page}><ContentCardSkeleton /></div>}><Automations /></Suspense>
}
