export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { requireUser } from "@/lib/auth"
import { takeRateSlots } from "@/lib/rate-limit"
import { encodeImage, readImageUpload, removePublicImage, storePublicImage } from "@/lib/storage/public-image"
import { getSupabaseBypassClient } from "@/lib/supabase-server"

/** POST (multipart, field "file"): replaces the caller's own profile photo. */
export async function POST(request: NextRequest) {
  const session = await requireUser(request)
  if (session.response) return session.response
  const account = session.user
  const upload = await readImageUpload(request)
  if (!upload.ok) return NextResponse.json({ error: upload.error }, { status: upload.status })

  const supabase = await getSupabaseBypassClient()
  if (!(await takeRateSlots(supabase, [{ key: `abuse:avatar:account:${account.id}`, limit: 20, windowSeconds: 3600 }]))) {
    return NextResponse.json({ error: "Too many uploads. Please try again in an hour." }, { status: 429 })
  }

  const image = await encodeImage(upload.bytes, "photo").catch(() => null)
  if (!image) return NextResponse.json({ error: "Upload a PNG, JPG or WebP image." }, { status: 400 })

  const folder = `accounts/${account.id}`
  try {
    const url = await storePublicImage(supabase, folder, image)
    const { error } = await supabase.from("accounts").update({ profile_picture_url: url }).eq("id", account.id)
    if (error) {
      await removePublicImage(supabase, url, folder)
      throw new Error(error.message)
    }
    await removePublicImage(supabase, account.profile_picture_url, folder)
    return NextResponse.json({ url })
  } catch (error) {
    console.error("[user/avatar] upload failed:", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Could not save the photo. Please try again." }, { status: 500 })
  }
}

/** DELETE: back to initials. */
export async function DELETE(request: NextRequest) {
  const session = await requireUser(request)
  if (session.response) return session.response
  const account = session.user
  const supabase = await getSupabaseBypassClient()
  const { error } = await supabase.from("accounts").update({ profile_picture_url: null }).eq("id", account.id)
  if (error) return NextResponse.json({ error: "Could not remove the photo. Please try again." }, { status: 500 })
  await removePublicImage(supabase, account.profile_picture_url, `accounts/${account.id}`)
  return NextResponse.json({ success: true })
}
