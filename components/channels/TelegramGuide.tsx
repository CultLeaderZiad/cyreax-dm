"use client"

import { ExternalLink } from "lucide-react"
import { useLanguage } from "@/lib/i18n/LanguageContext"

/**
 * Step by step: how a customer gets a Telegram bot token. Shared by the
 * dashboard dialog and the connect portal so the instructions never drift.
 */
export function TelegramGuide() {
  const ar = useLanguage().language === "ar"
  const code = (text: string) => <code dir="ltr" className="rounded bg-[var(--s3)] px-1 py-0.5">{text}</code>
  const father = <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[var(--gold)] underline"><bdi>@BotFather</bdi><ExternalLink className="size-3" aria-hidden="true" /></a>
  return (
    <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--s2)] p-3">
      <p className="text-[14px] font-semibold text-[var(--t1)]">{ar ? "تجيب التوكن إزاي؟ (حوالي دقيقة)" : "How to get your bot token (about a minute)"}</p>
      <ol className="list-decimal space-y-1 ps-5 text-[13px] leading-relaxed text-[var(--t2)]">
        {ar ? (
          <>
            <li>افتح {father} في تليجرام ودوس Start.</li>
            <li>ابعت {code("/newbot")}، واختار اسم، وبعده يوزر آخره {code("bot")}.</li>
            <li>هيرد عليك بتوكن شكله {code("123456789:ABC...")}. انسخه كله.</li>
            <li>عندك بوت أصلًا؟ ابعت {code("/mybots")}، واختاره، وبعدها API Token.</li>
            <li>الصقه هنا واحفظ، وهنجرّب البوت معاك على طول.</li>
          </>
        ) : (
          <>
            <li>Open {father} in Telegram and press Start.</li>
            <li>Send {code("/newbot")}, then choose a name and a username that ends with {code("bot")}.</li>
            <li>It replies with a token like {code("123456789:ABC...")}. Copy all of it.</li>
            <li>Already have a bot? Send {code("/mybots")}, pick it, then API Token.</li>
            <li>Paste it here and save. We test the bot with you right away.</li>
          </>
        )}
      </ol>
      <p className="text-[13px] text-[var(--t3)]">{ar ? "التوكن زي الباسورد. بنحفظه مشفّر، ومش بنستخدمه غير في تشغيل البوت بتاعك." : "Treat the token like a password. We store it encrypted and only use it to run your bot."}</p>
    </div>
  )
}
