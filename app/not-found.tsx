"use client"

import Link from "next/link"
import { FrontBackground } from "@/components/layout/FrontBackground"
import { useTr } from "@/lib/i18n/useTr"

export default function NotFound() {
  const { tr } = useTr()
  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <FrontBackground tone="wall" />
      <div className="text-center space-y-5 relative z-10">
        <h1 className="text-5xl sm:text-7xl leading-tight">{tr("This page doesn't exist")}</h1>
        <p className="text-lg text-[var(--t1)]">{tr("The link may be old, or the address has a typo.")}</p>
        <Link href="/" className="inline-flex min-h-12 items-center rounded-full bg-[#e5a93c] px-8 font-semibold text-black transition-colors">
          {tr("Return Home")}
        </Link>
      </div>
    </div>
  )
}
