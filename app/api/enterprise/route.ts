export const dynamic = 'force-dynamic'
import { NextResponse } from "next/server"
import { clientIpFromHeaders, takeRateSlots } from "@/lib/rate-limit"
import { getSupabaseBypassClient, getSupabaseServerClient } from "@/lib/supabase-server"

export async function POST(req: Request) {
  try {
    const supabase = await getSupabaseServerClient()
    
    // We optionally get the user session
    const { data: { user } } = await supabase.auth.getUser()
    const account_id = user?.id || null

    const body = await req.json().catch(() => ({}))
    const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "")
    const full_name = text(body.full_name, 120)
    const email = text(body.email, 254)
    const company = text(body.company, 160) || null
    const needs_description = text(body.needs_description, 4000) || null

    if (!full_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Name and email are required" }, { status: 400 })
    }

    // The table has no public policies, so only the server may write to it.
    const db = await getSupabaseBypassClient()
    if (!(await takeRateSlots(db, [{ key: `abuse:enterprise:ip:${clientIpFromHeaders(req.headers)}`, limit: 5, windowSeconds: 3600 }]))) {
      return NextResponse.json({ error: "Too many requests. Please try again in an hour." }, { status: 429 })
    }
    const { error } = await db.from("enterprise_inquiries").insert({
      account_id,
      full_name,
      email,
      company,
      needs_description
    })

    if (error) {
      console.error("Error creating enterprise inquiry:", error)
      return NextResponse.json({ error: "Failed to submit inquiry. Please try again later." }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error("Enterprise inquiry error:", err)
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
  }
}

