export const dynamic = 'force-dynamic'
import { type NextRequest, NextResponse } from "next/server"
import { getSessionUser } from "@/lib/auth"
import { getSupabaseBypassClient } from "@/lib/supabase-server"

export async function PUT(request: NextRequest) {
  try {
    const account = await getSessionUser(request)
    if (!account) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (account.is_banned) {
      return NextResponse.json({ error: "Forbidden", is_banned: true }, { status: 403 })
    }

    const body = await request.json()
    // The photo has its own route (/api/user/avatar), which checks the file.
    const full_name = typeof body?.full_name === "string" ? body.full_name.trim().slice(0, 80) : ""
    if (!full_name) return NextResponse.json({ error: "Enter your name." }, { status: 400 })
    const updates = { full_name }

    const adminSupabase = await getSupabaseBypassClient()

    const { error } = await adminSupabase
      .from("accounts")
      .update(updates)
      .eq("id", account.id)

    if (error) {
      console.error("[Profile Update] DB Error:", error)
      return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
    }

    return NextResponse.json({ success: true, updates })
  } catch (error) {
    console.error("[Profile Update] Server Error:", error)
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}

