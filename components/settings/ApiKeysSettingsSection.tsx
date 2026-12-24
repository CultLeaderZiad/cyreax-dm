"use client"

import React, { useState } from "react"
import { Plus } from "lucide-react"
import { Button, HoldToConfirm } from "@/components/ui/button"
import { CopyButton } from "@/components/ui/CopyButton"
import useSWR from "swr"
import { toast } from "sonner"
import { fetcher } from "@/lib/fetcher"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

interface ApiKeyItem {
  id: string
  name: string
  prefix: string
  created_at: string
  last_used_at: string | null
}

export function ApiKeysSettingsSection() {
  const { tr } = useTr()
  const { language } = useLanguage()
  const { data, error: loadError, isLoading, mutate } = useSWR<{ keys: ApiKeyItem[] }>("/api/integrations/keys", fetcher)
  const keys = data?.keys || []
  const [creating, setCreating] = useState(false)
  const day = (value: string | null) =>
    value ? new Intl.DateTimeFormat(language === "ar" ? "ar-EG-u-nu-latn" : "en-US", { dateStyle: "medium" }).format(new Date(value)) : tr("Never")

  const [createOpen, setCreateOpen] = useState(false)
  const [newKeyName, setNewKeyName] = useState("")
  const [generatedKey, setGeneratedKey] = useState<string | null>(null)

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newKeyName.trim()) return
    setCreating(true)
    try {
      const res = await fetch("/api/integrations/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok && body.token) {
        setGeneratedKey(body.token)
        mutate()
      } else {
        toast.error(body.message || body.error || tr("Could not create the key"))
      }
    } catch {
      toast.error(tr("Network error. Please try again."))
    } finally {
      setCreating(false)
    }
  }

  const handleRevokeKey = async (id: string, name: string) => {
    try {
      const res = await fetch(`/api/integrations/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (res.ok) toast.success(fillSlots(tr("API key “{name}” revoked"), { name }))
      else toast.error((await res.json().catch(() => ({}))).error || tr("Could not revoke the key"))
    } catch {
      toast.error(tr("Network error. Please try again."))
    }
    mutate()
  }

  return (
    <div className="space-y-8 select-none">
      <div className="space-y-1">
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">
          {tr("API keys")}
        </h1>
        <p className="text-[12.5px] text-[var(--t2)]">
          {tr("Keys let other tools, such as n8n or your CRM, use the CYREAX API.")}
        </p>
      </div>

      <div className="space-y-8 divide-y divide-[var(--line)]">
        <div className="pt-2 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-6 items-start">
          <div className="space-y-2">
            <h3 className="text-[13px] font-semibold text-[var(--t1)]">
              {tr("Secret keys")}
            </h3>
            <p className="text-[12px] text-[var(--t3)] leading-relaxed">
              {tr("A key gives full API access to this workspace. Do not share it publicly.")}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setGeneratedKey(null)
                setNewKeyName("")
                setCreateOpen(true)
              }}
              className="h-[28px] text-[12px] gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{tr("Generate key")}</span>
            </Button>
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--s1)] overflow-hidden shadow-xs">
            {isLoading ? (
              <div className="h-24 animate-pulse bg-[var(--s2)]/40" />
            ) : loadError ? (
              <div role="alert" className="py-8 text-center text-[12.5px] text-[var(--red)]">{tr("Could not load your keys. Refresh the page.")}</div>
            ) : keys.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-[var(--t3)]">
                {tr("No active API keys found.")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-[12px] border-collapse" aria-label={tr("API keys table")}>
                  <thead>
                    <tr className="border-b border-[var(--line)] bg-[var(--s2)]/40 text-[12px] text-[var(--t3)]">
                      <th scope="col" className="py-2.5 px-4 font-medium">{tr("Name")}</th>
                      <th scope="col" className="py-2.5 px-3 font-medium">{tr("Key Prefix")}</th>
                      <th scope="col" className="py-2.5 px-3 font-medium">{tr("Created")}</th>
                      <th scope="col" className="py-2.5 px-3 font-medium">{tr("Last used")}</th>
                      <th scope="col" className="py-2.5 px-4 font-medium text-end"><span className="sr-only">{tr("Actions")}</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {keys.map((k) => (
                      <tr key={k.id} className="hover:bg-[var(--s2)]/50 transition-colors">
                        <td className="py-3 px-4 font-medium text-[var(--t1)]">
                          {k.name}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-[12px] text-[var(--t2)]">
                          <bdi>{k.prefix}</bdi>
                        </td>
                        <td className="py-3 px-3 text-[var(--t3)]">
                          {day(k.created_at)}
                        </td>
                        <td className="py-3 px-3 text-[var(--t3)]">
                          {day(k.last_used_at)}
                        </td>
                        <td className="py-3 px-4 text-end">
                          <HoldToConfirm
                            label={tr("Hold to revoke")}
                            confirmingLabel={tr("Revoking...")}
                            onConfirm={() => handleRevokeKey(k.id, k.name)}
                            className="h-[26px] text-[12px] px-2.5"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-[var(--s1)] border-[var(--line)] text-[var(--t1)] sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-[15px] font-semibold">
              {generatedKey ? tr("Save your API key") : tr("Generate API secret key")}
            </DialogTitle>
            <DialogDescription className="text-[12px] text-[var(--t3)]">
              {generatedKey
                ? tr("This key will never be displayed in full again. Copy and store it securely.")
                : tr("Enter a memorable description for this integration key.")}
            </DialogDescription>
          </DialogHeader>

          {generatedKey ? (
            <div className="space-y-4 py-2">
              <div className="rounded-lg bg-[var(--s2)] border border-[var(--line2)] p-3 flex items-center justify-between gap-2">
                <span className="font-mono text-[12px] text-[var(--gold2)] break-all select-all">
                  {generatedKey}
                </span>
                <CopyButton value={generatedKey} label={tr("API key")} className="shrink-0" />
              </div>
              <DialogFooter>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCreateOpen(false)}
                  className="h-[30px] text-xs"
                >
                  {tr("Done")}
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleGenerateKey} className="space-y-4 py-2">
              <div className="space-y-1.5">
                <label htmlFor="key-name-input" className="text-[12px] text-[var(--t2)] font-medium">
                  {tr("Key name")}
                </label>
                <input
                  id="key-name-input"
                  type="text"
                  required
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder={tr("e.g. HubSpot Sync Webhooks")}
                  className="w-full h-[32px] rounded-[6px] bg-[var(--s2)] border border-[var(--line2)] px-2.5 text-[12px] text-[var(--t1)] outline-none focus:border-[var(--line3)]"
                />
              </div>

              <DialogFooter className="pt-2 flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setCreateOpen(false)}
                  className="h-[30px] text-xs"
                >
                  {tr("Cancel")}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={creating}
                  className="h-[30px] text-xs"
                >
                  {creating ? tr("Saving...") : tr("Create key")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
