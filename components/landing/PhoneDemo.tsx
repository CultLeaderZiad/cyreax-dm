"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Bookmark, Heart, MessageCircle, Pause, Play, Send } from "lucide-react"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { Phone, PhoneChat, type PhoneItem } from "@/components/phone/Phone"
import s from "./demo.module.css"

/* A made-up creator and shop: the demo never borrows a real person's name or face. */
const COPY = {
  en: {
    tabs: ["Comment to message", "Quick question"],
    play: "Play the demo",
    pause: "Pause the demo",
    example: "Example, with a made-up account",
    phone: "Example of an automatic reply on a phone",
    creator: "laila.cooks",
    caption: "Comment “recipe” and I’ll send it to you",
    cover: ["Lentil soup", "in 20 minutes"],
    word: "recipe",
    me: "omar.k",
    now: "now",
    comments: "Comments",
    add: "Add a comment…",
    publicReply: "Sent! Check your messages",
    message: "Message…",
    automated: "Automatic reply",
    follow: "Almost there! Follow me first, then press the button.",
    followed: "I followed",
    dm: "Thanks Omar! Here’s the full recipe with the quantities.",
    link: "Open the recipe",
    commentSteps: [
      ["A follower comments", "They write the word you picked under your post or reel."],
      ["The comment gets a reply", "Everyone sees that you answer."],
      ["We ask for a follow", "On Instagram, if you want it, before the message is sent."],
      ["The private message arrives", "With your text, link or product, in the same chat."],
    ],
    shop: "Nour’s shop",
    ask: ["Is the linen dress in stock?", "Yes, in beige and olive, sizes S to L. It’s 850 EGP.", "Can I change the order I made yesterday?", "Let me get someone from the shop for you."],
    handed: "Waiting for a person",
    askSteps: [
      ["A quick question", "At any hour, in the customer’s own words."],
      ["An answer from your shop", "The AI agent only uses the products and answers you gave it."],
      ["Not sure? It asks you", "The chat waits for you in the inbox instead of guessing."],
    ],
  },
  ar: {
    tabs: ["من كومنت لرسالة", "سؤال سريع"],
    play: "شغّل العرض",
    pause: "وقّف العرض",
    example: "مثال، والحساب مش حقيقي",
    phone: "مثال لرد أوتوماتيك على الموبايل",
    creator: "laila.cooks",
    caption: "اكتب «وصفة» في كومنت وهبعتهالك",
    cover: ["شوربة عدس", "في 20 دقيقة"],
    word: "وصفة",
    me: "omar.k",
    now: "دلوقتي",
    comments: "الكومنتات",
    add: "اكتب كومنت…",
    publicReply: "بعتهالك! بص على الرسايل",
    message: "رسالة…",
    automated: "رد أوتوماتيك",
    follow: "فاضل خطوة! اعملي فولو الأول، وبعدها دوس الزرار.",
    followed: "عملت فولو",
    dm: "شكرًا يا عمر! دي الوصفة كاملة بالمقادير.",
    link: "افتح الوصفة",
    commentSteps: [
      ["متابع بيكتب كومنت", "بيكتب الكلمة اللي إنت اخترتها تحت البوست أو الريل."],
      ["الكومنت بيترد عليه", "وكل الناس بتشوف إنك بترد."],
      ["بنطلب منه فولو", "على إنستجرام، لو تحب، قبل ما الرسالة تتبعت."],
      ["الرسالة بتوصله في الخاص", "بكلامك أو اللينك أو المنتج، في نفس الشات."],
    ],
    shop: "محل نور",
    ask: ["الفستان الكتان متاح؟", "أيوه، بيج وزيتي، من S لحد L. وسعره 850 جنيه.", "ينفع أغيّر الأوردر اللي عملته امبارح؟", "ثواني، هوصّلك بحد من المحل."],
    handed: "مستني حد يرد",
    askSteps: [
      ["سؤال سريع", "في أي وقت، وبكلام الزبون نفسه."],
      ["رد من معلومات محلك", "المساعد بيرد من المنتجات والإجابات اللي إنت كتبتها بس."],
      ["مش متأكد؟ بيسألك", "الشات بيستناك في صندوق الرسايل بدل ما يخمّن."],
    ],
  },
}

type Copy = (typeof COPY)["en"]

/** How long each moment stays, and which of the listed steps it belongs to. */
const STORIES = [
  [[3600, 0], [2500, 0], [3000, 1], [1700, 2], [3000, 2], [1300, 2], [5600, 3]],
  [[1700, 0], [1300, 1], [3000, 1], [2000, 2], [1300, 2], [5200, 2]],
] as const

/** Moments of the first story that happen on the video; the rest are in the chat. */
const ON_VIDEO = 4

export function PhoneDemo({ language, children }: { language: "en" | "ar"; children: (screen: ReactNode) => ReactNode }) {
  const copy: Copy = COPY[language]
  const [story, setStory] = useState(0)
  const [moment, setMoment] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [seen, setSeen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const moments = STORIES[story]
  const step = moments[moment][1]

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false)
      setMoment(STORIES[0].length - 1)
    }
    // The wrapper itself has no box (display: contents), so the shop with the phone is what is watched.
    const node = root.current?.lastElementChild
    if (!node) return
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.2 })
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (!playing || !seen) return
    const timer = setTimeout(() => {
      if (moment < moments.length - 1) setMoment(moment + 1)
      else {
        setStory(story ? 0 : 1)
        setMoment(0)
      }
    }, moments[moment][0])
    return () => clearTimeout(timer)
  }, [playing, seen, story, moment, moments])

  function open(nextStory: number) {
    setStory(nextStory)
    setMoment(playing ? 0 : STORIES[nextStory].length - 1)
  }

  /** Jumps to the last moment of a step, where its result is on screen. */
  function show(index: number) {
    setPlaying(false)
    setMoment(moments.reduce((last, [, owner], i) => (owner === index ? i : last), 0))
  }

  const steps = story ? copy.askSteps : copy.commentSteps
  const inChat = story === 1 || moment >= ON_VIDEO
  return (
    <div className={s.demo} ref={root}>
      <div className={s.side}>
        <div className={s.tabs}>
          {copy.tabs.map((tab, i) => (
            <button key={tab} type="button" aria-pressed={story === i} onClick={() => open(i)}>{tab}</button>
          ))}
          <button type="button" className={s.play} aria-label={playing ? copy.pause : copy.play} onClick={() => setPlaying(!playing)}>
            {playing ? <Pause /> : <Play />}
          </button>
        </div>
        <ol className={s.steps}>
          {steps.map(([title, text], i) => (
            <li key={title} data-on={i === step || undefined}>
              <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => show(i)}>
                <b aria-hidden="true">{i + 1}</b>
                <span><strong>{title}</strong><small>{text}</small></span>
              </button>
            </li>
          ))}
        </ol>
        <p className={s.example}>{copy.example}</p>
      </div>
      {children(
        <Phone label={copy.phone} finish="orange" className={s.phone}>
          <div className={s.app} inert={inChat}><Reel copy={copy} moment={story ? 0 : Math.min(moment, ON_VIDEO)} running={playing && seen && !inChat} /></div>
          <div className={s.app} data-side="chat" data-open={inChat || undefined} inert={!inChat}>{inChat && <Chat copy={copy} story={story} moment={story ? moment : moment - ON_VIDEO} />}</div>
        </Phone>,
      )}
    </div>
  )
}

function Reel({ copy, moment, running }: { copy: Copy; moment: number; running: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const bar = useRef<HTMLElement>(null)
  const open = moment === 1 || moment === 2

  useEffect(() => {
    const node = video.current
    if (!node) return
    if (!running) return node.pause()
    // A browser may refuse to play (data saver): the first frame stays as a picture.
    void node.play().catch(() => {})
    let frame = 0
    const move = () => {
      if (bar.current && node.duration) bar.current.style.transform = `scaleX(${node.currentTime / node.duration})`
      frame = requestAnimationFrame(move)
    }
    move()
    return () => cancelAnimationFrame(frame)
  }, [running])

  return (
    <div className={s.reel} data-comments={open || undefined}>
      <div className={s.film}>
        <video ref={video} src="/landing/soup.mp4" poster="/landing/soup.webp" muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} />
        <p className={s.cover}><span>{copy.cover[0]}</span><span>{copy.cover[1]}</span></p>
      </div>
      <div className={s.rail} aria-hidden="true">
        <Heart className={s.like} />
        <span className={s.tap}><MessageCircle /></span>
        <Send />
        <Bookmark />
        <i className={s.disc} />
      </div>
      <div className={s.meta}>
        <span className={s.face} aria-hidden="true">L</span>
        <bdi>{copy.creator}</bdi>
        <p>{copy.caption}</p>
      </div>
      <span className={s.time} aria-hidden="true"><i ref={bar} /></span>
      <div className={s.sheet} data-open={open || undefined} aria-hidden={!open}>
        <strong>{copy.comments}</strong>
        {moment === 2 && (
          <>
            <div className={s.comment}><i>O</i><p><bdi>{copy.me}</bdi> <small>{copy.now}</small><br />{copy.word}</p></div>
            <div className={`${s.comment} ${s.reply}`}><i data-owner>L</i><p><bdi>{copy.creator}</bdi> <small>{copy.now}</small><br />{copy.publicReply}</p></div>
          </>
        )}
        <div className={s.field}>
          {moment === 1 ? <span className={s.typed}>{[...copy.word].map((letter, i) => <span key={i} style={{ animationDelay: `${0.8 + i * 0.17}s` }}>{letter}</span>)}</span> : <span>{copy.add}</span>}
          <Send aria-hidden="true" />
        </div>
      </div>
      {moment === 3 && (
        <div className={s.banner}><ChannelBadge channel="instagram" size="md" /><p><bdi>{copy.creator}</bdi><span>{copy.follow}</span></p></div>
      )}
    </div>
  )
}

function Chat({ copy, story, moment }: { copy: Copy; story: number; moment: number }) {
  let items: PhoneItem[]
  let typing = false
  if (story === 0) {
    items = [{ id: "gate", from: "shop", text: copy.follow, buttons: [{ id: "ok", title: copy.followed }], picked: moment > 0 ? "ok" : undefined }]
    typing = moment === 1
    if (moment > 1) items.push({ id: "dm", from: "shop", text: copy.dm, buttons: [{ id: "link", title: copy.link }] })
  } else {
    const [q1, a1, q2, a2] = copy.ask
    items = [{ id: "q1", from: "customer", text: q1 }]
    if (moment > 1) items.push({ id: "a1", from: "shop", text: a1 })
    if (moment > 2) items.push({ id: "q2", from: "customer", text: q2 })
    if (moment > 4) items.push({ id: "a2", from: "shop", text: a2 }, { id: "n", from: "note", text: copy.handed })
    typing = moment === 1 || moment === 4
  }
  return (
    <PhoneChat
      name={story ? copy.shop : copy.creator}
      channel="instagram"
      subtitle={copy.automated}
      items={items}
      typing={typing}
      placeholder={copy.message}
    />
  )
}
