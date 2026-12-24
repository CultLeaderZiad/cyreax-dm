"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { RotateCcw, SendHorizontal } from "lucide-react"
import { Phone, PhoneChat, type PhoneItem } from "@/components/phone/Phone"
import { readAnswers } from "@/lib/flows/answers"
import { movesTo, playFlow, type PreviewMove } from "@/lib/flows/preview"
import type { FlowGraph } from "@/lib/flows/types"
import { stepText, useFlowCopy, waitText, type FlowCopy } from "./copy"
import s from "./flow.module.css"

/** The conversation as the customer sees it. Buttons work and typed words are matched the way the engine matches them. */
export function FlowPreview({ graph, channel, selected, framed }: { graph: FlowGraph; channel: string; selected: string | null; framed: boolean }) {
  const { copy } = useFlowCopy()
  const [moves, setMoves] = useState<PreviewMove[]>([])
  const [draft, setDraft] = useState("")
  const [opened, setOpened] = useState<string | null>(null)
  const body = useRef<HTMLDivElement>(null)

  // Opening another step brings the conversation to that step.
  if (selected && selected !== opened) {
    setOpened(selected)
    setMoves(movesTo(graph, selected))
  }

  const items = useMemo(() => toItems(graph, moves, selected, copy), [graph, moves, selected, copy])

  useEffect(() => {
    const box = body.current
    if (box) box.scrollTop = box.scrollHeight
  }, [moves])

  const chat = (
    <PhoneChat
      name={copy.shopName}
      channel={channel}
      subtitle={copy.automatic}
      items={items}
      placeholder={copy.write}
      bodyRef={body}
      onPick={(itemId, optionId) => {
        const index = Number(itemId.split(":")[1])
        setMoves((current) => [...current.slice(0, index), { tap: optionId }])
      }}
      footer={
        <form
          className={s.say}
          onSubmit={(event) => {
            event.preventDefault()
            if (!draft.trim()) return
            setMoves((current) => [...current, { type: draft.trim() }])
            setDraft("")
          }}
        >
          <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={copy.write} aria-label={copy.write} dir="auto" enterKeyHint="send" />
          <button type="submit" aria-label={copy.send} disabled={!draft.trim()}><SendHorizontal aria-hidden="true" /></button>
        </form>
      }
    />
  )

  return (
    <div className={framed ? s.preview : s.previewFull}>
      <div className={s.previewHead}>
        <div>
          <h2>{framed ? copy.seen : copy.youAreCustomer}</h2>
          <p>{copy.nothingSent}</p>
        </div>
        <button type="button" className={s.button} onClick={() => setMoves([])}><RotateCcw aria-hidden="true" />{copy.startOver}</button>
      </div>
      {framed ? <Phone label={copy.phoneLabel}>{chat}</Phone> : <div className={s.bare} data-keep-dark>{chat}</div>}
    </div>
  )
}

function toItems(graph: FlowGraph, moves: PreviewMove[], selected: string | null, copy: FlowCopy): PhoneItem[] {
  let turn = 0
  return playFlow(graph, moves).map((line, index): PhoneItem => {
    const active = line.nodeId === selected
    const id = `${index}`
    if (line.kind === "start") {
      const { type } = line.trigger
      if (type === "keyword_dm" || type === "ice_breaker" || type === "website_visitor") {
        return { id, from: "customer", text: line.word || copy.anyMessage, active, soft: !line.word }
      }
      return { id, from: "note", text: `${copy.starts[type].name}${line.word ? `: “${line.word}”` : ""}`, active }
    }
    if (line.kind === "customer") return { id, from: "customer", text: line.text }
    if (line.kind === "stopped") {
      const text = line.reason === "end" ? copy.flowEnds : line.reason === "unmatched" ? copy.noMatch : copy.noReplyYet(line.label || "")
      return { id, from: "note", text }
    }
    const { node } = line
    const { data } = node
    if (line.waiting) turn += 1
    const optionId = `${index}:${turn - 1}`
    const text = stepText(node, copy)
    if (node.type === "send_message") {
      const media = (data.media as { url?: string } | null | undefined)?.url
      const show = (list: unknown) => readAnswers(list).filter((answer) => !answer.typedOnly)
      return {
        id: optionId,
        from: "shop",
        text: text || (media ? undefined : copy.emptyMessage),
        soft: !text && !media,
        image: media && /^https:\/\//i.test(media) ? media : undefined,
        buttons: [...show(data.buttons), ...show(data.quickReplies)].map((answer) => ({ id: answer.payload, title: answer.title, url: answer.url })),
        picked: line.picked,
        active,
      }
    }
    if (node.type === "condition") return { id: optionId, from: "shop", soft: true, text: copy.checks(text), chips: [{ id: "yes", title: copy.yes }, { id: "no", title: copy.no }], picked: line.picked, active }
    if (node.type === "ai_agent") return { id, from: "shop", soft: true, text: copy.aiAnswers, active }
    if (node.type === "product_card") return { id, from: "shop", soft: true, text: [String(data.text || ""), copy.productsHere].filter(Boolean).join("\n"), active }
    if (node.type === "capture_order") return { id, from: "shop", soft: true, text: copy.orderHere, active }
    if (node.type === "public_reply") return { id, from: "note", text: copy.publicReplySeen(text || "…"), active }
    if (node.type === "smart_delay") return { id, from: "note", text: copy.waits(waitText(Number(data.delayMs || 0), copy)), active }
    if (node.type === "handoff") return { id, from: "note", text: copy.handedOver, active }
    return { id, from: "note", text: `${copy.kinds[node.type].name}${text ? `: ${text}` : ""}`, active }
  })
}
