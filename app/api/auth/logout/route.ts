export const dynamic = 'force-dynamic'
import { type NextRequest, NextResponse } from "next/server"
import { getSupabaseServerClient } from "@/lib/supabase-server"
import { WORKSPACE_COOKIE } from "@/lib/workspace-access"

/**
 * POST /api/auth/logout
 * Ends this device's session. `?everywhere=1` ends every session of the account.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseServerClient()
    await supabase.auth.signOut({ scope: request.nextUrl.searchParams.get("everywhere") === "1" ? "global" : "local" })
  } catch (e) {
    console.error("[auth/logout] Failed to delete session:", e)
  }

  const response = NextResponse.json({ success: true })
  // Also clear the legacy cookie just in case
  response.cookies.set("insta_session", "", {
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  })
  for (const name of [WORKSPACE_COOKIE, "helixa_workspace"]) response.cookies.set(name, "", {
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  })
  return response
}

