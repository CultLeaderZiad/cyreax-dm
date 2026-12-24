"use client"

import { useEffect, useRef } from "react"
import { Heart, MessageCircle, Send } from "lucide-react"
import { Phone, PhoneChat, type PhoneItem } from "@/components/phone/Phone"
import { botText, followSubtitle, publicReplies } from "@/lib/bot-copy"
import type { RuleDraft, RuleStep } from "./rule"
import { useRuleCopy } from "./rule-copy"
import s from "./rule.module.css"

/** The rule as the customer meets it: the post with its comments, then the private chat. */
export function RulePreview({ rule, step, username }: { rule: RuleDraft; step: RuleStep; username?: string | null }) {
  const { copy, rtl } = useRuleCopy()
  const body = useRef<HTMLDivElement>(null)
  const language = rtl ? "ar" : "en"
  const name = username || copy.shop
  const word = rule.words.find((item) => item.trim())
  const onPost = rule.start === "comment" && (step === "start" || step === "reply" || !rule.sendMessage)

  useEffect(() => {
    const box = body.current
    const target = box?.querySelector<HTMLElement>("[data-active]")
    if (box) box.scrollTop = target ? target.offsetTop - 80 : box.scrollHeight
  }, [step, onPost])

  if (onPost) {
    const answer = rule.publicReplies.find((line) => line.trim()) || publicReplies(language)[1]
    return (
      <Phone label={copy.seen}>
        <div className={s.post}>
          <div className={s.postHead}><i>{name[0]?.toUpperCase()}</i><b dir="auto">{name}</b></div>
          <div className={s.postMedia}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {rule.post?.image ? <img src={rule.post.image} alt="" /> : <span dir="auto">{rule.post ? rule.post.caption || copy.post : copy.anyPost}</span>}
          </div>
          <div className={s.postIcons} aria-hidden="true"><Heart /><MessageCircle /><Send /></div>
          <p className={s.postTitle}>{copy.comments}</p>
          <div className={s.comment} data-active={step === "start" || undefined}>
            <i /><p><b>{copy.customer}</b><span dir="auto">{word || copy.anyWord}</span></p>
          </div>
          {rule.publicReply && (
            <div className={`${s.comment} ${s.answer}`} data-active={step === "reply" || undefined}>
              <i>{name[0]?.toUpperCase()}</i><p><b dir="auto">{name}</b><span dir="auto">{answer}</span></p>
            </div>
          )}
          {!rule.sendMessage && step !== "start" && step !== "reply" && <p className={s.postNote}>{copy.onlyPublic}</p>}
        </div>
      </Phone>
    )
  }

  const items: PhoneItem[] = []
  if (rule.start === "dm") items.push({ id: "start", from: "customer", text: word || copy.anyText, soft: !word, active: step === "start" })
  else items.push({ id: "start", from: "note", text: rule.start === "story" ? copy.storyNote[rule.story] : `${copy.commentNote}${word ? `: “${word}”` : ""}`, active: step === "start" })
  if (rule.start === "story" && rule.story !== "mention" && word) items.push({ id: "word", from: "customer", text: word })
  if (rule.follow && rule.platform === "instagram") {
    items.push({ id: "follow", from: "shop", card: { title: botText(language, "contentLocked"), subtitle: followSubtitle(language, username || (rtl ? "صفحتك" : "yourpage")) }, buttons: [{ id: "f", title: botText(language, "follow") }, { id: "d", title: botText(language, "followed") }], picked: "d", active: step === "follow" })
  }
  for (const [on, key] of [[rule.askName, "leadName"], [rule.askPhone, "leadPhone"], [rule.askEmail, "leadEmail"]] as const) {
    if (!on) continue
    items.push({ id: key, from: "shop", text: botText(language, key), active: step === "details" }, { id: `${key}-a`, from: "customer", text: copy.theirAnswer, soft: true })
  }
  const active = step === "message"
  const chips = rule.quickReplies.filter((reply) => reply.title.trim()).map((reply) => ({ id: reply.id, title: reply.title }))
  if (rule.type === "card") {
    items.push({ id: "message", from: "shop", card: { title: rule.cardTitle || copy.emptyMessage, subtitle: rule.cardSubtitle, image: /^https:\/\//i.test(rule.cardImage) ? rule.cardImage : undefined }, buttons: rule.buttons.filter((button) => button.title.trim()).map((button) => ({ id: button.id, title: button.title })), active })
  } else {
    if (rule.type === "media") {
      const image = rule.mediaType === "image" && /^https:\/\/\S+/i.test(rule.mediaUrl)
      items.push({ id: "media", from: "shop", image: image ? rule.mediaUrl.trim() : undefined, text: image ? undefined : rule.mediaType === "image" ? copy.photo : copy[rule.mediaType], soft: !image, active })
    }
    if (rule.type === "text" || rule.text.trim()) items.push({ id: "message", from: "shop", text: rule.text || copy.emptyMessage, soft: !rule.text, chips, active })
    else if (chips.length) items.push({ id: "chips", from: "shop", chips })
  }
  return (
    <Phone label={copy.seen}>
      <PhoneChat name={name} channel={rule.platform} subtitle={copy.automatic} items={items} placeholder={copy.write} bodyRef={body} />
    </Phone>
  )
}
