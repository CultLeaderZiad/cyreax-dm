export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { requireSessionUser } from "@/lib/auth"
import { assertFeature, limitPayload, PlanLimitError } from "@/lib/billing/enforce"
import { takeRateSlots } from "@/lib/rate-limit"
import { encodeImage, readImageUpload, storePublicImage } from "@/lib/storage/public-image"
import { getSupabaseBypassClient } from "@/lib/supabase-server"

/** POST (multipart, field "file"): stores a logo and returns its address. PUT /api/agency then saves it. */
export async function POST(request: NextRequest) {
  const session = await requireSessionUser(request)
  if (session.response) return session.response
  if (session.user.workspace_role && session.user.workspace_role !== "owner" && session.user.role !== "admin") {
    return NextResponse.json({ error: "Only the workspace owner can change branding" }, { status: 403 })
  }
  const supabase = await getSupabaseBypassClient()
  try {
    await assertFeature(supabase, session.user, "whiteLabel")
  } catch (error) {
    if (error instanceof PlanLimitError) return NextResponse.json(limitPayload(error), { status: 402 })
    throw error
  }
  const upload = await readImageUpload(request)
  if (!upload.ok) return NextResponse.json({ error: upload.error }, { status: upload.status })
  if (!(await takeRateSlots(supabase, [{ key: `abuse:logo:account:${session.user.id}`, limit: 20, windowSeconds: 3600 }]))) {
    return NextResponse.json({ error: "Too many uploads. Please try again in an hour." }, { status: 429 })
  }
  const image = await encodeImage(upload.bytes, "logo").catch(() => null)
  if (!image) return NextResponse.json({ error: "Upload a PNG, JPG or WebP image." }, { status: 400 })
  try {
    return NextResponse.json({ url: await storePublicImage(supabase, `logos/${session.user.id}`, image) })
  } catch (error) {
    console.error("[agency/logo] upload failed:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Could not save the logo. Please try again." }, { status: 500 })
  }
}
