import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * One free trial per person. Every new account row starts with a trial, so
 * the check runs on the server the first time an account is used, where a
 * script that signs up directly with the auth provider cannot skip it.
 */

/** Throwaway inboxes. Not exhaustive: it stops the common ones. */
const DISPOSABLE = new Set([
  "10minutemail.com", "10minutemail.net", "20minutemail.com", "burnermail.io", "discard.email", "dispostable.com",
  "dropmail.me", "emailondeck.com", "fakeinbox.com", "fakemail.net", "getairmail.com", "getnada.com",
  "grr.la", "guerrillamail.biz", "guerrillamail.com", "guerrillamail.de", "guerrillamail.info", "guerrillamail.net",
  "guerrillamail.org", "guerrillamailblock.com", "harakirimail.com", "inboxkitten.com", "mail-temp.com", "mailcatch.com",
  "maildrop.cc", "mailinator.com", "mailnesia.com", "mailnull.com", "mailsac.com", "mintemail.com", "moakt.com",
  "mohmal.com", "mytemp.email", "nada.email", "sharklasers.com", "spam4.me", "spamgourmet.com", "temp-mail.io",
  "temp-mail.org", "tempail.com", "tempmail.com", "tempmail.dev", "tempmail.net", "tempmail.plus", "tempmailo.com",
  "tempr.email", "throwawaymail.com", "trashmail.com", "trashmail.de", "trashmail.net", "yopmail.com", "yopmail.fr", "yopmail.net",
])

/** Accounts created from one address in a day before the admin is told. Shared offices and mobile networks are normal, so this flags and never blocks. */
export const ACCOUNTS_PER_IP_FLAG = 4
const CHECK_WINDOW_MS = 7 * 86_400_000

/** The mailbox an address delivers to: a.b+shop@googlemail.com and ab@gmail.com are one person. */
export function mailboxKey(email: string): string {
  const clean = email.trim().toLowerCase()
  const at = clean.lastIndexOf("@")
  if (at < 1) return clean
  let local = clean.slice(0, at)
  let domain = clean.slice(at + 1)
  if (domain === "googlemail.com") domain = "gmail.com"
  const plus = local.indexOf("+")
  if (plus > 0) local = local.slice(0, plus)
  if (domain === "gmail.com") local = local.replace(/\./g, "")
  return `${local}@${domain}`
}

export function isDisposableEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() || ""
  const parts = domain.split(".")
  return parts.some((_, index) => DISPOSABLE.has(parts.slice(index).join(".")))
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&")

/** Accounts whose address reaches the same mailbox, once their owner has confirmed it. An unconfirmed one proves nothing. */
export async function accountsForMailbox(supabase: SupabaseClient, email: string): Promise<Array<{ id: string; email: string; created_at: string }>> {
  const key = mailboxKey(email)
  const at = key.lastIndexOf("@")
  const local = key.slice(0, at)
  const domain = key.slice(at + 1)
  // Loose in the database, exact here.
  const pattern = domain === "gmail.com"
    ? `${[...local].map(escapeLike).join("%")}%@g%mail.com`
    : `${escapeLike(local)}%@${escapeLike(domain)}`
  const { data, error } = await supabase.from("accounts").select("id, email, created_at").ilike("email", pattern).limit(200)
  if (error) throw error
  const same = (data || []).filter((row) => row.email && mailboxKey(row.email) === key).slice(0, 10)
  const confirmed = await Promise.all(same.map(async (row) => Boolean((await supabase.auth.admin.getUserById(row.id)).data?.user?.email_confirmed_at)))
  return same.filter((_, index) => confirmed[index])
}

interface GuardedAccount {
  id: string
  email?: string | null
  role?: string | null
  plan?: string | null
  trial_ends_at?: string | null
  trial_exempt?: boolean | null
  signup_ip?: string | null
  created_at?: string | null
}

/**
 * Runs once per new account (`signup_ip` marks it as done). A second account
 * for the same mailbox, or a throwaway one, keeps working but its free trial
 * is over: the customer sees the plans page. Returns the fields it changed.
 */
export async function reviewNewAccount<T extends GuardedAccount>(supabase: SupabaseClient, account: T, ip: string, nowMs = Date.now()): Promise<Partial<GuardedAccount>> {
  const createdMs = Date.parse(account.created_at || "")
  if (account.signup_ip || !account.email || account.role === "admin" || account.trial_exempt) return {}
  if (!Number.isFinite(createdMs) || nowMs - createdMs > CHECK_WINDOW_MS) return {}

  const reasons: string[] = []
  let endTrial = false
  if (isDisposableEmail(account.email)) {
    endTrial = true
    reasons.push("Throwaway email address")
  }
  const older = (await accountsForMailbox(supabase, account.email)).filter((row) => row.id !== account.id && Date.parse(row.created_at) <= createdMs)
  if (older.length) {
    endTrial = true
    reasons.push("Same mailbox as an older account")
  }
  if (ip !== "unknown") {
    const { count } = await supabase
      .from("accounts")
      .select("id", { count: "exact", head: true })
      .eq("signup_ip", ip)
      .gte("created_at", new Date(nowMs - 86_400_000).toISOString())
    if ((count || 0) >= ACCOUNTS_PER_IP_FLAG) reasons.push(`${(count || 0) + 1} accounts from one network in a day`)
  }

  const patch: Record<string, unknown> = { signup_ip: ip }
  if (reasons.length) Object.assign(patch, { is_flagged: true, flagged_reason: reasons.join(" | ") })
  // Well past the grace period, and only while it is still the automatic trial.
  if (endTrial && account.plan === "trial") patch.trial_ends_at = new Date(nowMs - 60 * 86_400_000).toISOString()
  const { error } = await supabase.from("accounts").update(patch).eq("id", account.id)
  if (error) throw error
  return patch as Partial<GuardedAccount>
}
