import type { Automation } from "@/lib/types"

/** Starting points for a rule. The parts in [brackets] are for the shop to replace. */
export function ruleTemplates(language: "en" | "ar"): Array<{ id: string; about: string; rule: Partial<Automation> }> {
  const t = (ar: string, en: string) => (language === "ar" ? ar : en)
  const make = (id: string, name: string, about: string, source: "comment" | "dm", words: string, message: string, extra: Record<string, unknown> = {}) => ({
    id,
    about,
    rule: { name, platform: "instagram", trigger_source: source, trigger_type: "keyword", trigger_value: words, response_content: { message, ...extra } } as Partial<Automation>,
  })
  return [
    make("price", t("رد على السعر", "Reply to “price”"), t("حد يكتب «بكام» في كومنت، توصله الأسعار في الخاص.", "Someone comments “price” and gets the prices in private."), "comment", t("السعر, بكام", "price, how much"), t("أهلا بيك! السعر [اكتب السعر]. تحب تطلب؟", "Hi! It costs [write the price]. Would you like to order?")),
    make("ramadan", t("عرض رمضان", "Ramadan offer"), t("حد يكتب «رمضان» في كومنت، يوصله العرض.", "Someone comments “Ramadan” and gets your offer."), "comment", t("رمضان, عرض", "ramadan, offer"), t("كل سنة وإنت طيب! عرضنا في رمضان: [اكتب العرض واللينك].", "Ramadan Kareem! Our offer: [write the offer and the link].")),
    make("cod", t("تأكيد طلب الدفع عند الاستلام", "Confirm a cash order"), t("حد يكتب «تأكيد»، تطلب منه الاسم والموبايل قبل الرسالة.", "Someone writes “confirm”. You ask for their name and phone number first."), "dm", t("تأكيد, اأكد", "confirm"), t("تمام، طلبك اتأكد. هنكلمك قبل التوصيل.", "Thank you, your order is confirmed. We will call before delivery."), { lead_capture: { require_name: true, require_phone: true } }),
    make("friday", t("قايمة انتظار الجمعة البيضا", "White Friday waiting list"), t("حد يكتب «خصم» في كومنت، يتسجل عندك باسمه ورقمه.", "Someone comments “discount” and leaves their name and number."), "comment", t("خصم, الجمعة", "discount, friday"), t("سجلناك. أول ما الخصومات تبدأ هنبعتلك.", "You are on the list. We will message you when the discounts start."), { lead_capture: { require_name: true, require_phone: true } }),
  ]
}
