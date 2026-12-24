export const dynamic = "force-dynamic"
import { type NextRequest, NextResponse } from "next/server"
import { requireUser } from "@/lib/auth"
import { getSupabaseBypassClient } from "@/lib/supabase-server"

/**
 * GET /api/team/invites
 * Pending invitations addressed to the logged-in account. These do not grant
 * access until POST /api/team/accept.
 */
export async function GET(request: NextRequest) {
  const result = await requireUser(request)
  if (result.response) return result.response

  const email = result.user.email?.trim()
  if (!email) return NextResponse.json({ invites: [] })

  const supabase = await getSupabaseBypassClient()
  const { data, error } = await supabase
    .from("agency_team_members")
    .select("id, member_email, permission_level, status, invited_at, agency_account_id, workspace_id")
    .eq("status", "invited")
    .ilike("member_email", email.replace(/([%_\\])/g, "\\$1"))

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const rows = (data || []).filter((row) => row.member_email?.toLowerCase() === email.toLowerCase())
  const workspaceIds = rows.map((row) => row.workspace_id).filter(Boolean)
  const named = workspaceIds.length ? await supabase.from("workspaces").select("id, name").in("id", workspaceIds) : { data: [] }
  const nameById = new Map((named.data || []).map((row: { id: string; name: string }) => [row.id, row.name]))
  return NextResponse.json({
    invites: rows.map((row) => ({ id: row.id, role: row.permission_level, workspace_name: nameById.get(row.workspace_id) || null })),
  })
}
