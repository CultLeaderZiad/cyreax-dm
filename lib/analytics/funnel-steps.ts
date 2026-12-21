export interface FunnelCounts {
  triggered: number
  sent: number
  replied: number
  link_clicked: number
  leads: number
}

export interface FunnelStepView {
  key: "triggered" | "sent" | "replied" | "link_clicked" | "leads"
  label: string
  count: number
  /** Share of the first step, 0 to 100. */
  percent: number
}

const STEPS: Array<[FunnelStepView["key"], string]> = [
  ["triggered", "Comments matched"],
  ["sent", "DMs sent"],
  ["replied", "Customer replied"],
  ["link_clicked", "Link clicks"],
  ["leads", "Leads captured"],
]

/** Real funnel counts turned into display steps. Never invents numbers: no data gives an empty list. */
export function funnelSteps(counts: Partial<FunnelCounts> | null | undefined): FunnelStepView[] {
  if (!counts) return []
  const top = Math.max(counts.triggered || 0, counts.sent || 0)
  if (top <= 0) return []
  return STEPS.map(([key, label]) => {
    const count = Math.max(0, Number(counts[key] || 0))
    return { key, label, count, percent: Math.min(100, Math.round((count / top) * 100)) }
  })
}
