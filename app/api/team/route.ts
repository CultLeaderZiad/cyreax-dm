export const dynamic = "force-dynamic"
import { type NextRequest, NextResponse } from "next/server"
import { forbidBelow, loadWorkspaceContext } from "@/lib/auth"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { workspaceRoleFromLegacy, type WorkspaceRole } from "@/lib/workspace-access"
import { assertWithinLimit, limitPayload, PlanLimitError, resolveAccountPlan } from "@/lib/billing/enforce"
import { limitFor } from "@/lib/billing/plans"
import { BRAND } from "@/lib/brand"
import { sendEmail } from "@/lib/email-provider"
import { generateEmailHtml } from "@/lib/email-templates"
import { escapeHtml, takeRateSlots } from "@/lib/rate-limit"

// agency_team_members only accepts these three levels.
const LEVEL: Record<string, string> = { admin: "admin", member: "editor", "client-viewer": "viewer" }

async function emailInvite(to: string, workspaceName: string): Promise<boolean> {
  const name = escapeHtml(workspaceName)
  const subject = `You are invited to join ${workspaceName.replace(/[\r\n]+/g, " ")} on ${BRAND.name}`
  const sent = await sendEmail({
    to,
    subject,
    html: generateEmailHtml({
      template: "announcement",
      subject: escapeHtml(subject),
      heading: `Join ${name}`,
      subheading: `You have been invited to work in ${name} on ${BRAND.name}.`,
      bodyText: "Sign in or create an account with this email address, then accept the invitation at the top of the page.",
      ctaText: "Open the invitation",
      ctaUrl: `${BRAND.appUrl}/dashboard`,
    }),
  }).catch(() => null)
  return Boolean(sent?.success)
}

export async function GET(request: NextRequest) {
  const session = await loadWorkspaceContext(request)
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.denied) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const supabase = await getSupabaseBypassClient()
  const plan = await resolveAccountPlan(supabase, session.account)
  const seatLimit = limitFor(plan, "seats")
  if (session.workspace) {
    const members = await listWorkspaceMembers(supabase, session.workspace.id)
    if (members) {
      return NextResponse.json({ members, limit: seatLimit < 0 ? null : seatLimit, workspaceId: session.workspace.id })
    }
  }

  const agencyId = session.workspace?.ownerAccountId || session.account.id
  const { data, error } = await supabase.from("agency_team_members").select("*").eq("agency_account_id", agencyId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ members: (data || []).map((row: any) => ({ ...row, email: row.member_email, role: workspaceRoleFromLegacy(row.permission_level) })), limit: seatLimit < 0 ? null : seatLimit })
}

export async function POST(request: NextRequest) {
  const session = await loadWorkspaceContext(request)
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.denied) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const roleDenied = forbidBelow(session.account.workspace_role, "admin")
  if (roleDenied) return roleDenied

  const agencyId = session.workspace?.ownerAccountId || session.account.id
  const workspaceId = session.workspace?.id || null

  try {
    const body = await request.json()
    const permission_level = body.permission_level
    const email = String(body.email || "").trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 })
    }
    const role = workspaceRoleFromLegacy(permission_level)
    if (role === "owner") {
      return NextResponse.json({ error: "The owner role cannot be invited" }, { status: 400 })
    }

    const supabase = await getSupabaseBypassClient()
    try {
      await assertWithinLimit(supabase, session.account, "seats", 1, workspaceId)
    } catch (error) {
      if (error instanceof PlanLimitError) return NextResponse.json(limitPayload(error), { status: 402 })
      throw error
    }

    if (!(await takeRateSlots(supabase, [{ key: `abuse:team-invite:account:${session.account.id}`, limit: 30, windowSeconds: 3600 }]))) {
      return NextResponse.json({ error: "Too many invites. Please try again in an hour." }, { status: 429 })
    }

    const { data: memberAcc } = await supabase.from("accounts").select("id").eq("email", email).maybeSingle()

    if (memberAcc?.id && workspaceId) {
      const already = await supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("account_id", memberAcc.id).maybeSingle()
      if (already.data) return NextResponse.json({ error: "This person is already on the team" }, { status: 409 })
    }

    const row: Record<string, unknown> = {
      agency_account_id: agencyId,
      member_account_id: memberAcc?.id || null,
      member_email: email,
      status: "invited",
      permission_level: LEVEL[role],
    }
    if (workspaceId) row.workspace_id = workspaceId

    let inserted = await supabase.from("agency_team_members").insert(row).select().single()
    if (inserted.error && workspaceId && /workspace_id/i.test(inserted.error.message || "")) {
      delete row.workspace_id
      inserted = await supabase.from("agency_team_members").insert(row).select().single()
    }
    if (inserted.error) {
      if (inserted.error.code === "23505") return NextResponse.json({ error: "User is already invited" }, { status: 409 })
      throw inserted.error
    }

    const emailSent = await emailInvite(email, session.workspace?.name || BRAND.name)
    return NextResponse.json({ member: { ...inserted.data, email, role }, emailSent })
  } catch (err: any) {
    console.error("Team invite error", err)
    return NextResponse.json({ error: err.message || "Failed to invite" }, { status: 500 })
  }
}

/**
 * PATCH /api/team  { id, role } changes a role; { id, resend: true } emails a
 * pending invite again. `id` is `<workspace>:<account>` for a member, or the
 * invite id. Accepting an invite is POST /api/team/accept.
 */
export async function PATCH(request: NextRequest) {
  const session = await loadWorkspaceContext(request)
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.denied) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const roleDenied = forbidBelow(session.account.workspace_role, "admin")
  if (roleDenied) return roleDenied

  const body = await request.json().catch(() => ({}))
  const id = String(body.id || "")
  if (!id) return NextResponse.json({ error: "Missing member ID" }, { status: 400 })
  const agencyId = session.workspace?.ownerAccountId || session.account.id
  const supabase = await getSupabaseBypassClient()

  if (body.resend) {
    const { data: invite } = await supabase
      .from("agency_team_members")
      .select("member_email")
      .eq("id", id)
      .eq("agency_account_id", agencyId)
      .eq("status", "invited")
      .maybeSingle()
    if (!invite) return NextResponse.json({ error: "Invite not found" }, { status: 404 })
    if (!(await takeRateSlots(supabase, [{ key: `abuse:team-invite:account:${session.account.id}`, limit: 30, windowSeconds: 3600 }]))) {
      return NextResponse.json({ error: "Too many invites. Please try again in an hour." }, { status: 429 })
    }
    return NextResponse.json({ emailSent: await emailInvite(invite.member_email, session.workspace?.name || BRAND.name) })
  }

  const role = workspaceRoleFromLegacy(body.role)
  if (!body.role || role === "owner") return NextResponse.json({ error: "Choose a valid role" }, { status: 400 })

  if (id.includes(":")) {
    const [workspaceId, accountId] = id.split(":")
    if (!session.workspace || workspaceId !== session.workspace.id || !accountId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const { data, error } = await supabase
      .from("workspace_members")
      .update({ role })
      .eq("workspace_id", workspaceId)
      .eq("account_id", accountId)
      .neq("role", "owner")
      .select("account_id")
    if (error) return NextResponse.json({ error: "Could not change the role. Please try again." }, { status: 500 })
    if (!data?.length) return NextResponse.json({ error: "Member not found" }, { status: 404 })
    await supabase.from("agency_team_members").update({ permission_level: LEVEL[role] }).eq("agency_account_id", agencyId).eq("member_account_id", accountId)
    return NextResponse.json({ success: true })
  }

  const { data, error } = await supabase
    .from("agency_team_members")
    .update({ permission_level: LEVEL[role] })
    .eq("id", id)
    .eq("agency_account_id", agencyId)
    .eq("status", "invited")
    .select("id")
  if (error) return NextResponse.json({ error: "Could not change the role. Please try again." }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: "Invite not found" }, { status: 404 })
  return NextResponse.json({ success: true })
}

export async function DELETE(request: NextRequest) {
  const session = await loadWorkspaceContext(request)
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.denied) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const roleDenied = forbidBelow(session.account.workspace_role, "admin")
  if (roleDenied) return roleDenied

  const agencyId = session.workspace?.ownerAccountId || session.account.id

  try {
    const memberId = new URL(request.url).searchParams.get("id")
    if (!memberId) return NextResponse.json({ error: "Missing member ID" }, { status: 400 })

    const supabase = await getSupabaseBypassClient()
    if (memberId.includes(":") && session.workspace) {
      const [workspaceId, accountId] = memberId.split(":")
      if (workspaceId !== session.workspace.id || !accountId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
      const { data: membership } = await supabase
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", workspaceId)
        .eq("account_id", accountId)
        .maybeSingle()
      if (membership?.role === "owner") {
        return NextResponse.json({ error: "The workspace owner cannot be removed" }, { status: 403 })
      }
      const { error } = await supabase
        .from("workspace_members")
        .delete()
        .eq("workspace_id", workspaceId)
        .eq("account_id", accountId)
      if (error) throw error
      await supabase
        .from("agency_team_members")
        .delete()
        .eq("member_account_id", accountId)
        .eq("agency_account_id", agencyId)
      return NextResponse.json({ success: true })
    }

    const { error } = await supabase
      .from("agency_team_members")
      .delete()
      .eq("id", memberId)
      .eq("agency_account_id", agencyId)
    if (error) throw error
    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to remove member" }, { status: 500 })
  }
}

async function listWorkspaceMembers(supabase: any, workspaceId: string) {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("workspace_id, account_id, role, created_at")
    .eq("workspace_id", workspaceId)
  if (error) {
    if (/schema cache|does not exist|Could not find/i.test(error.message || "")) return null
    throw error
  }
  const ids = (data || []).map((row: any) => row.account_id)
  const accounts = ids.length
    ? await supabase.from("accounts").select("id, email, full_name, profile_picture_url").in("id", ids)
    : { data: [] }
  const accountById = new Map<string, any>((accounts.data || []).map((row: any) => [row.id, row]))
  const active = (data || []).map((row: any) => ({
    id: `${row.workspace_id}:${row.account_id}`,
    email: accountById.get(row.account_id)?.email || "",
    name: accountById.get(row.account_id)?.full_name || null,
    photo: accountById.get(row.account_id)?.profile_picture_url || null,
    permission_level: row.role as WorkspaceRole,
    role: row.role,
    status: "active",
  }))

  const pending = await supabase
    .from("agency_team_members")
    .select("id, member_email, permission_level, status")
    .eq("workspace_id", workspaceId)
    .eq("status", "invited")
  const invited = (pending.data || []).map((row: any) => ({ id: row.id, email: row.member_email, permission_level: row.permission_level, role: workspaceRoleFromLegacy(row.permission_level), status: "invited" }))
  return [...active, ...invited]
}
