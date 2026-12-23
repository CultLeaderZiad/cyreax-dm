/** Conversations by weekday (0 = Sunday) and hour, in the viewer's own time zone. */
export interface BusyHours {
  grid: number[][]
  max: number
  total: number
  peak: { day: number; hour: number; count: number } | null
}

export function busyHours(timestamps: string[]): BusyHours {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0))
  let total = 0
  for (const value of timestamps) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) continue
    grid[date.getDay()][date.getHours()] += 1
    total += 1
  }
  let peak: BusyHours["peak"] = null
  grid.forEach((hours, day) =>
    hours.forEach((count, hour) => {
      if (count > (peak?.count ?? 0)) peak = { day, hour, count }
    }),
  )
  return { grid, max: (peak as BusyHours["peak"])?.count ?? 0, total, peak }
}

/** Change against the period before, as a whole percent. Null when there is nothing to compare with. */
export function percentChange(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}
