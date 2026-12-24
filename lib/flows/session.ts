import { type NextRequest, NextResponse } from "next/server"
import { forbidBelow, requireSessionUser } from "@/lib/auth"
import type { WorkspaceRole } from "@/lib/workspace-access"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { ensureTenantProfile } from "@/lib/tenant-user"

/** `minimum` raises the role a caller needs, for example admin for API keys and payment secrets. */
export async function workspaceSession(request: NextRequest, minimum?: WorkspaceRole) {
  const result = await requireSessionUser(request)
  if (result.response) return { response: result.response as NextResponse }
  const refused = minimum ? forbidBelow(result.user.workspace_role, minimum) : null
  if (refused) return { response: refused }
  
  const supabase = await getSupabaseBypassClient()
  let userId = result.igUser?.id

  if (!userId && result.user) {
    try {
      const profile = await ensureTenantProfile(
        supabase,
        result.user,
        "workspace_managed",
        result.workspace?.id
      )
      userId = profile?.id
    } catch (e) {
      console.warn("[workspaceSession] Failed to auto-provision profile, falling back to account id:", e)
      userId = result.user.id
    }
  }

  if (!userId) {
    return { response: NextResponse.json({ error: "No workspace profile found" }, { status: 400 }) }
  }

  return {
    supabase,
    userId,
    workspaceId: result.workspace?.id || result.igUser?.workspace_id || null,
  }
}

export function isMissingTable(error: { message?: string; code?: string } | null | undefined): boolean {
  const message = error?.message || ""
  return error?.code === "42P01" || error?.code === "PGRST205" || /schema cache|does not exist|Could not find the table/i.test(message)
}
