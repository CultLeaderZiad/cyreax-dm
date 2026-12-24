// Profile photos and agency logos: checked, re-encoded, then stored in the
// public "avatars" bucket. Re-encoding drops EXIF/GPS and anything appended.
import { randomUUID } from "crypto"
import { type NextRequest } from "next/server"
import { detectImageType } from "@/lib/billing/manual-payments"

const BUCKET = "avatars"
export const IMAGE_MAX_BYTES = 4 * 1024 * 1024

type Upload = { ok: true; bytes: Uint8Array } | { ok: false; status: number; error: string }

export async function readImageUpload(request: NextRequest): Promise<Upload> {
  const tooBig: Upload = { ok: false, status: 413, error: "The image must be 4 MB or smaller." }
  if (Number(request.headers.get("content-length") || 0) > IMAGE_MAX_BYTES + 64 * 1024) return tooBig
  const form = await request.formData().catch(() => null)
  const file = form?.get("file")
  if (!file || typeof file === "string") return { ok: false, status: 400, error: "Choose an image first." }
  if (file.size > IMAGE_MAX_BYTES) return tooBig
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!detectImageType(bytes)) return { ok: false, status: 400, error: "Upload a PNG, JPG or WebP image." }
  return { ok: true, bytes }
}

/** `photo` is cropped to a square; `logo` keeps its shape. Throws on a broken image. */
export async function encodeImage(bytes: Uint8Array, kind: "photo" | "logo"): Promise<Buffer> {
  const { default: sharp } = await import("sharp")
  const image = sharp(Buffer.from(bytes), { limitInputPixels: 40_000_000, failOn: "error" }).rotate()
  return (kind === "photo"
    ? image.resize(256, 256, { fit: "cover" })
    : image.resize(512, 512, { fit: "inside", withoutEnlargement: true })
  ).webp({ quality: 85 }).toBuffer()
}

/** Stores the image under `folder` and returns its public address. */
export async function storePublicImage(supabase: any, folder: string, body: Buffer): Promise<string> {
  const path = `${folder}/${randomUUID()}.webp`
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: "image/webp", cacheControl: "31536000", upsert: false })
  if (error) throw new Error(error.message)
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/** Path of one of our own images, or null when the address is not inside `folder`. */
export function ownImagePath(url: string | null | undefined, folder: string): string | null {
  const path = String(url || "").split(`/storage/v1/object/public/${BUCKET}/`)[1]
  return path && path.startsWith(`${folder}/`) && !path.includes("..") ? path : null
}

export async function removePublicImage(supabase: any, url: string | null | undefined, folder: string): Promise<void> {
  const path = ownImagePath(url, folder)
  if (path) await supabase.storage.from(BUCKET).remove([path])
}
