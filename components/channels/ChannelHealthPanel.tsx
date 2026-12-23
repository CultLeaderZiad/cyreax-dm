"use client"

import useSWR from "swr"
import { AlertTriangle, CheckCircle2, CircleDashed, RefreshCw } from "lucide-react"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"
import type { ChannelHealth, ChannelKey, ChannelProblem } from "@/lib/channels/health"

const NAMES: Record<ChannelKey, string> = { instagram: "Instagram", messenger: "Messenger", telegram: "Telegram", webchat: "Web chat" }

/** Shows, per channel, whether messages can actually arrive. */
export function ChannelHealthPanel() {
  const { tr, trf } = useTr()
  const { data, error, isValidating, mutate } = useSWR<{ channels: Array<ChannelHealth & { lastMessageAt: string | null }> }>(
    "/api/channels/health",
    fetcher,
    { dedupingInterval: 2000 },
  )

  const explain: Record<ChannelProblem, string> = {
    not_connected: tr("Not connected yet."),
    token_rejected: tr("The provider rejected the saved token. Reconnect this channel."),
    not_subscribed: tr("Connected, but Meta is not sending some events here. Reconnect this channel."),
    wrong_webhook: tr("The bot is not sending messages here. Reconnect it."),
    delivery_error: tr("The provider is failing to deliver messages."),
    no_domains: tr("Add your website to the widget's allowed domains."),
    check_failed: tr("Could not reach the provider. Try again."),
  }

  return (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[14px] font-semibold text-[var(--t1)]">{tr("Connection check")}</h2>
        <button
          type="button"
          onClick={() => mutate()}
          disabled={isValidating}
          className="h-8 px-3 rounded-md border border-[var(--line)] text-[12px] text-[var(--t2)] flex items-center gap-1.5 hover:bg-[var(--s2)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isValidating ? "animate-spin" : ""}`} />
          {tr("Check again")}
        </button>
      </div>
      {error && <p role="alert" className="text-[12px] text-red-400">{tr("The check could not run.")}</p>}
      {!data && !error && <p className="text-[12px] text-[var(--t3)]">{tr("Checking…")}</p>}
      <ul className="divide-y divide-[var(--line)]">
        {data?.channels.map((item) => {
          const Icon = !item.problem ? CheckCircle2 : item.problem === "not_connected" ? CircleDashed : AlertTriangle
          const tone = !item.problem ? "text-emerald-500" : item.problem === "not_connected" ? "text-[var(--t4)]" : "text-amber-500"
          return (
            <li key={item.channel} className="flex items-start gap-2.5 py-2.5">
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${tone}`} />
              <div className="min-w-0 text-[12px]">
                <p className="text-[13px] font-medium text-[var(--t1)]">{NAMES[item.channel]}</p>
                <p className="text-[var(--t3)]">{item.problem ? explain[item.problem] : tr("Working: messages can arrive.")}</p>
                {item.detail && <p dir="ltr" className="text-[var(--t4)] break-words">{item.detail}</p>}
                {item.problem !== "not_connected" && (
                  <p className="text-[var(--t4)]">
                    {item.lastMessageAt ? trf("Last message: {date}", { date: new Date(item.lastMessageAt).toLocaleString() }) : tr("No messages received yet.")}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
