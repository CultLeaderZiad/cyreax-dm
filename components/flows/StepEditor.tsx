"use client"

import { useId, useState, type ReactNode } from "react"
import Link from "next/link"
import useSWR from "swr"
import { ArrowUpLeft, ArrowUpRight, Check, Link2, MessageSquareText, Plus, Type, X } from "lucide-react"
import { fetcher } from "@/lib/fetcher"
import { type FlowAnswer } from "@/lib/flows/answers"
import { edgeFrom, reachable, waitKindFor } from "@/lib/flows/edit"
import { findNode } from "@/lib/flows/graph"
import type { FlowGraph, FlowNode, FlowTrigger, FlowTriggerType } from "@/lib/flows/types"
import { stepText, useFlowCopy, type FlowCopy } from "./copy"
import { START_ICONS } from "./steps"
import s from "./flow.module.css"

export interface StepEditorProps {
  graph: FlowGraph
  node: FlowNode
  channel: string
  onChange: (data: Record<string, unknown>) => void
  onRemoveAnswer: (payload: string) => void
  /** Open the reply behind an answer, or create an empty one. */
  onAnswer: (payload: string) => void
}

/** Every setting of one step. The phone sheet and the computer side panel show exactly this. */
export function StepEditor(props: StepEditorProps) {
  const { copy } = useFlowCopy()
  const { node, onChange } = props
  const { data } = node
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : [])

  switch (node.type) {
    case "trigger":
      return <StartEditor {...props} copy={copy} />
    case "send_message":
      return <MessageEditor {...props} copy={copy} />
    case "public_reply":
      return <Lines label={copy.variants} hint={copy.variantsHint} value={list(data.variants)} onChange={(variants) => onChange({ variants })} />
    case "condition":
      return (
        <TextField
          label={copy.hasTag}
          value={String((data.clauses as Array<{ tag?: string }> | undefined)?.[0]?.tag || "")}
          onChange={(tag) => onChange({ label: tag, match: "all", clauses: [{ type: "tag", tag, present: true }] })}
        />
      )
    case "add_tag":
    case "remove_tag":
      return <CommaField label={copy.tags} value={list(data.tags)} onChange={(tags) => onChange({ tags })} />
    case "set_field":
      return (
        <>
          <TextField label={copy.field} value={String(data.key || "")} onChange={(key) => onChange({ key })} />
          <TextField label={copy.value} value={String(data.value || "")} onChange={(value) => onChange({ value })} />
        </>
      )
    case "smart_delay":
      return <WaitEditor data={data} onChange={onChange} copy={copy} />
    case "ai_agent":
      return (
        <>
          <TextField area label={copy.goal} hint={copy.goalHint} value={String(data.goal || data.prompt || "")} onChange={(goal) => onChange({ goal })} />
          <Link className={s.quiet} href="/dashboard/ai-engine">{copy.openAi}</Link>
        </>
      )
    case "webhook":
      return <TextField ltr type="url" label={copy.webhookUrl} placeholder="https://" value={String(data.url || "")} onChange={(url) => onChange({ url, method: "POST" })} />
    case "product_card":
    case "capture_order":
      return <ProductsEditor {...props} copy={copy} />
    case "jump":
      return <JumpEditor {...props} copy={copy} />
    case "handoff":
      return <p className={s.hint}>{copy.handoffNote}</p>
    default:
      return null
  }
}

type WithCopy = StepEditorProps & { copy: FlowCopy }

function startsFor(channel: string): FlowTriggerType[] {
  if (channel === "webchat") return ["website_visitor", "keyword_dm", "order_status"]
  if (channel === "telegram") return ["keyword_dm", "ref", "order_status"]
  if (channel === "messenger" || channel === "facebook") return ["keyword_dm", "comment", "ice_breaker", "ref", "order_status"]
  return ["keyword_dm", "comment", "story_reply", "story_mention", "story_reaction", "ice_breaker", "ref", "order_status"]
}

function StartEditor({ node, channel, onChange, copy }: WithCopy) {
  const trigger = (node.data.trigger || { type: "keyword_dm" }) as FlowTrigger
  const set = (patch: Partial<FlowTrigger>) => onChange({ trigger: { ...trigger, ...patch } })
  const offered = startsFor(channel)
  const starts = offered.includes(trigger.type) ? offered : [trigger.type, ...offered]
  const choosesWords = ["keyword_dm", "comment", "story_reply", "website_visitor"].includes(trigger.type)
  const optionalWords = trigger.type === "story_reply" || trigger.type === "website_visitor"
  const everything = trigger.match === "reply_all" || (optionalWords && !trigger.keywords && trigger.match !== "keyword")
  return (
    <>
      <fieldset className={s.set}>
        <legend>{copy.startQuestion}</legend>
        {starts.map((type) => {
          const Icon = START_ICONS[type]
          const on = trigger.type === type
          return (
            <label key={type} className={s.choice} data-on={on || undefined}>
              <input type="radio" name="flow-start" checked={on} onChange={() => set({ type, match: "keyword" })} />
              <Icon aria-hidden="true" />
              <span><b>{copy.starts[type].name}</b><small>{copy.starts[type].hint}</small></span>
              {on && <Check className={s.tick} aria-hidden="true" />}
            </label>
          )
        })}
      </fieldset>
      {choosesWords && (
        <Segments
          label={copy.words}
          value={everything ? "all" : "words"}
          options={[["words", copy.onlyWords], ["all", trigger.type === "comment" ? copy.anyComment : copy.anyMessage]]}
          onChange={(value) => set({ match: value === "all" ? "reply_all" : "keyword" })}
        />
      )}
      {choosesWords && !everything && <TextField label={copy.words} hint={copy.wordsHint} value={String(trigger.keywords || "")} onChange={(keywords) => set({ keywords: keywords.replace(/،/g, ","), match: "keyword" })} hideLabel />}
      {trigger.type === "ice_breaker" && <TextField label={copy.question} value={String(trigger.question || trigger.keywords || "")} onChange={(question) => set({ question, keywords: "" })} />}
      {trigger.type === "ref" && <TextField ltr label={copy.refCode} hint={copy.refHint} value={String(trigger.refCode || "")} onChange={(refCode) => set({ refCode: refCode.trim() })} />}
      {trigger.type === "order_status" && <TextField ltr label={copy.statuses} hint={copy.statusesHint} value={String(trigger.keywords || "")} onChange={(keywords) => set({ keywords })} />}
      {trigger.type === "website_visitor" && <Check2 label={copy.firstOnly} checked={Boolean(trigger.firstOnly)} onChange={(firstOnly) => set({ firstOnly })} />}
      {trigger.type === "comment" && <PostPicker channel={channel} value={trigger.mediaId || ""} onChange={(mediaId) => set({ mediaId: mediaId || null, anyPost: !mediaId })} copy={copy} />}
    </>
  )
}

export interface Post { id: string; caption?: string; thumbnail_url?: string; media_url?: string; image_url?: string; media_type?: string }

export function PostPicker({ channel, value, onChange, copy }: { channel: string; value: string; onChange: (id: string, post?: Post) => void; copy: FlowCopy }) {
  const facebook = channel === "messenger" || channel === "facebook"
  const [page, setPage] = useState("")
  const { data, error, isLoading } = useSWR(facebook ? `/api/facebook/posts${page ? `?page_id=${encodeURIComponent(page)}` : ""}` : "/api/instagram/media", fetcher, { shouldRetryOnError: false, revalidateOnFocus: false })
  const posts: Post[] = Array.isArray(data?.data) ? data.data : []
  const pages: Array<{ id: string; name: string }> = Array.isArray(data?.pages) ? data.pages : []
  const problem = data?.error || data?.warning
  const known = !value || posts.some((post) => String(post.id) === String(value))
  return (
    <fieldset className={s.set}>
      <legend>{copy.whichPost}</legend>
      {facebook && pages.length > 1 && <Segments label={copy.whichPost} value={page || String(data?.page?.id || pages[0].id)} options={pages.map((item) => [String(item.id), item.name])} onChange={setPage} />}
      <div className={s.posts}>
        <button type="button" className={s.post} aria-pressed={!value} onClick={() => onChange("")}><span>{copy.anyPost}</span></button>
        {!known && <button type="button" className={s.post} aria-pressed="true"><span>{copy.postId}<br /><bdi>{value.slice(-6)}</bdi></span></button>}
        {posts.slice(0, 23).map((post) => {
          const image = post.thumbnail_url || post.image_url || (post.media_type === "VIDEO" ? undefined : post.media_url)
          const name = post.caption?.slice(0, 80) || copy.untitledPost
          return (
            <button key={post.id} type="button" className={s.post} aria-pressed={String(post.id) === String(value)} aria-label={name} title={name} onClick={() => onChange(String(post.id), post)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {image ? <img src={image} alt="" loading="lazy" /> : <span dir="auto">{name.slice(0, 40)}</span>}
            </button>
          )
        })}
      </div>
      {isLoading && <p className={s.hint}>{copy.loadingPosts}</p>}
      {!isLoading && !posts.length && (error || data) && <p className={s.hint}>{copy.noPosts}</p>}
      {!isLoading && problem && <p className={s.hint} role="alert" dir="auto">{String(problem)}</p>}
    </fieldset>
  )
}

function MessageEditor({ graph, node, onChange, onRemoveAnswer, onAnswer, copy }: WithCopy) {
  const { data } = node
  const buttons = Array.isArray(data.buttons) ? (data.buttons as FlowAnswer[]) : []
  const replies = Array.isArray(data.quickReplies) ? (data.quickReplies as FlowAnswer[]) : []
  const answers = [...buttons, ...replies]
  const media = (data.media as { url?: string } | null | undefined)?.url || ""
  const commit = (next: { buttons?: FlowAnswer[]; quickReplies?: FlowAnswer[] }) => {
    const merged = { ...data, ...next }
    onChange({ ...next, waitFor: waitKindFor(merged) })
  }
  const patch = (payload: string, change: Partial<FlowAnswer>) => {
    const apply = (list: FlowAnswer[]) => list.map((row) => (String(row.payload || row.title) === payload ? { ...row, payload, ...change } : row))
    commit({ buttons: apply(buttons), quickReplies: apply(replies) })
  }
  const add = (extra: Partial<FlowAnswer>, title: string) => {
    const taken = new Set(answers.map((row) => String(row.payload || row.title)))
    let n = answers.length + 1
    while (taken.has(`answer_${n}`)) n += 1
    commit({ buttons: [...buttons, { title: `${title} ${n}`, payload: `answer_${n}`, ...extra }] })
  }
  const { rtl } = useFlowCopy()
  const Go = rtl ? ArrowUpLeft : ArrowUpRight
  return (
    <>
      <TextField area label={copy.text} placeholder={copy.textHint} value={String(data.text || data.message || "")} onChange={(text) => onChange({ text })} />
      <fieldset className={s.set}>
        <legend>{copy.answers}</legend>
        <p className={s.hint}>{copy.answersHint}</p>
        {answers.map((row, index) => {
          const payload = String(row.payload || row.title)
          const target = findNode(graph, edgeFrom(graph, node.id, payload)?.target)
          const link = row.url !== undefined
          return (
            <div key={payload} className={s.answer}>
              <div className={s.answerTop}>
                <TextField label={row.typedOnly ? copy.words : copy.answerButton} value={row.title} onChange={(title) => patch(payload, { title: row.typedOnly ? title.replace(/،/g, ",") : title })} />
                <button type="button" className={s.icon} aria-label={copy.removeAnswer(row.title || String(index + 1))} onClick={() => onRemoveAnswer(payload)}><X /></button>
              </div>
              {link ? (
                <TextField ltr type="url" label={copy.linkTo} placeholder="https://" value={row.url || ""} onChange={(url) => patch(payload, { url })} />
              ) : (
                <>
                  {!row.typedOnly && <TextField label={copy.alsoWrite} placeholder={copy.alsoWriteHint} value={row.keywords || ""} onChange={(keywords) => patch(payload, { keywords: keywords.replace(/،/g, ",") })} />}
                  <button type="button" className={s.goes} data-empty={!target || undefined} onClick={() => onAnswer(payload)}>
                    <span>{target ? <>{copy.repliesWith} <b dir="auto">{stepText(target, copy) || copy.kinds[target.type].name}</b></> : copy.writeReply}</span>
                    {target ? <Go aria-hidden="true" /> : <Plus aria-hidden="true" />}
                  </button>
                </>
              )}
            </div>
          )
        })}
        <div className={s.adders}>
          <button type="button" onClick={() => add({}, copy.newAnswer)}><MessageSquareText aria-hidden="true" />{copy.addButton}</button>
          <button type="button" onClick={() => add({ typedOnly: true }, copy.newAnswer)}><Type aria-hidden="true" />{copy.addWords}</button>
          <button type="button" onClick={() => add({ url: "" }, copy.newLink)}><Link2 aria-hidden="true" />{copy.addLink}</button>
        </div>
      </fieldset>
      {waitKindFor(data) !== "button" && <Check2 label={copy.waitTyped} checked={data.waitFor === "reply"} onChange={(on) => onChange({ waitFor: on ? "reply" : "none" })} />}
      <TextField ltr type="url" label={copy.picture} placeholder={copy.pictureHint} value={media} onChange={(url) => onChange({ media: url ? { type: "image", url } : null })} />
    </>
  )
}

const UNITS = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 }

function WaitEditor({ data, onChange, copy }: { data: Record<string, unknown>; onChange: StepEditorProps["onChange"]; copy: FlowCopy }) {
  const id = useId()
  const ms = Number(data.delayMs || 0)
  const natural = ms && ms % UNITS.days === 0 ? "days" : ms && ms % UNITS.hours === 0 ? "hours" : "minutes"
  const unit = (data.delayUnit as keyof typeof UNITS) || natural
  const amount = Math.max(1, Math.round(ms / UNITS[unit]))
  const set = (next: number, nextUnit: keyof typeof UNITS) => onChange({ delayMs: Math.max(1, next) * UNITS[nextUnit], delayUnit: nextUnit, respectWindow: true, skipIfReplied: true })
  return (
    <>
      <div className={s.field}>
        <label htmlFor={id}>{copy.waitFor}</label>
        <input id={id} type="number" min={1} inputMode="numeric" value={amount} onChange={(event) => set(Number(event.target.value) || 1, unit)} />
      </div>
      <Segments label={copy.waitFor} value={unit} options={[["minutes", copy.minutes], ["hours", copy.hours], ["days", copy.days]]} onChange={(value) => set(amount, value as keyof typeof UNITS)} />
      <p className={s.hint}>{copy.waitNote}</p>
    </>
  )
}

function ProductsEditor({ node, onChange, copy }: WithCopy) {
  const { data, isLoading } = useSWR("/api/catalog", fetcher, { revalidateOnFocus: false })
  const products: Array<{ id: string; name: string; image_url?: string }> = Array.isArray(data?.products) ? data.products : []
  const chosen = Array.isArray(node.data.productIds) ? node.data.productIds.map(String) : []
  const toggle = (id: string) => onChange({ productIds: chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id] })
  return (
    <>
      {node.type === "product_card" && <TextField area label={copy.text} value={String(node.data.text || "")} onChange={(text) => onChange({ text })} />}
      {node.type === "capture_order" && <p className={s.hint}>{copy.orderNote}</p>}
      <fieldset className={s.set}>
        <legend>{copy.products}</legend>
        <p className={s.hint}>{!isLoading && !products.length ? copy.noProducts : chosen.length ? `${copy.chosenOnly} (${chosen.length})` : copy.firstTen}</p>
        {products.map((product) => <Check2 key={product.id} label={product.name} checked={chosen.includes(String(product.id))} onChange={() => toggle(String(product.id))} />)}
      </fieldset>
    </>
  )
}

function JumpEditor({ graph, node, onChange, copy }: WithCopy) {
  const seen = reachable(graph)
  const targets = graph.nodes.filter((item) => item.id !== node.id && item.type !== "trigger" && item.type !== "jump" && seen.has(item.id))
  return (
    <fieldset className={s.set}>
      <legend>{copy.goTo}</legend>
      {targets.map((item) => (
        <label key={item.id} className={s.choice} data-on={node.data.targetId === item.id || undefined}>
          <input type="radio" name="flow-jump" checked={node.data.targetId === item.id} onChange={() => onChange({ targetId: item.id })} />
          <span><b>{copy.kinds[item.type].name}</b><small dir="auto">{stepText(item, copy)}</small></span>
        </label>
      ))}
    </fieldset>
  )
}

/* ── small fields ── */
export function TextField({ label, hint, value, onChange, area, ltr, type = "text", placeholder, hideLabel }: { label: string; hint?: string; value: string; onChange: (value: string) => void; area?: boolean; ltr?: boolean; type?: string; placeholder?: string; hideLabel?: boolean }) {
  const id = useId()
  const shared = { id, value, placeholder, dir: ltr ? "ltr" : "auto", "aria-describedby": hint ? `${id}-hint` : undefined } as const
  return (
    <div className={s.field}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>{label}</label>
      {area ? <textarea {...shared} rows={3} onChange={(event) => onChange(event.target.value)} /> : <input {...shared} type={type} onChange={(event) => onChange(event.target.value)} />}
      {hint && <p id={`${id}-hint`} className={s.hint}>{hint}</p>}
    </div>
  )
}

export function Lines({ label, hint, value, onChange }: { label: string; hint: string; value: string[]; onChange: (value: string[]) => void }) {
  return <TextField area label={label} hint={hint} value={value.join("\n")} onChange={(text) => onChange(text ? text.split("\n") : [])} />
}

export function CommaField({ label, value, onChange }: { label: string; value: string[]; onChange: (value: string[]) => void }) {
  return <TextField label={label} value={value.join(",")} onChange={(text) => onChange(text ? text.replace(/،/g, ",").split(",") : [])} />
}

export function Check2({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className={s.check}><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span dir="auto">{label}</span></label>
}

export function Segments({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (value: string) => void }) {
  return (
    <div className={s.segments} role="group" aria-label={label}>
      {options.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  )
}
