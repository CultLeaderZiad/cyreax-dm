"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { AtSign, ChevronDown, Clock, CornerDownLeft, Heart, Link2, MessageCircle, MessageSquareText, Plus, Smartphone, Sparkles, UserPlus, X, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { TelegramTest } from "@/components/channels/TelegramTest"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { Sheet } from "@/components/flows/Sheet"
import { Check2, CommaField, Lines, PostPicker, Segments, TextField } from "@/components/flows/StepEditor"
import { useFlowCopy } from "@/components/flows/copy"
import { useNarrow } from "@/components/flows/use-narrow"
import type { Automation, ProButton } from "@/lib/types"
import { RulePreview } from "./RulePreview"
import { hasBlank, missingStep, readRule, rulePayload, ruleSteps, startsOn, type RuleDraft, type RuleStep, type StartKind, type StoryKind } from "./rule"
import { stepSummary, useRuleCopy, type RuleCopy } from "./rule-copy"
import f from "@/components/flows/flow.module.css"
import s from "./rule.module.css"

export const RULE_ICONS: Record<RuleStep, [LucideIcon, string]> = {
  start: [Sparkles, "gold"],
  reply: [CornerDownLeft, "sky"],
  follow: [UserPlus, "violet"],
  details: [AtSign, "green"],
  message: [MessageSquareText, "coral"],
  more: [Clock, "plain"],
}
const START_ICONS: Record<StartKind, LucideIcon> = { comment: MessageCircle, dm: MessageSquareText, story: Heart }
const PLATFORMS = ["instagram", "facebook", "messenger", "telegram", "webchat"]

/** Ask the server for one JSON answer; the caller decides what to say when it fails. */
async function ask(url: string, body: unknown, method = "POST") {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.error) throw new Error(String(data.error || ""))
  return data
}

export function RuleForm({ userId, username, source, isNew, firstStep = "start", intent, onSaved, onCancel }: {
  userId: string
  username?: string | null
  /** The rule being edited, or the starting values of a new one. */
  source: Partial<Automation>
  isNew: boolean
  firstStep?: RuleStep
  intent?: string
  onSaved: () => void
  onCancel: () => void
}) {
  const { copy, rtl } = useRuleCopy()
  const narrow = useNarrow()
  const [rule, setRule] = useState<RuleDraft>(() => readRule(source))
  const [open, setOpen] = useState<RuleStep | null>(firstStep)
  const [shown, setShown] = useState<RuleStep>(firstStep)
  const [phone, setPhone] = useState(false)
  const [saving, setSaving] = useState(false)
  const [wish, setWish] = useState(intent || "")
  const [filling, setFilling] = useState(false)
  const asked = useRef(false)
  const patch = (next: Partial<RuleDraft>) => setRule((current) => ({ ...current, ...next }))
  const steps = ruleSteps(rule)
  const words = rule.words.map((word) => word.trim()).filter(Boolean)

  const toggle = (step: RuleStep) => {
    setOpen(open === step ? null : step)
    setShown(step)
  }

  async function fill(description: string) {
    if (!description.trim() || filling) return
    setFilling(true)
    try {
      const data = await ask("/api/ai/parse-automation-intent", { description })
      setRule((current) => ({
        ...current,
        words: data.trigger_value ? (/^ALL(_COMMENTS)?$/.test(data.trigger_value) ? [] : String(data.trigger_value).split(",").map((word) => word.trim()).filter(Boolean)) : current.words,
        type: ["text", "card", "media"].includes(data.response_type) ? data.response_type : current.type,
        text: data.draft_response_content || current.text,
      }))
      toast.success(copy.filled)
    } catch (error) {
      toast.error(copy.fillFailed, { description: (error as Error).message })
    }
    setFilling(false)
  }

  useEffect(() => {
    if (!intent || asked.current) return
    asked.current = true
    void fill(intent)
    // Runs once, for the description that came in the page address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent])

  async function save() {
    const blank = hasBlank(rule)
    if (blank || missingStep(rule)) {
      setOpen("message")
      setShown("message")
      return void toast.error(blank ? copy.blank : rule.type === "media" ? copy.missingMedia : copy.missing)
    }
    setSaving(true)
    try {
      const body = rulePayload({ ...rule, name: rule.name.trim() || copy.autoName(words[0] || "") }, userId)
      await ask("/api/automations", isNew ? body : { ...body, id: source.id }, isNew ? "POST" : "PUT")
      toast.success(isNew ? copy.started : copy.saved)
      onSaved()
    } catch (error) {
      toast.error(copy.saveFailed, { description: (error as Error).message })
      setSaving(false)
    }
  }

  const preview = <RulePreview rule={rule} step={shown} username={username} />

  return (
    <div className={s.form}>
      <div className={s.story}>
        <form className={s.wish} onSubmit={(event) => { event.preventDefault(); void fill(wish) }}>
          <label htmlFor="rule-wish">{copy.describe}</label>
          <div><input id="rule-wish" value={wish} placeholder={copy.describePlaceholder} dir="auto" onChange={(event) => setWish(event.target.value)} /><button type="submit" className={f.button} disabled={!wish.trim() || filling}>{filling ? copy.thinking : copy.fill}</button></div>
        </form>

        <ol className={s.steps}>
          {steps.map((step) => {
            const [Icon, tone] = RULE_ICONS[step]
            const isOpen = open === step
            return (
              <li key={step} data-open={isOpen || undefined}>
                <button type="button" className={s.face} aria-expanded={isOpen} onClick={() => toggle(step)}>
                  <span className={f.tile} data-tone={tone}><Icon aria-hidden="true" /></span>
                  <span className={s.faceText}><b>{copy.steps[step]}</b><span dir="auto">{stepSummary(rule, step, copy)}</span></span>
                  <span className={s.edit}>{isOpen ? copy.done : copy.edit}<ChevronDown aria-hidden="true" /></span>
                </button>
                {isOpen && <div className={s.body}><StepBody step={step} rule={rule} patch={patch} copy={copy} automationId={isNew ? undefined : source.id} /></div>}
              </li>
            )
          })}
        </ol>

        {rule.platform === "telegram" && <TelegramTest content={missingStep(rule) || hasBlank(rule) ? null : rulePayload(rule, userId).content} />}

        <div className={s.save}>
          <button type="button" className={`${f.button} ${s.primary}`} disabled={saving} onClick={save}>{saving ? copy.saving : isNew ? copy.start : copy.save}</button>
          <button type="button" className={f.button} onClick={onCancel}>{copy.cancel}</button>
          {narrow && <button type="button" className={`${f.button} ${s.see}`} onClick={() => setPhone(true)}><Smartphone aria-hidden="true" />{copy.preview}</button>}
        </div>
      </div>
      {narrow ? (
        <Sheet open={phone} title={copy.seen} close={copy.done} onClose={() => setPhone(false)} full>
          <PreviewSteps steps={steps} shown={shown} onShow={setShown} copy={copy} />
          {preview}
        </Sheet>
      ) : (
        <aside className={s.phone} dir={rtl ? "rtl" : "ltr"}><h2>{copy.seen}</h2><p>{copy.seenHint}</p>{preview}</aside>
      )}
    </div>
  )
}

export function PreviewSteps({ steps, shown, onShow, copy }: { steps: RuleStep[]; shown: RuleStep; onShow: (step: RuleStep) => void; copy: RuleCopy }) {
  return (
    <div className={s.previewSteps}>
      {steps.filter((step) => step !== "more").map((step) => <button key={step} type="button" aria-pressed={shown === step} onClick={() => onShow(step)}>{copy.steps[step]}</button>)}
    </div>
  )
}

type Part = { rule: RuleDraft; patch: (next: Partial<RuleDraft>) => void; copy: RuleCopy; automationId?: string }

function StepBody({ step, ...part }: Part & { step: RuleStep }) {
  const { rule, patch, copy } = part
  if (step === "start") return <StartPart {...part} />
  if (step === "message") return <MessagePart {...part} />
  if (step === "reply") {
    return (
      <>
        <p className={f.hint}>{copy.twoPlaces[rule.platform === "instagram" ? "instagram" : "facebook"]}</p>
        <Check2 label={copy.replySwitch} checked={rule.publicReply} onChange={(publicReply) => patch({ publicReply, sendMessage: publicReply ? rule.sendMessage : true })} />
        {rule.publicReply && <Lines label={copy.replies} hint={copy.repliesHint} value={rule.publicReplies} onChange={(publicReplies) => patch({ publicReplies })} />}
      </>
    )
  }
  if (step === "follow") return <><Check2 label={copy.followSwitch} checked={rule.follow} onChange={(follow) => patch({ follow })} /><p className={f.hint}>{copy.followHint}</p></>
  if (step === "details") {
    return (
      <>
        <p className={f.hint}>{copy.detailsHint}</p>
        <Check2 label={copy.askName} checked={rule.askName} onChange={(askName) => patch({ askName })} />
        <Check2 label={copy.askPhone} checked={rule.askPhone} onChange={(askPhone) => patch({ askPhone })} />
        <Check2 label={copy.askEmail} checked={rule.askEmail} onChange={(askEmail) => patch({ askEmail })} />
      </>
    )
  }
  const waits = Object.keys(copy.delays).map(Number)
  return (
    <>
      <TextField label={copy.name} placeholder={copy.namePlaceholder} value={rule.name} onChange={(name) => patch({ name })} />
      {rule.platform !== "telegram" && rule.platform !== "webchat" && (
        <fieldset className={f.set}>
          <legend>{copy.delay}</legend>
          <div className={s.chips}>{(waits.includes(rule.delay) ? waits : [...waits, rule.delay]).map((seconds) => <button key={seconds} type="button" aria-pressed={rule.delay === seconds} onClick={() => patch({ delay: seconds })}>{copy.delays[seconds] || seconds}</button>)}</div>
        </fieldset>
      )}
      <Check2 label={copy.typing} checked={rule.typing} onChange={(typing) => patch({ typing })} />
    </>
  )
}

function StartPart({ rule, patch, copy, automationId }: Part) {
  const { copy: flow } = useFlowCopy()
  const [link, setLink] = useState("")
  const [finding, setFinding] = useState(false)
  const [byWords, setByWords] = useState(rule.words.length > 0 || automationId === undefined)
  const starts = startsOn(rule.platform)
  const story = rule.start === "story"

  async function findPost() {
    setFinding(true)
    try {
      const data = await ask(rule.platform !== "instagram" ? "/api/facebook/fetch-post" : "/api/instagram/fetch-post", { url: link.trim() })
      const post = data.post || data
      const id = String(post.external_post_id || post.id || "")
      if (!id) throw new Error("")
      patch({ post: { id, caption: post.caption, image: post.thumbnail_url || post.image_url } })
      setLink("")
    } catch (error) {
      toast.error(copy.notFound, { description: (error as Error).message })
    }
    setFinding(false)
  }

  return (
    <>
      <fieldset className={f.set}>
        <legend>{copy.where}</legend>
        <div className={s.chips}>
          {PLATFORMS.map((id) => (
            <button key={id} type="button" aria-pressed={rule.platform === id} onClick={() => patch({ platform: id, start: startsOn(id).includes(rule.start) ? rule.start : startsOn(id)[0], post: id === rule.platform ? rule.post : null })}><ChannelBadge channel={id} size="sm" />{copy.channels[id]}</button>
          ))}
        </div>
      </fieldset>
      {starts.length > 1 && (
        <fieldset className={f.set}>
          <legend>{copy.whatStarts}</legend>
          {starts.map((start) => {
            const Icon = START_ICONS[start]
            return (
              <label key={start} className={f.choice} data-on={rule.start === start || undefined}>
                <input type="radio" name="rule-start" checked={rule.start === start} onChange={() => patch({ start, sendMessage: start === "comment" ? rule.sendMessage : true })} />
                <Icon aria-hidden="true" /><span><b>{copy.starts[start][0]}</b><small>{copy.starts[start][1]}</small></span>
              </label>
            )
          })}
        </fieldset>
      )}
      {story && <fieldset className={f.set}><legend>{copy.whichStory}</legend><Segments label={copy.whichStory} value={rule.story} options={(Object.keys(copy.stories) as StoryKind[]).map((kind) => [kind, copy.stories[kind]])} onChange={(kind) => patch({ story: kind as StoryKind })} /></fieldset>}
      {!story && (
        <fieldset className={f.set}>
          <legend>{copy.whatWords}</legend>
          <Segments label={copy.whatWords} value={byWords ? "words" : "all"} options={[["words", copy.withWords], ["all", rule.start === "comment" ? copy.anyComment : copy.anyMessage]]} onChange={(value) => { setByWords(value === "words"); if (value === "all") patch({ words: [] }) }} />
        </fieldset>
      )}
      {(story ? rule.story !== "mention" : byWords) && (
        <div className={s.words}>
          <CommaField label={story && rule.story === "reaction" ? copy.emojis : copy.words} value={rule.words} onChange={(words) => patch({ words })} />
          <p className={f.hint}>{story ? (rule.story === "reaction" ? copy.emojisHint : copy.storyWordsHint) : copy.wordsHint}</p>
          {!story && rule.words.some((word) => word.trim()) && (
            <Suggest label={copy.moreWords} copy={copy} endpoint="/api/ai/keyword-suggestion" body={{ automationId, keywords: rule.words.join(", ") }} onUse={(text) => patch({ words: text.split(",").map((word) => word.trim()).filter(Boolean) })} />
          )}
        </div>
      )}
      {rule.start === "comment" && (
        <>
          <PostPicker channel={rule.platform} value={rule.post?.id || ""} copy={flow} onChange={(id, post) => patch({ post: id ? { id, caption: post?.caption, image: post?.thumbnail_url || post?.image_url || (post?.media_type === "VIDEO" ? undefined : post?.media_url) } : null })} />
          <div className={s.pair}><TextField ltr type="url" label={copy.link} placeholder="https://" value={link} onChange={setLink} /><button type="button" className={f.button} disabled={!link.trim() || finding} onClick={findPost}>{finding ? copy.thinking : copy.find}</button></div>
          {byWords && <Check2 label={copy.includeReplies} checked={rule.includeReplies} onChange={(includeReplies) => patch({ includeReplies })} />}
        </>
      )}
    </>
  )
}

function MessagePart({ rule, patch, copy, automationId }: Part) {
  const button = (id: string, next: Partial<ProButton>) => patch({ buttons: rule.buttons.map((item) => (item.id === id ? { ...item, ...next } : item)) })
  if (!rule.sendMessage) return <><Check2 label={copy.messageSwitch} checked={false} onChange={() => patch({ sendMessage: true })} /><p className={f.hint}>{copy.onlyPublic}</p></>
  return (
    <>
      {rule.start === "comment" && <Check2 label={copy.messageSwitch} checked onChange={() => patch({ sendMessage: false, publicReply: true })} />}
      {rule.start === "comment" && <p className={f.hint}>{copy.twoPlaces[rule.platform === "instagram" ? "instagram" : "facebook"]}</p>}
      <Segments label={copy.replyWith} value={rule.type} options={(["text", "card", "media"] as const).map((type) => [type, copy.kinds[type]])} onChange={(type) => patch({ type: type as RuleDraft["type"] })} />
      {rule.type === "text" && (
        <>
          <TextField area label={copy.replyWith} placeholder={copy.textPlaceholder} value={rule.text} onChange={(text) => patch({ text: text.slice(0, 1000) })} />
          {rule.text.trim() && <Suggest label={copy.otherWording} copy={copy} endpoint="/api/ai/copy-suggestion" body={{ automationId, text: rule.text }} onUse={(text) => patch({ text })} />}
        </>
      )}
      {rule.type === "media" && (
        <>
          <Segments label={copy.kinds.media} value={rule.mediaType} options={(["image", "video", "audio"] as const).map((type) => [type, copy.media[type]])} onChange={(type) => patch({ mediaType: type as RuleDraft["mediaType"] })} />
          <TextField ltr type="url" label={copy.mediaUrl} hint={copy.mediaHint} placeholder="https://" value={rule.mediaUrl} onChange={(mediaUrl) => patch({ mediaUrl })} />
          <TextField area label={copy.caption} value={rule.text} onChange={(text) => patch({ text: text.slice(0, 1000) })} />
        </>
      )}
      {rule.type === "card" && (
        <>
          <TextField label={copy.cardTitle} value={rule.cardTitle} onChange={(cardTitle) => patch({ cardTitle })} />
          <TextField label={copy.cardSubtitle} value={rule.cardSubtitle} onChange={(cardSubtitle) => patch({ cardSubtitle })} />
          <fieldset className={f.set}>
            <legend>{copy.buttons}</legend>
            {rule.buttons.map((item) => (
              <div key={item.id} className={f.answer}>
                <div className={f.answerTop}><TextField label={copy.buttonText} value={item.title} onChange={(title) => button(item.id, { title })} /><Remove label={copy.remove} onClick={() => patch({ buttons: rule.buttons.filter((other) => other.id !== item.id) })} /></div>
                <Segments label={copy.buttons} value={item.type} options={[["web_url", copy.opensLink], ["postback", copy.startsRule]]} onChange={(type) => button(item.id, { type: type as ProButton["type"] })} />
                {item.type === "web_url" ? <TextField ltr type="url" label={copy.buttonLink} placeholder="https://" value={item.url || ""} onChange={(url) => button(item.id, { url })} /> : <TextField label={copy.buttonWord} hint={copy.buttonWordHint} value={item.payload || ""} onChange={(payload) => button(item.id, { payload })} />}
              </div>
            ))}
            {rule.buttons.length < 3 && <Adder icon={<Link2 aria-hidden="true" />} label={copy.addButton} onClick={() => patch({ buttons: [...rule.buttons, { id: `new_${Date.now()}`, type: "web_url", title: "", url: "", payload: "" }] })} />}
          </fieldset>
        </>
      )}
      {rule.type !== "card" && (
        <fieldset className={f.set}>
          <legend>{copy.quick}</legend>
          <p className={f.hint}>{copy.quickHint}</p>
          {rule.quickReplies.map((reply) => (
            <div key={reply.id} className={f.answerTop}><TextField hideLabel label={copy.quick} value={reply.title} onChange={(title) => patch({ quickReplies: rule.quickReplies.map((other) => (other.id === reply.id ? { ...other, title: title.slice(0, 20) } : other)) })} /><Remove label={copy.remove} onClick={() => patch({ quickReplies: rule.quickReplies.filter((other) => other.id !== reply.id) })} /></div>
          ))}
          {rule.quickReplies.length < 4 && <Adder label={copy.addQuick} onClick={() => patch({ quickReplies: [...rule.quickReplies, { id: `new_${Date.now()}`, title: "" }] })} />}
        </fieldset>
      )}
      <fieldset className={f.set}>
        <legend>{copy.versions}</legend>
        <p className={f.hint}>{copy.versionsHint}</p>
        {rule.versions.map((version) => {
          const set = (next: Partial<typeof version>) => patch({ versions: rule.versions.map((other) => (other.id === version.id ? { ...other, ...next } : other)) })
          return (
            <div key={version.id} className={f.answer}>
              <div className={f.answerTop}><TextField area label={copy.replyWith} value={version.text} onChange={(text) => set({ text })} /><Remove label={copy.remove} onClick={() => patch({ versions: rule.versions.filter((other) => other.id !== version.id) })} /></div>
              <TextField ltr type="number" label={copy.share} value={String(version.weight)} onChange={(weight) => set({ weight: Math.min(99, Math.max(0, Number.parseInt(weight, 10) || 0)) })} />
            </div>
          )
        })}
        <Adder label={copy.addVersion} onClick={() => patch({ versions: [...rule.versions, { id: `new_${Date.now()}`, text: "", weight: 20 }] })} />
      </fieldset>
    </>
  )
}

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className={f.icon} aria-label={label} title={label} onClick={onClick}><X aria-hidden="true" /></button>
}

function Adder({ label, icon, onClick }: { label: string; icon?: ReactNode; onClick: () => void }) {
  return <div className={f.adders}><button type="button" onClick={onClick}>{icon || <Plus aria-hidden="true" />}{label}</button></div>
}

/** Suggestions from the AI. Nothing changes until one is used. */
function Suggest({ label, endpoint, body, onUse, copy }: { label: string; endpoint: string; body: unknown; onUse: (text: string) => void; copy: RuleCopy }) {
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState<Array<{ id?: string; text: string }>>([])
  async function load() {
    setBusy(true)
    try {
      const data = await ask(endpoint, body)
      const list = Array.isArray(data.suggestions) ? data.suggestions : data.suggestion ? [data.suggestion] : []
      if (!list.length) throw new Error("")
      setFound(list)
    } catch (error) {
      toast.error(copy.noSuggestion, { description: (error as Error).message })
    }
    setBusy(false)
  }
  return (
    <div className={s.suggest}>
      <button type="button" className={f.button} disabled={busy} onClick={load}><Sparkles aria-hidden="true" />{busy ? copy.thinking : label}</button>
      {found.map((item, index) => (
        <div key={item.id || index}>
          <p dir="auto">{item.text}</p>
          <button type="button" className={f.button} onClick={() => { onUse(item.text); setFound([]); if (item.id) void ask(endpoint, { suggestionId: item.id, accepted: true }, "PATCH").catch(() => undefined) }}>{copy.use}</button>
        </div>
      ))}
    </div>
  )
}
