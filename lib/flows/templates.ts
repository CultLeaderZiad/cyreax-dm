import { arrange } from "./edit"
import type { FlowGraph, FlowNode, FlowNodeType, FlowTrigger } from "./types"

export type FlowLanguage = "en" | "ar"

export interface FlowTemplate {
  id: string
  name: string
  channel: string
  about: string
  graph: FlowGraph
}

const step = (id: string, type: FlowNodeType, data: Record<string, unknown> = {}): FlowNode => ({ id, type, position: { x: 0, y: 0 }, data })
const start = (trigger: FlowTrigger) => step("trigger", "trigger", { trigger })
const say = (id: string, text: string) => step(id, "send_message", { text, waitFor: "none", buttons: [], quickReplies: [] })
const ask = (id: string, text: string, answers: Array<[payload: string, title: string, keywords: string]>) =>
  step(id, "send_message", { text, waitFor: "button", quickReplies: [], buttons: answers.map(([payload, title, keywords]) => ({ payload, title, keywords })) })

function build(nodes: FlowNode[], links: Array<[source: string, target: string, handle?: string]>): FlowGraph {
  return arrange({ nodes, edges: links.map(([source, target, handle = "default"]) => ({ id: `${source}-${handle}-${target}`, source, target, sourceHandle: handle })) })
}

/**
 * Complete, working flows. Anything only the shop knows is written in [square brackets],
 * and the editor does not publish until those parts are replaced (see findGaps).
 */
export function flowTemplates(language: FlowLanguage): FlowTemplate[] {
  const t = (ar: string, en: string) => (language === "ar" ? ar : en)
  return [
    {
      id: "comment-price",
      name: t("كومنت بيوصّل السعر في الخاص", "Comment to price in private"),
      channel: "instagram",
      about: t("حد يكتب «السعر» على بوست. ترد على الكومنت، وتبعتله السعر والمقاسات في الخاص.", "Someone comments “price” on a post. You reply to the comment, then send the price and sizes in private."),
      graph: build(
        [
          start({ type: "comment", match: "keyword", keywords: t("السعر, بكام", "price, how much"), anyPost: true }),
          step("reply", "public_reply", { variants: [t("بعتنالك التفاصيل في الخاص", "Sent you the details in a message"), t("شوف رسايلك، بعتنالك كل حاجة", "Check your messages, it is all there")] }),
          ask("menu", t("أهلا بيك! تحب تعرف إيه؟", "Hi! What would you like to know?"), [["price", t("السعر", "Price"), t("بكام, كام", "how much, cost")], ["sizes", t("المقاسات", "Sizes"), t("مقاس", "size")]]),
          say("price-answer", t("السعر [اكتب السعر] جنيه.", "It costs [write the price].")),
          say("sizes-answer", t("المقاسات المتاحة: [اكتب المقاسات].", "Available sizes: [write the sizes].")),
        ],
        [["trigger", "reply"], ["reply", "menu"], ["menu", "price-answer", "price"], ["menu", "sizes-answer", "sizes"]],
      ),
    },
    {
      id: "questions",
      name: t("رد على الأسئلة المتكررة", "Answer common questions"),
      channel: "messenger",
      about: t("أي حد يبعت رسالة يشوف قايمة: الشحن، والاسترجاع، والدفع. وكل زرار بيرد لوحده.", "Anyone who writes sees a menu: delivery, returns and payment. Each button answers by itself."),
      graph: build(
        [
          start({ type: "keyword_dm", match: "reply_all", keywords: "" }),
          ask("menu", t("أهلا بيك! نقدر نساعدك في إيه؟", "Hi! How can we help?"), [["delivery", t("الشحن", "Delivery"), t("توصيل, شحن", "shipping")], ["returns", t("الاسترجاع", "Returns"), t("ارجع, استبدال", "refund, exchange")], ["payment", t("الدفع", "Payment"), t("ادفع, كاش", "pay, cash")]]),
          say("delivery-answer", t("التوصيل بياخد [كام يوم]، وبيكلف [المبلغ].", "Delivery takes [how many days] and costs [amount].")),
          say("returns-answer", t("تقدر ترجّع خلال [كام يوم].", "You can return it within [how many days].")),
          say("payment-answer", t("تقدر تدفع بـ [طرق الدفع].", "You can pay with [payment methods].")),
        ],
        [["trigger", "menu"], ["menu", "delivery-answer", "delivery"], ["menu", "returns-answer", "returns"], ["menu", "payment-answer", "payment"]],
      ),
    },
    {
      id: "order",
      name: t("فين طلبي؟", "Where is my order?"),
      channel: "instagram",
      about: t("تطلب منه رقم الطلب، وبعدها تحوّله لحد من فريقك ومعاه الرقم.", "Asks for the order number, then passes the chat to someone on your team with the number in it."),
      graph: build(
        [
          start({ type: "keyword_dm", match: "keyword", keywords: t("طلبي, الأوردر, الشحنة", "my order, track, where is") }),
          step("ask", "send_message", { text: t("ابعتلنا رقم الطلب أو رقم الموبايل اللي طلبت بيه.", "Please send your order number, or the phone number you ordered with."), waitFor: "reply", buttons: [], quickReplies: [] }),
          say("thanks", t("تمام، حد من الفريق هيراجعه ويرد عليك هنا.", "Thank you. Someone from the team will check it and reply here.")),
          step("person", "handoff"),
        ],
        [["trigger", "ask"], ["ask", "thanks"], ["thanks", "person"]],
      ),
    },
    {
      id: "booking",
      name: t("حجز", "Booking"),
      channel: "instagram",
      about: t("يختار الميعاد اللي يناسبه، ويتحط عليه تاج «حجز»، وحد من فريقك يأكد معاه.", "They choose a time of day, get the tag “booking”, and someone on your team confirms with them."),
      graph: build(
        [
          start({ type: "keyword_dm", match: "keyword", keywords: t("حجز, احجز, ميعاد", "book, booking, appointment") }),
          ask("time", t("يناسبك إمتى؟", "When suits you?"), [["morning", t("الصبح", "Morning"), t("صباح", "am")], ["evening", t("بالليل", "Evening"), t("مساء", "pm")]]),
          step("morning-tag", "add_tag", { tags: [t("حجز صباحي", "morning booking")] }),
          step("evening-tag", "add_tag", { tags: [t("حجز مسائي", "evening booking")] }),
          say("morning-answer", t("تمام، هنأكد معاك ميعاد الصبح هنا.", "Great, we will confirm a morning time with you here.")),
          say("evening-answer", t("تمام، هنأكد معاك ميعاد بالليل هنا.", "Great, we will confirm an evening time with you here.")),
          step("morning-person", "handoff"),
          step("evening-person", "handoff"),
        ],
        [["trigger", "time"], ["time", "morning-tag", "morning"], ["time", "evening-tag", "evening"], ["morning-tag", "morning-answer"], ["evening-tag", "evening-answer"], ["morning-answer", "morning-person"], ["evening-answer", "evening-person"]],
      ),
    },
  ]
}
