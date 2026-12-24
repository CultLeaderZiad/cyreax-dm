/** Shrinks a picked image in the browser, so large phone photos upload quickly and fit the size limit. */
export async function shrinkImage(file: File, max: number): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.9))
  } catch {
    return null
  }
}

/** Uploads to a route that answers `{ url }`. Returns an English error text the caller translates. */
export async function uploadImage(path: string, file: File, max: number): Promise<{ url: string } | { error: string }> {
  const blob = await shrinkImage(file, max)
  if (!blob) return { error: "Upload a PNG, JPG or WebP image." }
  const form = new FormData()
  form.append("file", blob, "image")
  try {
    const res = await fetch(path, { method: "POST", body: form })
    const data = await res.json().catch(() => ({}))
    return res.ok && data.url ? { url: data.url } : { error: data.error || "Could not upload the image. Please try again." }
  } catch {
    return { error: "Could not upload the image. Please try again." }
  }
}
