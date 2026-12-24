"use client"

import { useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { Plus, RotateCcw, SendHorizontal } from "lucide-react"
import { Phone, PhoneChat, type PhoneItem } from "@/components/phone/Phone"
import { TeachDialog } from "@/components/ai-agent/TeachDialog"
import { fetcher } from "@/lib/fetcher"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import s from "./assistant.module.css"

interface Turn { role: "user" | "assistant" | "note"; content: string; source?: string; asked?: string }

const en = {
  title: "Ask it like a customer", hint: "A test. Nothing is sent to anyone.", again: "Start over", phone: "Phone showing a test chat with your assistant",
  name: "Your shop", auto: "AI assistant", write: "Write a question…", send: "Send", empty: "Write a question a customer might ask, or tap one below.",
  from: "From", teach: "Teach it this answer", failed: "The assistant did not answer. Try again.", off: "The assistant is turned off. Turn it on to test it.",
  starters: ["How much is it?", "Do you deliver?", "How do I order?"],
}
const ar: typeof en = {
  title: "اسأله كأنك زبون", hint: "دي تجربة، ومفيش حاجة بتتبعت لحد.", again: "من الأول", phone: "موبايل عليه محادثة تجريبية مع المساعد",
  name: "المحل بتاعك", auto: "مساعد الـ AI", write: "اكتب سؤال…", send: "ابعت", empty: "اكتب سؤال ممكن زبون يسأله، أو دوس على سؤال من تحت.",
  from: "من", teach: "علّمه إجابة السؤال ده", failed: "المساعد مردش. جرّب تاني.", off: "المساعد مقفول. شغّله عشان تجربه.",
  starters: ["بكام؟", "فيه توصيل؟", "أطلب إزاي؟"],
}

/** Asks the real assistant, with the shop's own information, and shows the answer the way a customer would see it. */
export function AgentTest({ framed }: { framed: boolean }) {
  const { language } = useLanguage()
  const t = language === "ar" ? ar : en
  const { data, mutate } = useSWR<{ sources?: Array<{ id: string; title?: string; kind?: string }> }>("/api/ai-agent/knowledge", fetcher)
  const [turns, setTurns] = useState<Turn[]>([])
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)
  const [teaching, setTeaching] = useState<string | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const run = useRef(0)

  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight
  }, [turns, busy])

  const known = (data?.sources || []).filter((source) => source.kind === "faq" && source.title).map((source) => source.title as string)
  const starters = known.length ? known.slice(0, 3) : t.starters

  const ask = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    const mine = ++run.current
    const history = turns.filter((turn) => turn.role !== "note").map(({ role, content }) => ({ role, content }))
    setDraft("")
    setTurns((current) => [...current, { role: "user", content: question }])
    setBusy(true)
    const answer: Turn = await fetch("/api/ai-agent/playground", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: question, history }),
    })
      .then(async (response): Promise<Turn> => {
        const json = await response.json().catch(() => ({}))
        if (response.status === 409) return { role: "note", content: t.off }
        if (!response.ok || !json.reply) return { role: "note", content: t.failed, asked: json.handoff ? question : undefined }
        const id = json.sources?.[0]?.id
        return { role: "assistant", content: json.reply, source: data?.sources?.find((source) => source.id === id)?.title, asked: json.handoff ? question : undefined }
      })
      .catch((): Turn => ({ role: "note", content: t.failed }))
    // "Start over" while an answer was on its way: that answer belongs to the old chat.
    if (mine !== run.current) return
    setTurns((current) => [...current, answer])
    setBusy(false)
  }

  const items: PhoneItem[] = turns.length
    ? turns.flatMap((turn, index): PhoneItem[] => [
        { id: `${index}`, from: turn.role === "user" ? "customer" : turn.role === "note" ? "note" : "shop", text: turn.content },
        ...(turn.source ? [{ id: `${index}s`, from: "note" as const, text: `${t.from}: ${turn.source}` }] : []),
      ])
    : [{ id: "empty", from: "note", text: t.empty }]
  const last = turns[turns.length - 1]

  const chat = (
    <PhoneChat
      name={t.name}
      channel="instagram"
      subtitle={t.auto}
      items={items}
      typing={busy}
      placeholder={t.write}
      bodyRef={body}
      footer={
        <>
          {last?.asked && <button type="button" className={s.teach} onClick={() => setTeaching(last.asked || null)}><Plus aria-hidden="true" />{t.teach}</button>}
          <form className={s.say} onSubmit={(event) => { event.preventDefault(); void ask(draft) }}>
            <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t.write} aria-label={t.write} dir="auto" enterKeyHint="send" />
            <button type="submit" aria-label={t.send} disabled={busy || !draft.trim()}><SendHorizontal aria-hidden="true" /></button>
          </form>
        </>
      }
    />
  )

  return (
    <section className={framed ? s.test : s.testFull} aria-label={t.title}>
      <div className={s.testHead}>
        <div>{framed && <h2>{t.title}</h2>}<p>{t.hint}</p></div>
        <button type="button" className={s.button} disabled={!turns.length} onClick={() => { run.current++; setBusy(false); setTurns([]) }}><RotateCcw aria-hidden="true" />{t.again}</button>
      </div>
      {framed ? <Phone label={t.phone} finish="orange" className={s.phone}>{chat}</Phone> : <div className={s.bare} data-keep-dark>{chat}</div>}
      <div className={s.starters}>
        {starters.map((question) => <button key={question} type="button" dir="auto" disabled={busy} onClick={() => void ask(question)}>{question}</button>)}
      </div>
      <TeachDialog question={teaching} onClose={() => setTeaching(null)} onSaved={() => { void mutate(); setTurns((current) => current.map((turn) => ({ ...turn, asked: undefined }))) }} />
    </section>
  )
}
