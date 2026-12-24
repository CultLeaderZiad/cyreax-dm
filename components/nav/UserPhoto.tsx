"use client"

import type { ReactNode } from "react"
import { useInstagramSession } from "@/hooks/use-instagram-session"

/** The signed-in person's photo, or the initials passed as children. Fills its round parent. */
export function UserPhoto({ children }: { children: ReactNode }) {
  const { profilePic } = useInstagramSession()
  // eslint-disable-next-line @next/next/no-img-element
  return profilePic ? <img src={profilePic} alt="" className="size-full rounded-full object-cover" /> : <>{children}</>
}
