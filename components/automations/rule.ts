import type { Automation, ProButton, QuickReplyOption } from "@/lib/types"

export type RuleStep = "start" | "reply" | "follow" | "details" | "message" | "more"
export type StartKind = "comment" | "dm" | "story"
export type StoryKind = "mention" | "reaction" | "reply"

export interface RuleDraft {
  name: string
  platform: string
  start: StartKind
  story: StoryKind
  words: string[]
  post: { id: string; caption?: string; image?: string } | null
  includeReplies: boolean
  publicReply: boolean
  publicReplies: string[]
  follow: boolean
  askName: boolean
  askPhone: boolean
  askEmail: boolean
  sendMessage: boolean
  type: "text" | "card" | "media"
  text: string
  cardTitle: string
  cardSubtitle: string
  cardImage: string
  cardStyle: string
  buttons: ProButton[]
  mediaUrl: string
  mediaType: "image" | "video" | "audio"
  quickReplies: QuickReplyOption[]
  versions: Array<{ id: string; text: string; weight: number }>
  delay: number
  typing: boolean
}

export const EMPTY_RULE: RuleDraft = {
  name: "", platform: "instagram", start: "comment", story: "mention", words: [], post: null, includeReplies: false,
  publicReply: true, publicReplies: [], follow: false, askName: false, askPhone: false, askEmail: false,
  sendMessage: true, type: "text", text: "", cardTitle: "", cardSubtitle: "", cardImage: "", cardStyle: "modern", buttons: [],
  mediaUrl: "", mediaType: "image", quickReplies: [], versions: [], delay: 0, typing: false,
}

const EVERYTHING = ["ALL", "ALL_COMMENTS", "ALL_MENTIONS", "ALL_REACTIONS"]

/** Where a rule can start on each platform. */
export function startsOn(platform: string): StartKind[] {
  if (platform === "instagram") return ["comment", "dm", "story"]
  if (platform === "facebook" || platform === "messenger") return ["comment", "dm"]
  return ["dm"]
}

/** The steps this rule really has, in the order the customer meets them. */
export function ruleSteps(rule: RuleDraft): RuleStep[] {
  return [
    "start",
    ...(rule.start === "comment" ? (["reply"] as const) : []),
    ...(rule.platform === "instagram" ? (["follow"] as const) : []),
    "details",
    "message",
    "more",
  ]
}

export function readRule(source: Partial<Automation>): RuleDraft {
  let content: any = source.response_content || {}
  if (typeof content === "string") {
    try { content = JSON.parse(content) } catch { content = { message: content } }
  }
  const mode = content.reply_mode || "both"
  const platform = (source.platform || "instagram").toLowerCase()
  const starts = startsOn(platform)
  const start = source.trigger_source as StartKind
  const buttons = Array.isArray(content.card?.buttons) ? content.card.buttons : []
  return {
    ...EMPTY_RULE,
    name: source.name || "",
    platform,
    start: starts.includes(start) ? start : starts[0],
    story: ["mention", "reaction", "reply"].includes(String(source.trigger_type)) ? (source.trigger_type as StoryKind) : "mention",
    words: String(source.trigger_value || source.keywords || "").split(",").map((word) => word.trim()).filter((word) => word && !EVERYTHING.includes(word.toUpperCase())),
    post: source.specific_media_id ? { id: String(source.specific_media_id) } : null,
    includeReplies: Boolean(content.include_replies),
    publicReply: mode !== "dm_only",
    publicReplies: Array.isArray(content.public_replies) ? content.public_replies : [],
    follow: Boolean(content.check_follow),
    askName: Boolean(content.lead_capture?.require_name),
    askPhone: Boolean(content.lead_capture?.require_phone),
    askEmail: Boolean(content.lead_capture?.require_email),
    sendMessage: mode !== "public_only",
    type: content.media?.url ? "media" : content.card ? "card" : "text",
    text: content.message || content.text || "",
    cardTitle: content.card?.title || "",
    cardSubtitle: content.card?.subtitle || "",
    cardImage: content.card?.image_url || "",
    cardStyle: content.card?.card_style || "modern",
    buttons: buttons.map((button: Omit<ProButton, "id">, index: number) => ({ ...button, id: `b${index}` })),
    mediaUrl: content.media?.url || "",
    mediaType: content.media?.type || "image",
    quickReplies: (Array.isArray(content.quick_replies) ? content.quick_replies : []).map((reply: QuickReplyOption, index: number) => ({ id: `q${index}`, title: reply.title, payload: reply.payload })),
    versions: (source.automation_variants || []).map((version) => ({ id: version.id, text: version.response_config?.message || version.response_config?.reply_text || "", weight: version.traffic_weight || 50 })),
    delay: Number(content.delay_seconds) || 0,
    typing: Boolean(content.typing_indicator),
  }
}

/** The step that stops this rule from working, if there is one. */
export function missingStep(rule: RuleDraft): RuleStep | null {
  if (!rule.sendMessage) return null
  if (rule.type === "text" && !rule.text.trim()) return "message"
  if (rule.type === "card" && !rule.cardTitle.trim()) return "message"
  if (rule.type === "media" && !/^https:\/\/\S+/i.test(rule.mediaUrl.trim())) return "message"
  return null
}

/** Ready rules mark what only the shop knows as [write the price]; that must not reach a customer. */
export function hasBlank(rule: RuleDraft): boolean {
  return rule.sendMessage && [rule.text, rule.cardTitle, rule.cardSubtitle, ...rule.versions.map((version) => version.text)].some((text) => /\[[^\]\n]{3,}\]/.test(text))
}

/** The body /api/automations stores. */
export function rulePayload(rule: RuleDraft, userId: string) {
  const words = rule.words.map((word) => word.trim()).filter(Boolean)
  const comment = rule.start === "comment"
  const story = rule.start === "story"
  const everything = !story && !words.length
  const content: Record<string, unknown> = { check_follow: rule.follow }
  if (rule.delay > 0) content.delay_seconds = rule.delay
  if (rule.typing) content.typing_indicator = true
  if (rule.askName || rule.askPhone || rule.askEmail) content.lead_capture = { require_email: rule.askEmail, require_name: rule.askName, require_phone: rule.askPhone }
  if (comment) {
    content.reply_mode = !rule.sendMessage ? "public_only" : rule.publicReply ? "both" : "dm_only"
    const lines = rule.publicReplies.map((line) => line.trim()).filter(Boolean)
    if (lines.length) content.public_replies = lines
    if (rule.includeReplies) content.include_replies = true
  }
  const replies = rule.quickReplies.filter((reply) => reply.title.trim())
  if (replies.length && rule.type !== "card") content.quick_replies = replies.map((reply) => ({ title: reply.title.trim(), payload: reply.payload }))
  if (rule.type === "text") content.message = rule.text
  else if (rule.type === "media") {
    content.media = { type: rule.mediaType, url: rule.mediaUrl.trim() }
    if (rule.text.trim()) content.message = rule.text
  } else {
    content.card = {
      title: rule.cardTitle,
      subtitle: rule.cardSubtitle || undefined,
      image_url: rule.cardImage || undefined,
      card_style: rule.cardStyle,
      buttons: rule.buttons.filter((button) => button.title.trim()).map((button) => (button.type === "web_url" ? { type: "web_url", title: button.title, url: (button.url || "").trim() } : { type: "postback", title: button.title, payload: button.payload })),
    }
  }
  return {
    userId,
    name: rule.name.trim(),
    platform: rule.platform,
    trigger_source: rule.start,
    trigger_type: everything ? "reply_all" : story ? rule.story : "keyword",
    trigger_value: words.length && !(story && rule.story === "mention") ? words.join(", ") : comment ? "ALL_COMMENTS" : story && rule.story === "mention" ? "ALL_MENTIONS" : story && rule.story === "reaction" ? "ALL_REACTIONS" : "ALL",
    content,
    specific_media_id: comment ? rule.post?.id || null : null,
    automation_variants: rule.versions.map((version) => ({ id: version.id.startsWith("new_") ? undefined : version.id, response_config: { message: version.text }, traffic_weight: version.weight })),
  }
}
