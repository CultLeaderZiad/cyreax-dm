"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { Check, ExternalLink, LoaderCircle, Send, TriangleAlert, Wrench } from "lucide-react"
import { fetcher } from "@/lib/fetcher"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import type { TelegramProblem, TelegramStatus } from "@/lib/telegram-test"
import f from "@/components/flows/flow.module.css"
import s from "./telegram.module.css"

const en = {
  title: "Test your bot",
  checking: "Checking the bot…",
  token: (bot: string) => `The token works: @${bot}`,
  arrives: "Messages from the bot reach us",
  chat: "Your own chat with the bot",
  open: "Open the bot and press Start",
  waiting: "Waiting for you to press Start in Telegram…",
  ready: "Everything works. The bot answered you in Telegram.",
  send: "Send this reply to me on Telegram",
  sendHello: "Send me a test message",
  sending: "Sending…",
  sent: "Sent. Look at your chat with the bot.",
  needText: "Write the reply first, then send it.",
  live: "To try the word itself, save, then write it to the bot as a customer would.",
  repair: "Fix the connection",
  repairing: "Fixing…",
  failed: "That did not work. Try again.",
  hello: "This is a test message from your bot.",
  problems: {
    not_connected: "No Telegram bot is connected yet. Paste its token in Channels first.",
    token_rejected: "Telegram refused the token. Copy it again from @BotFather and connect the bot again.",
    wrong_webhook: "Telegram is not sending this bot’s messages here. Press Fix the connection.",
    delivery_error: "Telegram could not deliver the last messages to us. Press Fix the connection, then test again.",
    plan_expired: "The bot is connected, but automatic replies are off because your plan has ended.",
    unreachable: "We could not reach Telegram. Wait a minute and try again.",
  } as Record<TelegramProblem, string>,
}

const ar: typeof en = {
  title: "جرّب البوت",
  checking: "بنتأكد من البوت…",
  token: (bot) => `التوكن شغال: @${bot}`,
  arrives: "رسايل البوت بتوصلنا",
  chat: "شاتك إنت مع البوت",
  open: "افتح البوت ودوس Start",
  waiting: "مستنيينك تدوس Start في تليجرام…",
  ready: "كله شغال. البوت رد عليك في تليجرام.",
  send: "ابعتلي الرد ده على تليجرام",
  sendHello: "ابعتلي رسالة تجربة",
  sending: "بيتبعت…",
  sent: "اتبعت. بص على شاتك مع البوت.",
  needText: "اكتب الرد الأول، وبعدها ابعته.",
  live: "عشان تجرّب الكلمة نفسها، احفظ، وبعدها اكتبها للبوت كأنك الزبون.",
  repair: "صلّح الربط",
  repairing: "بيتصلّح…",
  failed: "محصلش. جرّب تاني.",
  hello: "دي رسالة تجربة من البوت بتاعك.",
  problems: {
    not_connected: "لسه مفيش بوت تليجرام مربوط. حط التوكن بتاعه في القنوات الأول.",
    token_rejected: "تليجرام رفض التوكن. انسخه تاني من @BotFather واربط البوت من جديد.",
    wrong_webhook: "تليجرام مش بيبعت رسايل البوت لينا. دوس «صلّح الربط».",
    delivery_error: "تليجرام مقدرش يوصّلنا آخر رسايل. دوس «صلّح الربط» وجرّب تاني.",
    plan_expired: "البوت مربوط، بس الردود الأوتوماتيك واقفة لأن اشتراكك خلص.",
    unreachable: "مقدرناش نوصل لتليجرام. استنى دقيقة وجرّب تاني.",
  },
}

const call = async (body: unknown) => {
  const response = await fetch("/api/telegram/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.detail || "")
  return data
}

/**
 * Checks the connected bot for real, then sends to the owner's own chat.
 * `content` is the draft reply of an automation; null means it is still empty.
 */
export function TelegramTest({ content }: { content?: Record<string, unknown> | null }) {
  const { language } = useLanguage()
  const t = language === "ar" ? ar : en
  const [link, setLink] = useState("")
  const [opened, setOpened] = useState(false)
  const [busy, setBusy] = useState<"send" | "repair" | null>(null)
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const { data: status, error, mutate } = useSWR<TelegramStatus>("/api/telegram/test", fetcher, {
    refreshInterval: (latest) => (opened && latest && !latest.chatReady ? 2500 : 0),
  })
  const working = Boolean(status && (!status.problem || status.problem === "plan_expired"))
  const needsLink = working && !status?.chatReady

  useEffect(() => {
    if (!needsLink) return
    let current = true
    call({ action: "link" }).then((data) => { if (current) setLink(data.link) }, () => { if (current) setNote({ text: t.failed, bad: true }) })
    return () => { current = false }
  }, [needsLink, t])

  async function run(action: "send" | "repair") {
    if (action === "send" && content === null) return setNote({ text: t.needText, bad: true })
    setBusy(action)
    setNote(null)
    try {
      await call(action === "send" ? { action, content: content || { message: t.hello } } : { action })
      if (action === "send") setNote({ text: t.sent })
      await mutate()
    } catch (reason) {
      setNote({ text: `${t.failed} ${(reason as Error).message}`.trim(), bad: true })
    } finally {
      setBusy(null)
    }
  }

  if (!status && !error) return <div className={s.box} role="status"><p className={s.line}><LoaderCircle className={s.spin} aria-hidden="true" />{t.checking}</p></div>
  const problem: TelegramProblem | null = status ? status.problem : "unreachable"
  const canRepair = problem === "wrong_webhook" || problem === "delivery_error"
  return (
    <section className={s.box} aria-label={t.title}>
      <h3>{t.title}</h3>
      {status?.bot && problem !== "token_rejected" && problem !== "unreachable" && (
        <ul>
          <li className={s.line}><Check className={s.ok} aria-hidden="true" /><bdi>{t.token(status.bot)}</bdi></li>
          {working && <li className={s.line}><Check className={s.ok} aria-hidden="true" />{t.arrives}</li>}
          {working && status.chatReady && <li className={s.line}><Check className={s.ok} aria-hidden="true" />{t.chat}</li>}
        </ul>
      )}
      {problem && <p className={`${s.line} ${s.bad}`} role="alert"><TriangleAlert aria-hidden="true" />{t.problems[problem]}</p>}
      {status?.detail && <p className={s.detail} dir="ltr">{status.detail}</p>}
      {canRepair && <button type="button" className={f.button} disabled={busy !== null} onClick={() => run("repair")}><Wrench aria-hidden="true" />{busy === "repair" ? t.repairing : t.repair}</button>}
      {needsLink && link && <a className={`${f.button} ${s.primary}`} href={link} target="_blank" rel="noreferrer" onClick={() => setOpened(true)}><ExternalLink aria-hidden="true" />{t.open}</a>}
      {needsLink && opened && <p className={s.line} role="status"><LoaderCircle className={s.spin} aria-hidden="true" />{t.waiting}</p>}
      {working && status?.chatReady && (
        <>
          {opened && !note && <p className={s.line} role="status">{t.ready}</p>}
          <button type="button" className={f.button} disabled={busy !== null} onClick={() => run("send")}><Send aria-hidden="true" />{busy === "send" ? t.sending : content === undefined ? t.sendHello : t.send}</button>
          {content !== undefined && <p className={s.detail}>{t.live}</p>}
        </>
      )}
      {note && <p className={note.bad ? s.bad : s.good} role="status">{note.text}</p>}
    </section>
  )
}
