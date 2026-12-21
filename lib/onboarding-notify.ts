import { sendEmail } from "@/lib/email-provider"
import { BRAND } from "@/lib/brand"

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string)

/**
 * Tells the admin a new customer submitted their details, so the accounts can be
 * connected by hand. Best effort: the admin page and its badge are the source of
 * truth, so a mail failure never fails the customer's request. The email holds
 * no token or other secret, only who it is and where to look.
 */
export async function notifyAdminOfOnboarding(input: { name: string; company: string | null; email: string | null }): Promise<void> {
  const to = process.env.ADMIN_NOTIFY_EMAIL || BRAND.emails.support
  if (!to) return
  try {
    await sendEmail({
      to,
      subject: `New customer to connect: ${input.name.slice(0, 80)}`,
      html: `<p><strong>${esc(input.name)}</strong>${input.company ? ` (${esc(input.company)})` : ""}${input.email ? `, ${esc(input.email)}` : ""} submitted their account details.</p><p>Open <strong>Admin &rarr; Onboarding</strong> to connect their accounts and send the access link.</p>`,
    })
  } catch {
    // ignored on purpose, see above
  }
}

/** A customer has paid and waits for the admin to approve access. Best effort, no secrets. */
export async function notifyAdminOfAccessRequest(input: { email: string | null }): Promise<void> {
  const to = process.env.ADMIN_NOTIFY_EMAIL || BRAND.emails.support
  if (!to) return
  try {
    await sendEmail({
      to,
      subject: `A customer paid and needs access approval${input.email ? `: ${input.email.slice(0, 80)}` : ""}`,
      html: `<p>${input.email ? `<strong>${esc(input.email)}</strong> ` : "A customer "}paid and is waiting for you to approve access.</p><p>Open <strong>Admin &rarr; Onboarding</strong> and press <strong>Approve access</strong>. They can then send their account details.</p>`,
    })
  } catch {
    // ignored on purpose
  }
}

/**
 * Tells the CUSTOMER what to do next when the admin moves them along, so they
 * do not have to keep the dashboard open. Best effort and secret-free: the
 * mail only points at the dashboard and the connection guide.
 */
export async function notifyCustomerOfOnboardingStep(input: { email: string | null; step: "access_granted" | "link_sent"; note?: string | null }): Promise<void> {
  if (!input.email) return
  const base = BRAND.appUrl.replace(/\/+$/, "")
  const note = input.note ? `<p>${esc(input.note)}</p>` : ""
  const content =
    input.step === "access_granted"
      ? {
          subject: `Your ${BRAND.name} account is approved: send your details`,
          html: `<p>Your payment is confirmed and your account is approved.</p><p>Open your dashboard and send us your Instagram username, Facebook Page ID and, if you want one, your Telegram bot token. A Telegram bot starts working the moment you send it.</p><p><a href="${base}/dashboard">Open my dashboard</a> &middot; <a href="${base}/guides/connect">How to find these details</a></p>${note}`,
        }
      : {
          subject: `Accept our invitation to finish connecting ${BRAND.name}`,
          html: `<p>We have sent you an invitation. Open Instagram and Facebook, find it in your notifications and accept it. Then open your dashboard and press Connect.</p><p><a href="${base}/dashboard">Open my dashboard</a> &middot; <a href="${base}/guides/connect">Need help?</a></p>${note}`,
        }
  try {
    await sendEmail({ to: input.email, ...content })
  } catch {
    // ignored on purpose: the dashboard banner is the source of truth
  }
}
