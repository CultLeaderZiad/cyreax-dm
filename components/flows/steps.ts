import {
  AtSign, Bot, CirclePlay, Clock, CornerDownRight, Database, GitBranch, Globe, Heart, Image, Link2,
  MessageCircle, MessageSquareText, PackageCheck, Reply, ShoppingBag, Tag, Tags, UserRound, Webhook, type LucideIcon,
} from "lucide-react"
import type { FlowNodeType, FlowTriggerType } from "@/lib/flows/types"

export const STEP_ICONS: Record<FlowNodeType, LucideIcon> = {
  trigger: CirclePlay, send_message: MessageCircle, public_reply: Reply, condition: GitBranch, add_tag: Tag, remove_tag: Tags,
  set_field: Database, smart_delay: Clock, ai_agent: Bot, handoff: UserRound, webhook: Webhook, jump: CornerDownRight,
  product_card: ShoppingBag, capture_order: PackageCheck,
}

/** Colour family of the icon tile: talking, deciding, marking, time, people. */
export const STEP_TONE: Record<FlowNodeType, string> = {
  trigger: "gold", send_message: "coral", public_reply: "sky", condition: "violet", add_tag: "green", remove_tag: "green",
  set_field: "green", smart_delay: "plain", ai_agent: "violet", handoff: "amber", webhook: "plain", jump: "plain",
  product_card: "coral", capture_order: "coral",
}

export const START_ICONS: Record<FlowTriggerType, LucideIcon> = {
  keyword_dm: MessageCircle, comment: MessageSquareText, story_reply: Image, story_mention: AtSign, story_reaction: Heart,
  ice_breaker: Reply, website_visitor: Globe, ref: Link2, order_status: PackageCheck,
}

export const STEP_GROUPS: FlowNodeType[][] = [
  ["send_message", "public_reply", "product_card", "ai_agent"],
  ["condition", "smart_delay", "add_tag", "handoff"],
  ["capture_order", "set_field", "remove_tag", "webhook", "jump"],
]

export function newStepData(type: FlowNodeType): Record<string, unknown> {
  if (type === "send_message") return { text: "", waitFor: "none", buttons: [], quickReplies: [] }
  if (type === "public_reply") return { variants: [] }
  if (type === "condition") return { label: "vip", match: "all", clauses: [{ type: "tag", tag: "vip", present: true }] }
  if (type === "add_tag" || type === "remove_tag") return { tags: [] }
  if (type === "set_field") return { key: "", value: "" }
  if (type === "smart_delay") return { delayMs: 2 * 3_600_000, respectWindow: true, skipIfReplied: true }
  if (type === "ai_agent") return { goal: "", sendReply: true }
  if (type === "handoff") return { reason: "Needs a person" }
  if (type === "webhook") return { url: "", method: "POST", body: "{\"id\":\"{{external_id}}\"}" }
  if (type === "jump") return { targetId: "" }
  if (type === "product_card") return { productIds: [], text: "" }
  if (type === "capture_order") return { productIds: [] }
  return {}
}
