"use client"

import Link from "next/link"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import useSWR from "swr"
import { Footer } from "@/components/layout/Footer"
import { Header } from "@/components/layout/Header"
import { display, text } from "@/components/layout/shop-fonts"
import { normalizeApiPlans } from "@/components/pricing/PlansGrid"
import { TRIAL_DAYS } from "@/lib/billing/plans"
import { BRAND } from "@/lib/brand"
import { fetcher } from "@/lib/fetcher"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import s from "@/components/landing/landing.module.css"

const COPY = {
  en: {
    ask: "Customers ask.",
    answer: "Your shop answers.",
    lead: `${BRAND.name} replies to comments and messages on Instagram, Messenger and Telegram while you sleep or serve someone else.`,
    cta: `Try ${TRIAL_DAYS} days free`,
    shop: "Nour’s shop",
    open: "Open 24 hours",
    chat: ["How much is the linen dress?", "Hi Nour! It’s 850 EGP, in sizes S to L.", "Nice, do you deliver to Maadi?", "Yes, within two days. Shall I send the order link?"],
    note: "Example conversation",
    questions: [
      ["How much?", "The price arrives in a private message as soon as someone comments your keyword under the post."],
      ["In stock?", "The AI agent answers from your own products, in your own tone."],
      ["Where?", "Instagram, Messenger, Telegram and your website chat all land in one inbox."],
      ["Hello?", "Instagram and Messenger give you 24 hours to reply. We show you whose time is running out."],
    ],
    stepsTitle: "Open the shop in 3 steps",
    steps: [
      ["Connect your accounts", "Instagram, Messenger, Telegram and your website chat, from one place and without code."],
      ["Write the reply", "Pick the post or story and the keyword, or let the agent answer from your shop’s details."],
      ["Step in when needed", "Any question the agent isn’t sure about waits for you, the most urgent first."],
    ],
    pricesTitle: "Price list",
    month: "a month",
    once: "one payment",
    trial: "Start free trial",
    choose: "Choose this plan",
    compare: "Compare every detail",
    news: "What’s new",
    allNews: "All updates",
    last: "Your shop never closes.",
    lastNote: "Every Pro feature, no card needed.",
  },
  ar: {
    ask: "الزبون بيسأل.",
    answer: "المحل بيرد.",
    lead: `${BRAND.name} بيرد على كومنتات ورسايل إنستجرام وماسنجر وتيليجرام، وإنت نايم أو مشغول.`,
    cta: `جرّب ${TRIAL_DAYS} أيام مجانًا`,
    shop: "محل نور",
    open: "مفتوح 24 ساعة",
    chat: ["الفستان الكتان ده بكام؟", "أهلًا يا نور! بـ 850 جنيه، ومتاح من S لحد L.", "حلو، بتوصلوا المعادي؟", "أيوه، خلال يومين. أبعتلك لينك الطلب؟"],
    note: "محادثة للتوضيح",
    questions: [
      ["بكام؟", "السعر بيوصل في رسالة خاصة، أول ما الزبون يكتب الكلمة تحت البوست."],
      ["متاح؟", "مساعد الذكاء الاصطناعي بيرد من منتجاتك إنت، وبنفس أسلوبك."],
      ["فين؟", "إنستجرام وماسنجر وتيليجرام وشات موقعك، كلهم في صندوق رسايل واحد."],
      ["لسه؟", "عندك 24 ساعة ترد على إنستجرام وماسنجر. بنوريك مين وقته قرب يخلص."],
    ],
    stepsTitle: "تفتح المحل في 3 خطوات",
    steps: [
      ["اربط حساباتك", "إنستجرام وماسنجر وتيليجرام وشات موقعك، من مكان واحد ومن غير كود."],
      ["اكتب الرد", "اختار البوست أو الستوري والكلمة، أو سيب المساعد يرد من معلومات محلك."],
      ["ادخل وقت اللزوم", "أي سؤال المساعد مش متأكد منه بيستناك، والأقرب معاده الأول."],
    ],
    pricesTitle: "قايمة الأسعار",
    month: "في الشهر",
    once: "دفعة واحدة",
    trial: "ابدأ التجربة المجانية",
    choose: "اختار الخطة",
    compare: "قارن كل التفاصيل",
    news: "الجديد عندنا",
    allNews: "كل التحديثات",
    last: "محلك مبيقفلش.",
    lastNote: "كل مميزات Pro، ومن غير كارت.",
  },
}

type Copy = (typeof COPY)["en"]

const price = (value: unknown) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(value))

/** The plans exactly as the admin set them; hidden when they can't be loaded. */
function PriceList({ copy }: { copy: Copy }) {
  const { data } = useSWR("/api/plans", fetcher, { revalidateOnFocus: false })
  const plans = normalizeApiPlans(data)
  if (plans.length === 0) return null
  return (
    <section id="plans" className={`${s.wrap} ${s.block}`}>
      <h2 className={`${s.display} ${s.heading}`}>{copy.pricesTitle}</h2>
      <ul className={s.prices}>
        {plans.map((plan) => {
          const hasTrial = Number(plan.effective_limits?.trialDays || 0) > 0
          return (
            <li key={plan.id}>
              <h3 className={s.display}>{plan.name}</h3>
              <p className={s.amount}>
                <bdi>${price(plan.price_usd)}</bdi> {plan.billing_cycle === "lifetime" ? copy.once : copy.month}
                {plan.price_egp ? <small><bdi>EGP {price(plan.price_egp)}</bdi></small> : null}
              </p>
              <Link className={s.choose} href={hasTrial ? `/start-trial/${plan.id}` : `/checkout/${plan.id}`} aria-label={`${hasTrial ? copy.trial : copy.choose}: ${plan.name}`}>
                {hasTrial ? copy.trial : copy.choose}
              </Link>
            </li>
          )
        })}
      </ul>
      <Link className={s.more} href="/pricing">{copy.compare}</Link>
    </section>
  )
}

/** Shown only when the admin turns it on in Settings -> Announcements. */
function News({ copy }: { copy: Copy }) {
  const { data } = useSWR<{ showUpdates?: boolean; content?: string }>("/api/settings/banner", fetcher, { revalidateOnFocus: false })
  if (data?.showUpdates !== true || !data.content) return null
  return (
    <section id="updates" className={`${s.wrap} ${s.block}`}>
      <h2 className={`${s.display} ${s.heading}`}>{copy.news}</h2>
      <div className={s.news} dir="auto">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.content}</ReactMarkdown>
      </div>
      <Link className={s.more} href="/updates">{copy.allNews}</Link>
    </section>
  )
}

export function LandingPage() {
  const { language } = useLanguage()
  const copy: Copy = language === "ar" ? COPY.ar : COPY.en

  return (
    <div lang={language} className={`shop-ground ${s.page} ${display.variable} ${text.variable}`}>
      <Header activeHref="/" />

      <main id="main-content">
        <section className={`${s.wrap} ${s.hero}`}>
          <h1 className={`${s.display} ${s.title}`}>
            <span>{copy.ask}</span> <span className={s.answer}>{copy.answer}</span>
          </h1>
          <div className={s.lead}>
            <p>{copy.lead}</p>
            <Link href="/signup" className={s.button}>{copy.cta}</Link>
          </div>

          <div className={s.shop}>
            <div className={s.sign}>
              <span className={s.display}>{copy.shop}</span>
              <span className={s.open}>{copy.open}</span>
            </div>
            <div className={s.awning} aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => <i key={i} />)}
            </div>
            <ul className={s.window} aria-label={copy.note}>
              {copy.chat.map((line, i) => (
                <li key={line} className={`${s.bubble} ${i % 2 ? s.reply : ""}`}>{line}</li>
              ))}
              <li className={s.note} aria-hidden="true">{copy.note}</li>
            </ul>
          </div>
        </section>

        <section id="features" className={s.questions}>
          {copy.questions.map(([question, answer]) => (
            <div key={question} className={s.question}>
              <h2 className={s.display}>{question}</h2>
              <p>{answer}</p>
            </div>
          ))}
        </section>

        <div className={s.light}>
          <section id="how" className={`${s.wrap} ${s.block}`}>
            <h2 className={`${s.display} ${s.heading}`}>{copy.stepsTitle}</h2>
            <ol className={s.steps}>
              {copy.steps.map(([title, description], i) => (
                <li key={title}>
                  <div className={`${s.display} ${s.number}`} aria-hidden="true">{i + 1}</div>
                  <h3 className={s.display}>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </section>
          <PriceList copy={copy} />
          <News copy={copy} />
        </div>

        <section className={s.last}>
          <h2 className={s.display}>{copy.last}</h2>
          <Link href="/signup" className={`${s.button} ${s.buttonLight}`}>{copy.cta}</Link>
          <p>{copy.lastNote}</p>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default LandingPage
