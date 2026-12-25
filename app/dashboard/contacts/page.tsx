"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { Download, Loader2, Search, Users } from "lucide-react"
import { fetcher } from "@/lib/fetcher"
import { useInstagramSession } from "@/hooks/use-instagram-session"
import { EmptyState } from "@/components/ui/EmptyState"
import { useTr } from "@/lib/i18n/useTr"
import { PageHeader } from "@/components/ui/PageHeader"
import { ChannelBadge } from "@/components/ui/ChannelBadge"

interface ContactRow {
  id: string
  channel: string
  external_id: string
  display_name?: string | null
  username?: string | null
  tags: string[]
  email?: string | null
  phone?: string | null
  source?: string | null
  first_seen_at: string
  last_seen_at: string
  last_inbound_at?: string | null
  bot_paused: boolean
}

export default function ContactsPage() {
  const { tr } = useTr()
  const { userId, isLoading } = useInstagramSession()
  const [query, setQuery] = useState("")
  const [tag, setTag] = useState("")
  const params = new URLSearchParams()
  if (query.trim()) params.set("q", query.trim())
  const { data, isLoading: loading, mutate } = useSWR(
    userId ? `/api/contacts?${params.toString()}` : null,
    fetcher,
  )
  const loaded: ContactRow[] = Array.isArray(data?.contacts) ? data.contacts : []
  const tags = useMemo(() => {
    const found = new Set<string>()
    for (const contact of loaded) for (const item of contact.tags || []) found.add(item)
    return [...found].sort()
  }, [loaded])
  const contacts = tag ? loaded.filter((contact) => contact.tags?.includes(tag)) : loaded
  const exportParams = new URLSearchParams(params)
  if (tag) exportParams.set("tag", tag)

  async function togglePause(contact: ContactRow) {
    await fetch(`/api/contacts/${contact.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bot_paused: !contact.bot_paused }),
    })
    mutate()
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--t3)]" />
      </div>
    )
  }

  const paused = loaded.filter((contact) => contact.bot_paused).length
  const reachable = loaded.filter((contact) => contact.email || contact.phone).length
  const nameOf = (contact: ContactRow) =>
    contact.display_name || contact.username || `${tr("Unnamed contact")} · ${contact.external_id.slice(-4)}`
  const stat = (label: string, value: number, tone = "text-[var(--t1)]") => (
    <div className="rounded-[16px] bg-[var(--s1)] p-4 sm:p-6 border border-[var(--line)] surface">
      <p className="text-[14px] text-[var(--t3)]">{label}</p>
      <p className={`mt-1 text-[40px] font-semibold leading-tight tabular-nums ${tone}`}>{value.toLocaleString()}</p>
    </div>
  )
  const field = "rounded-[10px] border border-[var(--line2)] bg-[var(--s1)] py-2.5 text-[14px] text-[var(--t1)] outline-none focus-visible:outline-2 focus-visible:outline-[var(--gold2)]"

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-5">
      <PageHeader
        title={tr("Contacts")}
        description={tr("One person per channel. Tags, fields, and the bot pause live here.")}
        actions={
          <a
            href={`/api/contacts/export?${exportParams.toString()}`}
            className="inline-flex items-center gap-2 rounded-[8px] bg-[var(--t1)] h-9 px-4 text-[14px] font-semibold text-[var(--bg)]"
          >
            <Download className="w-4 h-4" />
            {tr("Export CSV")}
          </a>
        }
      />

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {stat(tr("People"), loaded.length)}
        {stat(tr("With email or phone"), reachable, "text-[var(--t1)]")}
        {stat(tr("Bot paused"), paused, "text-[var(--t1)]")}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--t3)]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tr("Search name, tag, email, phone")}
            aria-label={tr("Search name, tag, email, phone")}
            className={`${field} w-full ps-11 pe-4`}
          />
        </div>
        <select value={tag} onChange={(event) => setTag(event.target.value)} aria-label={tr("Tags")} className={`${field} px-4`}>
          <option value="">{tr("All tags")}</option>
          {tags.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </div>

      {data?.migration_required && (
        <p className="text-[14px] text-[var(--amber)]">{tr("Run the phase 3 SQL migration before contacts can be stored.")}</p>
      )}

      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin text-[var(--t3)]" />
      ) : contacts.length === 0 ? (
        <EmptyState icon={Users} title={tr("No contacts yet")} description={tr("People who message or comment on a connected channel show up here.")} />
      ) : (
        <div className="overflow-x-auto rounded-[16px] bg-[var(--s1)] px-2 py-2 border border-[var(--line)] surface">
          <table className="w-full text-[14px] text-start">
            <thead className="text-[var(--t3)]">
              <tr>
                {[tr("Contact"), tr("Channel"), tr("Tags"), tr("Source"), tr("Last seen"), tr("Bot")].map((label) => (
                  <th key={label} className="px-4 py-3 text-start font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {contacts.map((contact) => (
                <tr key={contact.id} className="border-t border-[var(--line)] text-[var(--t2)]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--s3)] text-[12px] font-semibold uppercase text-[var(--t1)]" aria-hidden="true">
                        {(contact.display_name || contact.username || "?").slice(0, 2)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--t1)]"><bdi>{nameOf(contact)}</bdi></div>
                        <div className="text-[12px] text-[var(--t3)]"><bdi>{contact.email || contact.phone || (contact.display_name ? contact.username : "")}</bdi></div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <ChannelBadge channel={contact.channel === "facebook" ? "messenger" : (contact.channel as "instagram")} size="md" />
                  </td>
                  <td className="px-4 py-3">{contact.tags?.length ? contact.tags.join(", ") : "—"}</td>
                  <td className="px-4 py-3">{contact.source || "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{contact.last_seen_at ? new Date(contact.last_seen_at).toLocaleDateString() : "—"}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => togglePause(contact)}
                      aria-pressed={contact.bot_paused}
                      className={`rounded-full px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${contact.bot_paused ? "bg-[var(--amberbg)] text-[var(--amber)]" : "bg-[var(--greenbg)] text-[var(--green)]"}`}
                    >
                      {contact.bot_paused ? tr("Paused") : tr("Running")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
