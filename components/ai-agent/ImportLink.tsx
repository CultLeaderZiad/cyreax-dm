"use client"

import { useState } from "react"
import { toast } from "sonner"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import s from "./assistant.module.css"

/** Reads one public page (questions, delivery, returns) into what the assistant knows. */
export function ImportLink({ onAdded }: { onAdded: () => void }) {
  const ar = useLanguage().language === "ar"
  const [url, setUrl] = useState("")
  const [busy, setBusy] = useState(false)
  const add = async () => {
    setBusy(true)
    try {
      const response = await fetch("/api/ai-agent/import-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url.trim() }) })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(json.error)
      setUrl("")
      toast.success(ar ? "الصفحة اتضافت" : "The page was added")
      onAdded()
    } catch (error) {
      toast.error((!ar && error instanceof Error && error.message) || (ar ? "مقدرناش نقرا الصفحة. اتأكد من اللينك." : "We could not read that page. Check the link."))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className={s.card} onSubmit={(event) => { event.preventDefault(); void add() }}>
      <label className={s.field}>
        {ar ? "ضيف معلومات من لينك" : "Add information from a link"}
        <small>{ar ? "صفحة الأسئلة أو الشحن أو الاسترجاع على موقعك." : "The questions, delivery or returns page on your website."}</small>
        <input type="url" dir="ltr" required value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" />
      </label>
      <button type="submit" className={s.button} disabled={busy || !url.trim()}>{busy ? (ar ? "بيتقرا…" : "Reading…") : ar ? "ضيف" : "Add"}</button>
    </form>
  )
}
