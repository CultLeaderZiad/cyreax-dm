"use client"

import React, { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { Sun, Moon, Laptop, Palette, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n/useTr"

export function AppearanceSettingsSection() {
  const { tr } = useTr()
  const { theme: active, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  // The saved theme is only known in the browser.
  useEffect(() => setMounted(true), [])

  return (
    <div className="max-w-4xl space-y-6 text-[var(--t1)]">
      <div>
        <h2 className="text-[18px] font-semibold text-[var(--t1)]">{tr("Appearance & Theme")}</h2>
        <p className="text-[13px] text-[var(--t3)] mt-1">
          {tr("How the app looks on this device.")}
        </p>
      </div>

      {/* Theme Selection */}
      <div className="bg-[var(--s1)] border border-[var(--line)] rounded-[16px] p-5 space-y-4 surface">
        <div>
          <h3 className="text-[14px] font-medium text-[var(--t1)]">{tr("Theme Mode")}</h3>
          <p className="text-[12px] text-[var(--t3)]">
            {tr("Pick how the app looks. It changes right away on this device.")}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: "dark", label: tr("Dark"), icon: Moon, desc: tr("Easy on the eyes at night") },
            { id: "light", label: tr("Light"), icon: Sun, desc: tr("Bright and clear by day") },
            { id: "gold", label: tr("Gold"), icon: Palette, desc: tr("Dark with gold accents") },
            { id: "system", label: tr("System"), icon: Laptop, desc: tr("Follows your device") },
          ].map((theme) => {
            const Icon = theme.icon
            const isSelected = mounted && active === theme.id

            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setTheme(theme.id)}
                className={cn(
                  "p-4 rounded-[12px] border text-start transition-all cursor-pointer flex flex-col justify-between gap-3",
                  isSelected
                    ? "bg-[var(--s2)] border-[var(--gold)] text-[var(--t1)]"
                    : "bg-[var(--s2)]/50 border-[var(--line)] text-[var(--t3)] hover:text-[var(--t1)] hover:border-[var(--line2)]"
                )}
              >
                <div className="flex items-center justify-between">
                  <Icon className={cn("size-5", isSelected ? "text-[var(--gold)]" : "text-[var(--t3)]")} />
                  {isSelected && <Check className="size-4 text-[var(--gold)]" />}
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[var(--t1)]">{theme.label}</div>
                  <div className="text-[12px] text-[var(--t3)]">{theme.desc}</div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
