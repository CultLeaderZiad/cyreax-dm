"use client"

import Link from "next/link"
import { useLanguage } from "@/lib/i18n/LanguageContext"

const section = "scroll-mt-28 rounded-2xl border border-white/10 bg-[#0d0e13] p-6 space-y-3"
const C = ({ children }: { children: string }) => <code dir="ltr" className="rounded bg-white/10 px-1.5">{children}</code>

const COPY = {
  en: {
    title: "How to find your account details",
    intro: "We connect your accounts for you. These are the three things we may ask for, and where to find each one.",
    instagram: "Instagram username",
    instagramSteps: [
      <>Open your Instagram profile.</>,
      <>Your username is the name at the top, without the @. For example <C>mybrand</C>.</>,
      <>The account needs to be a Business or Creator account. If it is personal, switch it in Settings, Account type and tools.</>,
    ],
    facebook: "Facebook Page ID",
    facebookSteps: [
      <>Open your Facebook Page on a computer.</>,
      <>Go to About, then Page transparency, then See all.</>,
      <>Copy the Page ID. It is a long number such as <C>105298374612345</C>.</>,
    ],
    facebookNote: "It is the number, not the Page name. You must be an admin of the Page.",
    telegram: "Telegram bot token",
    telegramSteps: [
      <>Open Telegram and search for <strong>@BotFather</strong> (the one with the blue check).</>,
      <>Send <C>/newbot</C>, then choose a name and a username that ends with <C>bot</C>.</>,
      <>BotFather replies with a token that looks like <C>123456789:ABC...</C>. Copy it.</>,
      <>Already have a bot? Send <C>/mybots</C>, pick your bot, then API Token.</>,
    ],
    telegramNote: "Treat the token like a password. We store it encrypted and only use it to connect your bot. Official guide:",
    next: "What happens next",
    nextBody: "After you send your details we connect your accounts and send you an invitation. Open Instagram and Facebook, find the invitation in your notifications, and accept it. You will see a green note in your dashboard when everything is connected.",
    back: "Back to my dashboard",
  },
  ar: {
    title: "إزاي تلاقي بيانات حساباتك",
    intro: "إحنا بنربط حساباتك بدالك. دي التلات حاجات اللي ممكن نطلبها منك، ومكان كل واحدة.",
    instagram: "اسم المستخدم في إنستجرام",
    instagramSteps: [
      <>افتح بروفايلك على إنستجرام.</>,
      <>اسم المستخدم هو الاسم اللي فوق، من غير علامة @. مثلًا <C>mybrand</C>.</>,
      <>لازم الحساب يكون Business أو Creator. لو شخصي، غيّره من الإعدادات، وبعدها &quot;نوع الحساب والأدوات&quot; (Account type and tools).</>,
    ],
    facebook: "رقم صفحة فيسبوك (Page ID)",
    facebookSteps: [
      <>افتح صفحتك على فيسبوك من الكمبيوتر.</>,
      <>ادخل على &quot;حول&quot; (About)، وبعدها &quot;شفافية الصفحة&quot; (Page transparency)، وبعدها &quot;عرض الكل&quot; (See all).</>,
      <>انسخ الـ Page ID. هو رقم طويل زي <C>105298374612345</C>.</>,
    ],
    facebookNote: "المطلوب الرقم مش اسم الصفحة. ولازم تكون أدمن على الصفحة.",
    telegram: "توكن بوت تليجرام",
    telegramSteps: [
      <>افتح تليجرام وابحث عن <strong dir="ltr">@BotFather</strong> (اللي عليه العلامة الزرقا).</>,
      <>ابعت <C>/newbot</C>، وبعدها اختار اسم للبوت واسم مستخدم آخره <C>bot</C>.</>,
      <>BotFather هيرد عليك بتوكن شكله <C>123456789:ABC...</C>. انسخه.</>,
      <>عندك بوت قبل كده؟ ابعت <C>/mybots</C>، اختار البوت، وبعدها API Token.</>,
    ],
    telegramNote: "اتعامل مع التوكن كأنه باسورد. بنخزّنه مشفّر وبنستخدمه بس عشان نربط البوت. الدليل الرسمي:",
    next: "إيه اللي هيحصل بعد كده",
    nextBody: "بعد ما تبعت بياناتك، بنربط حساباتك ونبعتلك دعوة. افتح إنستجرام وفيسبوك، هتلاقي الدعوة في الإشعارات، ووافق عليها. ولما كل حاجة تتربط هتشوف ملاحظة خضرا في لوحة التحكم.",
    back: "الرجوع للوحة التحكم",
  },
}

export default function GuideBody() {
  const { language } = useLanguage()
  const t = COPY[language === "ar" ? "ar" : "en"]
  const steps = (items: React.ReactNode[]) => (
    <ol className="list-decimal space-y-1.5 ps-5 text-neutral-300">{items.map((item, i) => <li key={i}>{item}</li>)}</ol>
  )
  return (
    <main className="relative z-10 mx-auto max-w-2xl space-y-6 px-6 pb-24 pt-12">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
        <p className="text-neutral-300">{t.intro}</p>
      </div>
      <section id="instagram" className={section}>
        <h2 className="text-lg font-semibold">{t.instagram}</h2>
        {steps(t.instagramSteps)}
      </section>
      <section id="facebook" className={section}>
        <h2 className="text-lg font-semibold">{t.facebook}</h2>
        {steps(t.facebookSteps)}
        <p className="text-sm text-neutral-400">{t.facebookNote}</p>
      </section>
      <section id="telegram" className={section}>
        <h2 className="text-lg font-semibold">{t.telegram}</h2>
        {steps(t.telegramSteps)}
        <p className="text-sm text-neutral-400">{t.telegramNote} <a dir="ltr" className="text-[#e5a93c] underline" href="https://core.telegram.org/bots#how-do-i-create-a-bot" target="_blank" rel="noopener noreferrer">core.telegram.org/bots</a>.</p>
      </section>
      <section className={section}>
        <h2 className="text-lg font-semibold">{t.next}</h2>
        <p className="text-neutral-300">{t.nextBody}</p>
        <Link href="/dashboard" className="inline-block text-sm font-semibold text-[#e5a93c] hover:underline">{t.back}</Link>
      </section>
    </main>
  )
}
