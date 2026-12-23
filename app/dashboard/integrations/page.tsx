"use client"

import { useState } from "react"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"
import { PageHeader } from "@/components/ui/PageHeader"

export default function IntegrationsPage() {
  const { tr, trf } = useTr()
  const hooks = useSWR("/api/integrations/webhooks", fetcher)
  const keys = useSWR("/api/integrations/keys", fetcher)
  const [url, setUrl] = useState("")
  const [secret, setSecret] = useState("")
  const [token, setToken] = useState("")
  const [sheet, setSheet] = useState("")
  const [sheetToken, setSheetToken] = useState("")
  const [hubspot, setHubspot] = useState("")
  const [paymobKey, setPaymobKey] = useState("")
  const [paymobHmac, setPaymobHmac] = useState("")
  const [integrationId, setIntegrationId] = useState("")
  const [iframeId, setIframeId] = useState("")
  const [stripeKey, setStripeKey] = useState("")
  const [stripeWebhook, setStripeWebhook] = useState("")
  const [note, setNote] = useState("")

  async function addHook() {
    const response = await fetch("/api/integrations/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, events: ["contact.created", "lead.qualified", "order.created", "order.updated", "tag.added"] }),
    })
    const json = await response.json()
    setSecret(response.ok ? json.secret : "")
    setNote(response.ok ? tr("Webhook saved. Copy the secret now.") : json.error || tr("Failed"))
    hooks.mutate()
  }

  async function addKey() {
    const response = await fetch("/api/integrations/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "n8n" }) })
    const json = await response.json()
    setToken(response.ok ? json.token : "")
    setNote(response.ok ? tr("API key created. Copy it now.") : json.error || tr("Failed"))
    keys.mutate()
  }

  async function saveSheets() {
    const response = await fetch("/api/integrations/sheets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId: sheet, accessToken: sheetToken, export: true }),
    })
    const json = await response.json()
    setNote(response.ok ? trf("Exported {count} rows", { count: json.updated ?? 0 }) : json.error || tr("Failed"))
  }

  async function saveHubspot() {
    const response = await fetch("/api/integrations/hubspot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken: hubspot, sync: true }),
    })
    const json = await response.json()
    setNote(response.ok ? trf("Synced {count} contacts", { count: json.synced ?? 0 }) : json.error || tr("Failed"))
  }

  async function savePaymob() {
    const response = await fetch("/api/integrations/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "paymob", apiKey: paymobKey, hmac: paymobHmac, integrationId, iframeId }),
    })
    const json = await response.json()
    setNote(response.ok ? tr("Paymob saved") : json.error || tr("Failed"))
  }

  async function saveStripe() {
    const response = await fetch("/api/integrations/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "stripe", secretKey: stripeKey, webhookSecret: stripeWebhook }),
    })
    const json = await response.json()
    setNote(response.ok ? tr("Stripe saved") : json.error || tr("Failed"))
  }

  return (
    <div className="p-4 sm:p-6 max-w-[1200px] mx-auto space-y-4">
      <PageHeader title={tr("Integrations")} description={tr("Outgoing events are signed and retried. Incoming calls use a workspace API key.")} />
      {note && <p role="status" className="rounded-[16px] bg-[var(--s2)] px-4 py-3 text-[14px] text-[var(--t1)]">{note}</p>}
      {secret && <p className="rounded-[16px] bg-[var(--amberbg)] px-4 py-3 text-[14px] break-all text-[var(--amber)]">{tr("Signing secret")}: <bdi>{secret}</bdi></p>}
      {token && <p className="rounded-[16px] bg-[var(--amberbg)] px-4 py-3 text-[14px] break-all text-[var(--amber)]">{tr("API key")}: <bdi>{token}</bdi></p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <section className={card}>
        <h2 className="text-[16px] font-semibold text-[var(--t1)]">{tr("Outgoing webhook")}</h2>
        <input className={field} placeholder={tr("Endpoint URL")} aria-label={tr("Endpoint URL")} value={url} onChange={(event) => setUrl(event.target.value)} />
        <button type="button" className={button} onClick={addHook}>{tr("Add endpoint")}</button>
        <ul className="text-[12px] text-[var(--t3)] break-all">{(hooks.data?.endpoints || []).map((hook: { id: string; url: string }) => <li key={hook.id}>{hook.url}</li>)}</ul>
      </section>
      <section className={card}>
        <h2 className="text-[16px] font-semibold text-[var(--t1)]">{tr("API key for n8n, Zapier, or Make")}</h2>
        <p className="text-[12px] text-[var(--t3)]"><span dir="ltr">POST /api/v1/contacts · Authorization: Bearer hx_live_…</span></p>
        <button type="button" className={button} onClick={addKey}>{tr("Create key")}</button>
        <ul className="text-[12px] text-[var(--t3)]">{(keys.data?.keys || []).map((key: { id: string; prefix: string; name: string }) => <li key={key.id}>{key.name} · {key.prefix}…</li>)}</ul>
      </section>
      <section className={card}>
        <h2 className="text-[16px] font-semibold text-[var(--t1)]">{tr("Google Sheets")}</h2>
        <input className={field} placeholder={tr("Spreadsheet id")} aria-label={tr("Spreadsheet id")} value={sheet} onChange={(event) => setSheet(event.target.value)} />
        <input className={field} type="password" autoComplete="off" placeholder={tr("OAuth access token")} aria-label={tr("OAuth access token")} value={sheetToken} onChange={(event) => setSheetToken(event.target.value)} />
        <button type="button" className={button} onClick={saveSheets}>{tr("Save and export leads")}</button>
      </section>
      <section className={card}>
        <h2 className="text-[16px] font-semibold text-[var(--t1)]">{tr("HubSpot")}</h2>
        <input className={field} type="password" autoComplete="off" placeholder={tr("Private app token")} aria-label={tr("Private app token")} value={hubspot} onChange={(event) => setHubspot(event.target.value)} />
        <button type="button" className={button} onClick={saveHubspot}>{tr("Save and sync contacts")}</button>
      </section>
      <section className={card}>
        <h2 className="text-[16px] font-semibold text-[var(--t1)]">{tr("Paymob")}</h2>
        <input className={field} type="password" autoComplete="off" placeholder={tr("API key")} aria-label={tr("API key")} value={paymobKey} onChange={(event) => setPaymobKey(event.target.value)} />
        <input className={field} type="password" autoComplete="off" placeholder={tr("HMAC secret")} aria-label={tr("HMAC secret")} value={paymobHmac} onChange={(event) => setPaymobHmac(event.target.value)} />
        <input className={field} placeholder={tr("Integration id")} aria-label={tr("Integration id")} value={integrationId} onChange={(event) => setIntegrationId(event.target.value)} />
        <input className={field} placeholder={tr("Iframe id")} aria-label={tr("Iframe id")} value={iframeId} onChange={(event) => setIframeId(event.target.value)} />
        <button type="button" className={button} onClick={savePaymob}>{tr("Save Paymob")}</button>
      </section>
      <section className={card}>
        <h2 className="text-[16px] font-semibold text-[var(--t1)]">{tr("Stripe")}</h2>
        <input className={field} type="password" autoComplete="off" placeholder={tr("Secret key")} aria-label={tr("Secret key")} value={stripeKey} onChange={(event) => setStripeKey(event.target.value)} />
        <input className={field} type="password" autoComplete="off" placeholder={tr("Webhook secret")} aria-label={tr("Webhook secret")} value={stripeWebhook} onChange={(event) => setStripeWebhook(event.target.value)} />
        <button type="button" className={button} onClick={saveStripe}>{tr("Save Stripe")}</button>
      </section>
      </div>
    </div>
  )
}

const card = "rounded-[16px] bg-[var(--s1)] p-6 space-y-3 border border-[var(--line)] surface"
const field = "w-full rounded-[10px] border border-[var(--line2)] bg-[var(--bg)] px-4 py-2.5 text-[14px] text-[var(--t1)] outline-none focus-visible:outline-2 focus-visible:outline-[var(--gold2)]"
const button = "rounded-[8px] bg-[var(--t1)] px-4 py-2 text-[14px] font-semibold text-[var(--bg)] cursor-pointer"
