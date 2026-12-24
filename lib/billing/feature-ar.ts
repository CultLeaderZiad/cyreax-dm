/** Arabic noun after a number: 1, 2, 3 to 10, and 11 or more each take a different form. */
function counted(n: number, shown: string, [one, two, few, many]: [string, string, string, string]): string {
  if (n === 1) return one
  if (n === 2) return two
  const rest = n % 100
  return `${shown} ${rest >= 3 && rest <= 10 ? few : many}`
}

const NOUNS: Record<string, { forms: [string, string, string, string]; unlimited: string }> = {
  channel: { forms: ["قناة واحدة", "قناتين", "قنوات", "قناة"], unlimited: "قنوات بلا حدود" },
  contact: { forms: ["جهة اتصال واحدة", "جهتين اتصال", "جهات اتصال", "جهة اتصال"], unlimited: "جهات اتصال بلا حدود" },
  "client workspace": { forms: ["مساحة عمل واحدة لعميل", "مساحتين عمل للعملاء", "مساحات عمل للعملاء", "مساحة عمل للعملاء"], unlimited: "مساحات عمل للعملاء بلا حدود" },
  "team seat": { forms: ["عضو واحد في الفريق", "عضوين في الفريق", "أعضاء في الفريق", "عضو في الفريق"], unlimited: "أعضاء فريق بلا حدود" },
}

const MONTHLY: Record<string, { forms: [string, string, string, string]; unlimited: string }> = {
  "AI replies": { forms: ["رد واحد بالذكاء الاصطناعي", "ردين بالذكاء الاصطناعي", "ردود بالذكاء الاصطناعي", "رد بالذكاء الاصطناعي"], unlimited: "ردود بالذكاء الاصطناعي بلا حدود" },
  "AI insights & agent requests": { forms: ["طلب واحد للتحليلات والوكيل الذكي", "طلبين للتحليلات والوكيل الذكي", "طلبات للتحليلات والوكيل الذكي", "طلب للتحليلات والوكيل الذكي"], unlimited: "طلبات للتحليلات والوكيل الذكي بلا حدود" },
  broadcasts: { forms: ["رسالة جماعية واحدة", "رسالتين جماعيتين", "رسائل جماعية", "رسالة جماعية"], unlimited: "رسائل جماعية بلا حدود" },
}

const FIXED: Record<string, string> = {
  "Daily AI recommendations": "اقتراحات يومية من الذكاء الاصطناعي",
  "Weekly AI recommendations": "اقتراحات أسبوعية من الذكاء الاصطناعي",
  "AI Growth Agent": "وكيل النمو الذكي",
  "Public API": "API عام",
  "White-label and client reports": "علامتك التجارية وتقارير للعملاء",
}

/** Arabic for a line made by describeEntitlements() in plans.ts, or null if it is not one of them. */
export function featureLineAr(line: string): string | null {
  if (FIXED[line]) return FIXED[line]
  const m = line.match(/^(Unlimited|[\d,]+) (.+?)( \/ month)?$/)
  if (!m) return null
  const word = m[3] ? MONTHLY[m[2]] : NOUNS[m[2]] || NOUNS[m[2].replace(/s$/, "")]
  if (!word) return null
  const text = m[1] === "Unlimited" ? word.unlimited : counted(Number(m[1].replace(/,/g, "")), m[1], word.forms)
  return m[3] ? `${text} / شهر` : text
}
