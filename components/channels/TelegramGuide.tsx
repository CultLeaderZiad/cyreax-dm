import { ExternalLink } from "lucide-react"

/**
 * Step by step: how a customer gets a Telegram bot token. Shared by the
 * dashboard dialog and the connect portal so the instructions never drift.
 */
export function TelegramGuide() {
  const code = "bg-[var(--s2)] px-1 py-0.5 rounded"
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)]/40 p-3 space-y-2">
      <p className="text-[11.5px] font-semibold text-[var(--t1)]">How to get your bot token (about a minute)</p>
      <ol className="list-decimal ps-4 space-y-1 text-[11px] leading-relaxed text-[var(--t2)]">
        <li>
          Open <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="text-[var(--gold)] underline inline-flex items-center gap-0.5">@BotFather<ExternalLink className="w-3 h-3" /></a> in Telegram (the one with the blue check).
        </li>
        <li>Send <code className={code}>/newbot</code>, then choose a display name and a username that ends with <code className={code}>bot</code>.</li>
        <li>BotFather replies with a token like <code className={code}>123456789:ABC...</code>. Copy all of it.</li>
        <li>Already have a bot? Send <code className={code}>/mybots</code>, pick the bot, then <strong>API Token</strong>.</li>
        <li>Paste it below and press save. The bot starts answering right away; send it a message to test.</li>
      </ol>
      <p className="text-[10.5px] text-[var(--t3)]">Treat the token like a password. We store it encrypted and only use it to run your bot.</p>
    </div>
  )
}
