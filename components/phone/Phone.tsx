import type { ReactNode, Ref } from "react"
import { ChevronLeft, Image as ImageIcon, Mic } from "lucide-react"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import s from "./phone.module.css"

/** The phone every preview uses: the landing demo, the flow editor, automations and the AI agent test. */
export function Phone({ children, label, finish = "graphite", className = "" }: { children: ReactNode; label: string; finish?: "graphite" | "orange"; className?: string }) {
  return (
    <div className={`${s.phone} ${finish === "orange" ? s.orange : ""} ${className}`} role="group" aria-label={label} data-keep-dark>
      <i className={s.keysStart} aria-hidden="true" />
      <i className={s.keyEnd} aria-hidden="true" />
      <div className={s.screen}>
        <div className={s.status} aria-hidden="true" dir="ltr">
          <span>9:41</span>
          <b className={s.island}><i /></b>
          <span className={s.signal}>
            <svg viewBox="0 0 18 12" width="17" height="11" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
            <svg viewBox="0 0 27 13" width="25" height="12"><rect x=".5" y=".5" width="22" height="12" rx="3.6" fill="none" stroke="currentColor" opacity=".45" /><rect x="2" y="2" width="19" height="9" rx="2.3" fill="currentColor" /><path d="M24 4.4v4.2c.9-.3 1.5-1.1 1.5-2.1S24.9 4.7 24 4.4Z" fill="currentColor" opacity=".5" /></svg>
          </span>
        </div>
        {children}
        <i className={s.home} aria-hidden="true" />
      </div>
    </div>
  )
}

export interface PhoneItem {
  id: string
  /** customer = the person holding the phone, shop = the automated side, note = a small line between them. */
  from: "customer" | "shop" | "note"
  text?: string
  image?: string
  card?: { title: string; subtitle?: string; image?: string; layout?: "stacked" | "inline" }
  buttons?: Array<{ id: string; title: string; url?: string }>
  /** Quick replies under the bubble. */
  chips?: Array<{ id: string; title: string }>
  /** The answer already picked, so it reads as pressed. */
  picked?: string
  /** Outlined, for the step being edited. */
  active?: boolean
  /** Not a fixed text: describes what will be sent. */
  soft?: boolean
}

/** A private chat as the customer sees it. */
export function PhoneChat({
  name,
  channel,
  subtitle,
  items,
  typing = false,
  onPick,
  footer,
  placeholder,
  bodyRef,
  avatar,
}: {
  name: string
  channel: string
  subtitle: string
  items: PhoneItem[]
  typing?: boolean
  onPick?: (itemId: string, optionId: string) => void
  footer?: ReactNode
  placeholder: string
  bodyRef?: Ref<HTMLDivElement>
  avatar?: ReactNode
}) {
  const key = channel === "facebook" ? "messenger" : channel
  return (
    <div className={s.chat} data-channel={key}>
      <div className={s.head}>
        <ChevronLeft className={s.back} aria-hidden="true" />
        <span className={s.avatar} aria-hidden="true">{avatar || (name.trim()[0] || "?").toUpperCase()}</span>
        <span className={s.who}>
          <strong><bdi>{name}</bdi></strong>
          <small>{subtitle}</small>
        </span>
        <ChannelBadge channel={key} size="md" className={s.logo} />
      </div>
      <div className={s.body} ref={bodyRef}>
        <div className={s.thread}>
          {items.map((item) =>
            item.from === "note" ? (
              <p key={item.id} className={s.note} data-active={item.active || undefined} dir="auto">{item.text}</p>
            ) : (
              <div key={item.id} className={`${s.row} ${item.from === "customer" ? s.mine : ""}`}>
                {(item.text || item.image || item.card) && (
                  <div className={`${s.bubble} ${item.card ? s.card : ""} ${item.soft ? s.soft : ""}`} data-active={item.active || undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {item.image && <img className={s.media} src={item.image} alt="" />}
                    {item.card && (
                      <div className={item.card.layout === "inline" ? s.inline : undefined}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {item.card.image && <img className={s.cardImage} src={item.card.image} alt="" />}
                        <div className={s.cardText} dir="auto">
                          <strong>{item.card.title}</strong>
                          {item.card.subtitle && <span>{item.card.subtitle}</span>}
                        </div>
                      </div>
                    )}
                    {item.text && <p dir="auto">{item.text}</p>}
                  </div>
                )}
                {(item.buttons?.length || 0) > 0 && (
                  <div className={s.buttons}>
                    {item.buttons?.map((b) => <Option key={b.id} item={item} option={b} onPick={onPick} />)}
                  </div>
                )}
                {(item.chips?.length || 0) > 0 && (
                  <div className={s.chips}>
                    {item.chips?.map((b) => <Option key={b.id} item={item} option={b} onPick={onPick} />)}
                  </div>
                )}
              </div>
            ),
          )}
          {typing && <div className={`${s.bubble} ${s.typing}`} aria-hidden="true"><i /><i /><i /></div>}
        </div>
      </div>
      {footer || (
        <div className={s.composer} aria-hidden="true">
          <span>{placeholder}</span>
          <Mic />
          <ImageIcon />
        </div>
      )}
    </div>
  )
}

function Option({ item, option, onPick }: { item: PhoneItem; option: { id: string; title: string }; onPick?: (itemId: string, optionId: string) => void }) {
  const picked = item.picked === option.id
  if (!onPick) return <span className={s.option} data-picked={picked || undefined} dir="auto">{option.title}</span>
  return (
    <button type="button" className={s.option} aria-pressed={picked} data-picked={picked || undefined} dir="auto" onClick={() => onPick(item.id, option.id)}>
      {option.title}
    </button>
  )
}
