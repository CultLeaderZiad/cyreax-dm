/** How long a drain may run inside a route whose maxDuration is 60s. */
export const DRAIN_BUDGET_MS = 45_000

/** Jobs handled at once inside one claimed batch. */
export const DRAIN_CONCURRENCY = 8

export function drainDeadline(from = Date.now()): number {
  return from + DRAIN_BUDGET_MS
}

export async function settleInWaves<T>(items: T[], concurrency: number, run: (item: T) => Promise<void>): Promise<void> {
  const width = Math.max(1, concurrency)
  for (let index = 0; index < items.length; index += width) {
    await Promise.allSettled(items.slice(index, index + width).map((item) => run(item)))
  }
}
