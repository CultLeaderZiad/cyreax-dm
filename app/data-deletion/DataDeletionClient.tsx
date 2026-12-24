"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Header } from "@/components/layout/Header"
import { Footer } from "@/components/layout/Footer"
import { FrontBackground } from "@/components/layout/FrontBackground"
import { BRAND } from "@/lib/brand"
import { useTr } from "@/lib/i18n/useTr"

export default function DataDeletionClient() {
  const { tr, trf } = useTr()
  const params = useSearchParams()
  const initial = params.get("code") || ""
  const [code, setCode] = useState(initial)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    if (!initial) return
    let cancelled = false
    fetch(`/api/data-deletion/status?code=${encodeURIComponent(initial)}`)
      .then((response) => response.json())
      .then((json) => {
        if (!cancelled) setStatus(json.status || "unknown")
      })
      .catch(() => {
        if (!cancelled) setStatus("unavailable")
      })
    return () => {
      cancelled = true
    }
  }, [initial])

  async function lookup(event: React.FormEvent) {
    event.preventDefault()
    const response = await fetch(`/api/data-deletion/status?code=${encodeURIComponent(code.trim())}`)
    const json = await response.json().catch(() => ({ status: "unavailable" }))
    setStatus(json.status || "unknown")
  }

  return (
    <main className="min-h-screen text-white selection:bg-[#e5a93c] selection:text-black relative">
      <FrontBackground />
      <Header activeHref="/data-deletion" />
      <div className="max-w-3xl mx-auto px-4 py-24 sm:py-32 relative z-10 space-y-6 text-neutral-300">
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-tight">{tr("Data deletion")}</h1>
        <p>{tr("Last updated: September 30, 2026")}</p>
        <p>
          {trf("{name} stores the Instagram, Facebook, and Telegram connection you authorize, plus the conversations and contacts that connection receives. You can disconnect a channel in the dashboard. Meta can also call our deletion callback when you remove {name} from your Facebook settings.", { name: BRAND.name })}
        </p>
        <section className="space-y-2">
          <h2 className="text-2xl font-bold text-white">{trf("Remove {name} from Meta", { name: BRAND.name })}</h2>
          <ol className="list-decimal ps-6 space-y-2">
            <li>{tr("Open Facebook Settings, then Apps and websites.")}</li>
            <li>{trf("Select {name} and choose Remove.", { name: BRAND.name })}</li>
            <li>{tr("Meta sends a signed request to")} <code className="text-white">/api/meta/data-deletion</code>.</li>
            <li>{tr("We revoke the stored tokens, delete conversations and contacts for that Meta user, and return a confirmation code.")}</li>
            <li>{trf("Your {name} login email stays so you can still open the account and export billing records.", { name: BRAND.name })}</li>
          </ol>
        </section>
        <section className="space-y-2">
          <h2 className="text-2xl font-bold text-white">{tr("Check a confirmation code")}</h2>
          <form onSubmit={lookup} className="flex flex-col sm:flex-row gap-2">
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="hx_…"
              className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-white"
            />
            <button type="submit" className="rounded-xl bg-white text-black text-sm font-medium px-4 py-2">{tr("Look up")}</button>
          </form>
          {status && <p className="text-sm text-white">{tr("Status:")} {status === "completed" ? tr("Completed") : status === "unavailable" ? tr("Temporarily unavailable. Try again shortly.") : status === "unknown" ? tr("Unknown code") : tr("Pending")}</p>}
        </section>
        <p>
          {trf("To delete a {name} account that was never connected to Meta, email the address on your billing receipt and include the account email. We delete the workspace data after we confirm you own it.", { name: BRAND.name })}
        </p>
      </div>
      <Footer />
    </main>
  )
}
