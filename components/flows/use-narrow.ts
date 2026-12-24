import { useSyncExternalStore } from "react"

export const NARROW = "(max-width: 899px)"

export function useNarrow() {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(NARROW)
      query.addEventListener("change", notify)
      return () => query.removeEventListener("change", notify)
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  )
}
