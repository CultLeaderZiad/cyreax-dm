"use client"

import React, { useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { Upload } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { uploadImage } from "@/lib/client-image"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"
import { cn } from "@/lib/utils"

const SWATCHES = ["#0B0B0D", "#635BFF", "#E8590C", "#0CA678"]
const field = "h-[36px] w-full rounded-[6px] border border-[var(--line2)] bg-[var(--s2)] px-3 text-[13px] text-[var(--t1)] outline-none focus:border-[var(--line3)]"

export function WhiteLabelSettingsSection() {
  const { tr } = useTr()
  const { data, isLoading, mutate } = useSWR("/api/agency", fetcher)
  const [name, setName] = useState("")
  const [domain, setDomain] = useState("")
  const [color, setColor] = useState(SWATCHES[0])
  const [logo, setLogo] = useState<string | null>(null)
  const [busy, setBusy] = useState<"" | "logo" | "save">("")
  const logoInput = useRef<HTMLInputElement>(null)
  const agency = data?.agency

  useEffect(() => {
    if (!agency) return
    setName(agency.name || "")
    setDomain(agency.custom_domain || "")
    if (agency.primary_color) setColor(agency.primary_color)
    setLogo(agency.logo_url || null)
  }, [agency])

  const pickLogo = async (file: File) => {
    setBusy("logo")
    const result = await uploadImage("/api/agency/logo", file, 1024)
    if ("error" in result) toast.error(result.error)
    else {
      setLogo(result.url)
      toast.success(tr("Logo uploaded. Press Save to use it."))
    }
    if (logoInput.current) logoInput.current.value = ""
    setBusy("")
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy("save")
    try {
      const res = await fetch("/api/agency", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), appName: name.trim(), customDomain: domain.trim(), primaryColor: color, accentColor: agency?.accent_color || undefined, logoUrl: logo }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success(tr("White-label branding saved successfully!"))
        mutate()
      } else {
        toast.error(res.status === 402 ? tr("Your plan does not cover this. You can upgrade from Billing.") : body.error || tr("Something went wrong. Please try again."))
      }
    } catch {
      toast.error(tr("Network error saving white-label settings"))
    } finally {
      setBusy("")
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">{tr("White-label")}</h1>
        <p className="text-[12.5px] text-[var(--t2)]">{tr("Your name, logo and colour on the client portal.")}</p>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_260px]">
        <form onSubmit={save} className="max-w-xl space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="wl-name" className="block text-[12px] font-medium text-[var(--t2)]">{tr("Agency name")}</label>
            <input id="wl-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </div>

          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-[var(--t2)]">{tr("Logo")}</span>
            <input ref={logoInput} type="file" accept="image/*" className="hidden" aria-label={tr("Logo")} onChange={(e) => e.target.files?.[0] && pickLogo(e.target.files[0])} />
            <div className="flex flex-wrap items-center gap-3">
              {logo && (
                <span className="grid h-12 min-w-12 place-items-center rounded-[8px] border border-[var(--line2)] bg-neutral-500/30 px-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logo} alt={tr("Logo")} className="max-h-9 max-w-[140px] object-contain" />
                </span>
              )}
              <Button type="button" variant="secondary" size="sm" disabled={busy !== ""} onClick={() => logoInput.current?.click()} className="h-[34px] gap-1.5 px-3 text-xs">
                <Upload className="size-3.5" />
                {busy === "logo" ? tr("Uploading...") : logo ? tr("Replace") : tr("Upload logo")}
              </Button>
              {logo && <Button type="button" variant="ghost" size="sm" disabled={busy !== ""} onClick={() => setLogo(null)} className="h-[34px] px-3 text-xs">{tr("Remove")}</Button>}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-[var(--t2)]">{tr("Brand color")}</span>
            <div className="flex flex-wrap items-center gap-3">
              {SWATCHES.map((hex) => (
                <button key={hex} type="button" aria-label={hex} aria-pressed={color.toUpperCase() === hex} onClick={() => setColor(hex)} style={{ backgroundColor: hex }} className={cn("size-8 cursor-pointer rounded-full border border-[var(--line3)]", color.toUpperCase() === hex && "ring-2 ring-[var(--t1)] ring-offset-2 ring-offset-[var(--bg)]")} />
              ))}
              <input type="color" value={color} aria-label={tr("Pick another color")} onChange={(e) => setColor(e.target.value)} className="h-8 w-12 cursor-pointer rounded border border-[var(--line2)] bg-[var(--s2)] p-0.5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="wl-custom-domain" className="block text-[12px] font-medium text-[var(--t2)]">{tr("Custom domain (optional)")}</label>
            <input id="wl-custom-domain" dir="ltr" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="portal.youragency.com" className={field} />
            <p className="text-[12px] text-[var(--t3)]">{tr("The domain works only after our team connects it. Save it here, then write to support.")}</p>
          </div>

          <Button type="submit" variant="primary" size="sm" disabled={busy !== "" || isLoading} className="h-[36px] px-4 text-xs font-semibold">{busy === "save" ? tr("Saving...") : tr("Save changes")}</Button>
        </form>

        <div className="space-y-1.5">
          <span className="block text-[12px] text-[var(--t3)]">{tr("Client portal preview")}</span>
          <div data-keep-dark className="space-y-3 rounded-[12px] p-4" style={{ background: "#07080c", color: "#ffffff" }}>
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo && <img src={logo} alt="" className="h-7 w-auto max-w-[90px] object-contain" />}
              <span className="truncate text-[14px] font-semibold">{name || tr("Your agency")}</span>
            </div>
            <div className="space-y-1 rounded-[10px] p-3 text-[12px]" style={{ background: "#15161c", color: "#d4d4d4" }}>
              <span className="block h-1.5 w-10 rounded-full" style={{ backgroundColor: color }} />
              <span className="block">{tr("Conversations")}: 0</span>
              <span className="block">{tr("Contacts")}: 0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
