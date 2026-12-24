export const MIN_PASSWORD = 8

/** The auth provider's error, as a sentence that says what to do. Each one has an Arabic entry. */
export function authErrorText(error: { code?: string; message?: string; status?: number }, tr: (text: string) => string): string {
  const code = error.code || ""
  const message = error.message || ""
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) return tr("The email or password is not right. If you signed up with Google, use the Google button.")
  if (code === "email_not_confirmed" || /not confirmed/i.test(message)) return tr("Confirm your email first. Open the link we sent you.")
  if (code === "user_already_exists" || code === "email_exists" || /already registered/i.test(message)) return tr("You already have an account with this email. Sign in instead.")
  if (code === "weak_password" || /password should/i.test(message)) return tr("Choose a stronger password: at least 8 characters, and not one that is easy to guess.")
  if (code === "same_password") return tr("The new password must be different from the old one.")
  if (code === "reauthentication_needed") return tr("For your safety, sign out, sign in again, then change the password.")
  if (code.startsWith("over_") || error.status === 429) return tr("Too many attempts. Wait a few minutes, then try again.")
  return tr("Something went wrong. Please try again.")
}
