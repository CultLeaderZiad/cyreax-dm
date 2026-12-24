/** Ends the session, then loads the login page fresh so nothing from the account stays in memory. */
export async function signOut(everywhere = false): Promise<boolean> {
  const response = await fetch(`/api/auth/logout${everywhere ? "?everywhere=1" : ""}`, { method: "POST", credentials: "same-origin" }).catch(() => null)
  if (!response?.ok) return false
  try {
    localStorage.removeItem("ig_account_id")
    localStorage.removeItem("ig_user_id")
  } catch {
    // Storage is blocked: nothing was kept there.
  }
  window.location.replace("/login")
  return true
}
