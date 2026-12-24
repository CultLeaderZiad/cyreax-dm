import { TELEGRAM_TITLE_BUTTON } from "@/lib/channel-ids"
import { FACEBOOK_GRAPH_BASE, INSTAGRAM_GRAPH_BASE } from "@/lib/graph"
import type {
  ChannelAdapter,
  FetchLike,
  OutboundButton,
  OutboundCard,
  OutboundMedia,
  QuickReply,
  SendContext,
  SendOutcome,
} from "@/lib/channels/types"
import { defaultFetch, graphOutcome, postJson } from "@/lib/channels/http"

const STANDARD_WINDOW_MS = 24 * 60 * 60 * 1000

function quickReplies(replies: QuickReply[] | undefined, limit: number) {
  return (replies || [])
    .filter((reply) => reply?.title)
    .slice(0, limit)
    .map((reply) => ({
      content_type: "text",
      title: reply.title.slice(0, 20),
      payload: reply.payload || `QR_${reply.title.toUpperCase().replace(/\s+/g, "_")}`,
    }))
}

function cardElements(card: OutboundCard) {
  const buttons = (card.buttons || [])
    .filter((button) => button.title)
    .map((button) => ({
      type: button.type,
      title: button.title,
      url: button.type === "web_url" ? button.url : undefined,
      payload: button.type === "postback" ? button.payload : undefined,
    }))
  const element: Record<string, unknown> = { title: card.title, buttons }
  if (card.subtitle) element.subtitle = card.subtitle
  if (card.image_url?.startsWith("http")) element.image_url = card.image_url
  return element
}

function metaBody(
  channel: "instagram" | "messenger" | "facebook",
  ctx: SendContext,
  message: unknown,
) {
  const recipient = ctx.commentId ? { comment_id: ctx.commentId } : { id: ctx.recipientId }
  const body: Record<string, unknown> = { recipient, message }
  // Instagram Login rejects a bare messaging_type on ordinary replies. The
  // Human Agent tag is the only extra field that path needs. Messenger's Send
  // API requires messaging_type on every call.
  if (channel === "instagram") {
    if (ctx.tag) {
      body.tag = ctx.tag
      body.messaging_type = "MESSAGE_TAG"
    }
    return body
  }
  body.messaging_type = ctx.tag ? "MESSAGE_TAG" : ctx.messagingType || "RESPONSE"
  if (ctx.tag) body.tag = ctx.tag
  return body
}

function createMetaAdapter(input: {
  channel: "instagram" | "messenger" | "facebook"
  graphBase: string
  supportsHumanAgent: boolean
  fetchImpl: FetchLike
  commentReplyPath: "replies" | "comments"
}): ChannelAdapter {
  const send = async (ctx: SendContext, message: unknown): Promise<SendOutcome> => {
    const url = `${input.graphBase}/me/messages?access_token=${encodeURIComponent(ctx.accessToken)}`
    const result = await postJson(input.fetchImpl, url, metaBody(input.channel, ctx, message))
    return graphOutcome(result.json)
  }

  return {
    channel: input.channel,
    messagingWindowMs: STANDARD_WINDOW_MS,
    supportsHumanAgent: input.supportsHumanAgent,
    async sendText(ctx, text, replies) {
      const message: Record<string, unknown> = { text }
      const packed = quickReplies(replies, 13)
      if (packed.length) message.quick_replies = packed
      return send(ctx, message)
    },
    async sendCard(ctx, card) {
      return send(ctx, {
        attachment: { type: "template", payload: { template_type: "generic", elements: [cardElements(card)] } },
      })
    },
    async sendCarousel(ctx, cards) {
      return send(ctx, {
        attachment: {
          type: "template",
          payload: { template_type: "generic", elements: cards.slice(0, 10).map(cardElements) },
        },
      })
    },
    async sendMedia(ctx, media) {
      return send(ctx, { attachment: { type: media.type || "image", payload: { url: media.url } } })
    },
    async privateReply(ctx, text, replies) {
      const packed = quickReplies(replies, 13)
      // Meta documents a button template for a private reply on Messenger: 3 buttons and 640 characters at most.
      if (input.channel !== "instagram" && packed.length && packed.length <= 3 && text.length <= 640) {
        const buttons = packed.map(({ title, payload }) => ({ type: "postback", title, payload }))
        return send({ ...ctx, recipientId: undefined }, { attachment: { type: "template", payload: { template_type: "button", text, buttons } } })
      }
      return this.sendText({ ...ctx, recipientId: undefined }, text, replies)
    },
    async publicReply(ctx, commentId, message) {
      const url = `${input.graphBase}/${commentId}/${input.commentReplyPath}?access_token=${encodeURIComponent(ctx.accessToken)}`
      const result = await postJson(input.fetchImpl, url, { message })
      return graphOutcome(result.json)
    },
    async profile(ctx, externalId) {
      const fields = input.channel === "instagram" ? "username,name,profile_pic" : "name,profile_pic"
      const url = `${input.graphBase}/${externalId}?fields=${fields}&access_token=${encodeURIComponent(ctx.accessToken)}`
      const response = await input.fetchImpl(url)
      const json = await response.json().catch(() => null)
      if (!json || json.error) return null
      return { username: json.username, name: json.name, picture: typeof json.profile_pic === "string" && json.profile_pic.startsWith("https://") ? json.profile_pic : undefined }
    },
    async typing(ctx, on) {
      if (!ctx.recipientId) return
      await postJson(
        input.fetchImpl,
        `${input.graphBase}/me/messages?access_token=${encodeURIComponent(ctx.accessToken)}`,
        { recipient: { id: ctx.recipientId }, sender_action: on ? "typing_on" : "typing_off" },
      )
    },
    async markSeen(ctx) {
      if (!ctx.recipientId) return
      await postJson(
        input.fetchImpl,
        `${input.graphBase}/me/messages?access_token=${encodeURIComponent(ctx.accessToken)}`,
        { recipient: { id: ctx.recipientId }, sender_action: "mark_seen" },
      )
    },
  }
}

function escapeTgHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

/** Telegram refuses the whole message when one button carries more than 64 bytes. */
const TELEGRAM_BUTTON_BYTES = 64

function telegramButtonData(payload: string, index: number): string {
  return new TextEncoder().encode(payload).length <= TELEGRAM_BUTTON_BYTES ? payload : `${TELEGRAM_TITLE_BUTTON}${index}`
}

const TELEGRAM_MEDIA = { image: "photo", video: "video", audio: "audio", document: "document" } as const

function telegramKeyboard(buttons: Array<OutboundButton | QuickReply> | undefined) {
  if (!buttons?.length) return undefined
  const rows = buttons.map((button, index) => {
    const title = button.title
    if ("type" in button && button.type === "web_url" && button.url && button.url.startsWith("http")) {
      return [{ text: title, url: button.url }]
    }
    const payload = ("payload" in button && button.payload) || ("url" in button && button.url) || title
    return [{ text: title, callback_data: telegramButtonData(String(payload), index) }]
  })
  return { inline_keyboard: rows }
}

export function createTelegramAdapter(fetchImpl: FetchLike = defaultFetch()): ChannelAdapter {
  const call = async (token: string, method: string, body: Record<string, unknown>): Promise<SendOutcome> => {
    const result = await postJson(fetchImpl, `https://api.telegram.org/bot${token}/${method}`, body)
    if (result.json?.ok) return { ok: true, id: result.json.result?.message_id ? String(result.json.result.message_id) : undefined }
    return { ok: false, error: result.json?.description || "Telegram send failed" }
  }

  return {
    channel: "telegram",
    messagingWindowMs: null,
    supportsHumanAgent: false,
    async sendText(ctx, text, replies) {
      if (!ctx.recipientId) return { ok: false, error: "missing_chat" }
      return call(ctx.accessToken, "sendMessage", {
        chat_id: ctx.recipientId,
        text,
        reply_markup: telegramKeyboard(replies),
      })
    },
    async sendCard(ctx, card) {
      if (!ctx.recipientId) return { ok: false, error: "missing_chat" }
      const caption = `<b>${escapeTgHtml(card.title)}</b>${card.subtitle ? `\n\n${escapeTgHtml(card.subtitle)}` : ""}`
      const keyboard = telegramKeyboard(card.buttons)
      if (card.image_url?.startsWith("http")) {
        const photoOutcome = await call(ctx.accessToken, "sendPhoto", {
          chat_id: ctx.recipientId,
          photo: card.image_url,
          caption,
          parse_mode: "HTML",
          reply_markup: keyboard,
        })
        if (photoOutcome.ok) return photoOutcome
      }
      return call(ctx.accessToken, "sendMessage", {
        chat_id: ctx.recipientId,
        text: caption,
        parse_mode: "HTML",
        reply_markup: keyboard,
      })
    },
    async sendMedia(ctx, media, caption) {
      if (!ctx.recipientId) return { ok: false, error: "missing_chat" }
      const kind = TELEGRAM_MEDIA[media.type] || "photo"
      return call(ctx.accessToken, `send${kind[0].toUpperCase()}${kind.slice(1)}`, {
        chat_id: ctx.recipientId,
        [kind]: media.url,
        caption,
      })
    },
    async typing(ctx) {
      if (!ctx.recipientId) return
      await call(ctx.accessToken, "sendChatAction", { chat_id: ctx.recipientId, action: "typing" })
    },
    async profile(ctx, externalId) {
      const result = await postJson(fetchImpl, `https://api.telegram.org/bot${ctx.accessToken}/getUserProfilePhotos`, { user_id: Number(externalId), limit: 1 })
      const sizes = result.json?.ok ? result.json.result?.photos?.[0] : null
      if (!Array.isArray(sizes) || !sizes.length) return null
      // A medium size is plenty for a 40px avatar; the file id is stored, never a token-bearing URL.
      const pick = sizes[Math.min(1, sizes.length - 1)]
      return pick?.file_id ? { picture: `tg:${pick.file_id}` } : null
    },
    async markSeen() {
      return undefined
    },
  }
}

/** Website chat deliveries are rows in `messages`. The widget polls them. */
export function createWebchatAdapter(): ChannelAdapter {
  const ok = async (): Promise<SendOutcome> => ({ ok: true, id: `webchat_${Date.now()}` })
  return {
    channel: "webchat",
    messagingWindowMs: null,
    supportsHumanAgent: false,
    sendText: ok,
    sendCard: ok,
    sendMedia: ok,
    sendList: ok,
    privateReply: ok,
    markSeen: async () => undefined,
    typing: async () => undefined,
  }
}

export function createInstagramAdapter(fetchImpl?: FetchLike): ChannelAdapter {
  return createMetaAdapter({
    channel: "instagram",
    graphBase: INSTAGRAM_GRAPH_BASE,
    supportsHumanAgent: true,
    fetchImpl: fetchImpl || defaultFetch(),
    commentReplyPath: "replies",
  })
}

export function createMessengerAdapter(fetchImpl?: FetchLike): ChannelAdapter {
  return createMetaAdapter({
    channel: "messenger",
    graphBase: FACEBOOK_GRAPH_BASE,
    supportsHumanAgent: true,
    fetchImpl: fetchImpl || defaultFetch(),
    commentReplyPath: "comments",
  })
}

const instagram = createInstagramAdapter()
const messenger = createMessengerAdapter()
const telegram = createTelegramAdapter()
const webchat = createWebchatAdapter()

/** Register a channel here. The matcher and the inbox only call `getAdapter`. */
export const channelAdapters = {
  instagram,
  messenger,
  facebook: messenger,
  telegram,
  webchat,
} as const

export function getAdapter(channel: string): ChannelAdapter | null {
  if (channel in channelAdapters) return channelAdapters[channel as keyof typeof channelAdapters]
  return null
}
