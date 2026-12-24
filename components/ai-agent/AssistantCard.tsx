"use client"

import { useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Switch } from "@/components/ui/switch"
import { fetcher } from "@/lib/fetcher"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import s from "./assistant.module.css"

interface Settings { enabled: boolean; personaName: string; persona: string; tone: string }

const en = {
  answers: "It answers customers by itself", on: "On", off: "Off. Messages wait for you.", turn: "Assistant answers customers",
  tone: "How it talks", name: "Its name", about: "What should it know about your shop?", aboutHint: "What you sell, who you sell to, and when to hand the chat to you.",
  save: "Save", saved: "Saved", failed: "Could not save. Try again.", load: "The assistant's settings did not load.", retry: "Retry",
  tones: [["friendly", "Friendly", "“Hi Nour! It's in stock, for 850.”"], ["professional", "Formal", "“Good evening. The price is 850.”"], ["concise", "Short", "“850, in stock.”"]],
}
const ar: typeof en = {
  answers: "بيرد على الزباين لوحده", on: "شغال", off: "مقفول، والرسايل مستنياك.", turn: "المساعد يرد على الزباين",
  tone: "أسلوب الكلام", name: "اسمه", about: "يعرف إيه عن المحل؟", aboutHint: "بتبيع إيه، ولمين، وإمتى يسيب المحادثة ليك.",
  save: "احفظ", saved: "اتحفظ", failed: "متحفظش. جرّب تاني.", load: "إعدادات المساعد مفتحتش.", retry: "جرّب تاني",
  tones: [["friendly", "ودود", "«أهلًا يا نور! متاح وبـ 850»"], ["professional", "رسمي", "«أهلًا بحضرتك، السعر 850»"], ["concise", "مختصر", "«850، متاح»"]],
}

/** The assistant itself: on or off, how it talks, and who it speaks for. */
export function AssistantCard() {
  const { language } = useLanguage()
  const t = language === "ar" ? ar : en
  const { data, error, mutate } = useSWR<{ settings?: Settings }>("/api/ai-agent/settings", fetcher)
  const [draft, setDraft] = useState<Partial<Settings>>({})
  const [saving, setSaving] = useState(false)
  const saved = data?.settings

  if (error) return <div className={s.card}><p>{t.load}</p><button type="button" className={s.button} onClick={() => mutate()}>{t.retry}</button></div>
  if (!saved) return <div className={s.card} aria-busy="true"><div className={s.wait} /></div>

  const save = async (change: Partial<Settings>) => {
    setSaving(true)
    try {
      const response = await fetch("/api/ai-agent/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(json.error)
      await mutate({ settings: json.settings }, { revalidate: false })
      setDraft((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))))
      toast.success(t.saved)
    } catch {
      toast.error(t.failed)
    } finally {
      setSaving(false)
    }
  }
  const name = draft.personaName ?? saved.personaName
  const persona = draft.persona ?? saved.persona
  const changed = name !== saved.personaName || persona !== saved.persona

  return (
    <>
      <div className={s.card} data-row>
        <div><h2>{t.answers}</h2><p>{saved.enabled ? t.on : t.off}</p></div>
        <Switch checked={saved.enabled} disabled={saving} aria-label={t.turn} onCheckedChange={(enabled) => void save({ enabled })} />
      </div>
      <div className={s.card}>
        <h2>{t.tone}</h2>
        <div className={s.tones} role="group" aria-label={t.tone}>
          {t.tones.map(([id, label, example]) => (
            <button key={id} type="button" aria-pressed={saved.tone === id} disabled={saving} onClick={() => saved.tone !== id && void save({ tone: id })}><b>{label}</b><span>{example}</span></button>
          ))}
        </div>
      </div>
      <form className={s.card} onSubmit={(event) => { event.preventDefault(); void save({ personaName: name.trim(), persona: persona.trim() }) }}>
        <label className={s.field}>{t.name}<input value={name} maxLength={80} dir="auto" required onChange={(event) => setDraft((current) => ({ ...current, personaName: event.target.value }))} /></label>
        <label className={s.field}>{t.about}<small>{t.aboutHint}</small><textarea rows={4} value={persona} maxLength={2000} dir="auto" onChange={(event) => setDraft((current) => ({ ...current, persona: event.target.value }))} /></label>
        <button type="submit" className={`${s.button} ${s.primary}`} disabled={saving || !changed || !name.trim()}>{t.save}</button>
      </form>
    </>
  )
}
