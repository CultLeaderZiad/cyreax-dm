"use client"

import { useState } from "react"
import { Copy, Check } from "lucide-react"
import { fillSlots, useTr } from "@/lib/i18n/useTr"

interface CopyButtonProps {
  value: string
  label?: string
  className?: string
}

export function CopyButton({ value, label, className = "" }: CopyButtonProps) {
  const { tr } = useTr()
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API unavailable (e.g. insecure context) — fall back to execCommand
      const ta = document.createElement("textarea")
      ta.value = value
      ta.style.position = "fixed"
      ta.style.opacity = "0"
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand("copy")
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } finally {
        document.body.removeChild(ta)
      }
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!value}
      aria-label={copied ? tr("Copied") : label ? fillSlots(tr("Copy {what}"), { what: label }) : tr("Copy")}
      title={copied ? tr("Copied!") : tr("Copy")}
      className={`inline-flex items-center gap-1.5 p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e5a93c] ${className}`}
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      {copied && <span aria-live="polite" className="text-[12px] text-emerald-400">{tr("Copied")}</span>}
    </button>
  )
}

export default CopyButton
