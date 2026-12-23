const KEY = "cyreax-stale-build-reload"

/**
 * A tab opened before a deploy asks for script files the new build no longer
 * serves. Reload once to pick up the current build. Returns true when a reload
 * was started; the time guard stops a real outage from reloading forever.
 */
export function reloadIfStaleBuild(error: Error): boolean {
  const stale =
    error.name === "ChunkLoadError" ||
    /loading (css )?chunk|dynamically imported module|importing a module script failed/i.test(error.message)
  if (!stale) return false
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}
