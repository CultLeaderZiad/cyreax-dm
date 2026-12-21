"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { avatarSrc, initialsOf } from "@/lib/ui/avatar"

export { avatarSrc, initialsOf }

/**
 * A person's or brand's picture, with their initials only when there is no
 * picture or it fails to load (Meta picture links expire).
 */
export function ContactAvatar({
  name,
  src,
  className,
  textClassName,
}: {
  name?: string | null
  src?: string | null
  className?: string
  textClassName?: string
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  const showImage = Boolean(src) && !failed
  return (
    <div className={cn("rounded-full bg-[var(--s3)] border border-[var(--line2)] flex items-center justify-center overflow-hidden shrink-0", className)}>
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src!} alt={name || ""} referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        <span className={cn("font-mono font-semibold text-[var(--t2)]", textClassName)}>{initialsOf(name)}</span>
      )}
    </div>
  )
}
