"use client"

import React, { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { toast } from "sonner"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"

const initialsOf = (value: string) => {
  const parts = value.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean)
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase() || "?"
}

export function ProfileSettingsSection() {
  const { tr } = useTr()
  const { language, setLanguage } = useLanguage()
  const { data: meData, mutate } = useSWR("/api/auth/me", fetcher)

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (meData?.authenticated) {
      if (meData.username) setName(meData.username)
      if (meData.email) setEmail(meData.email)
    }
  }, [meData])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: name,
        }),
      })

      if (res.ok) {
        toast.success(tr("Profile saved"))
        mutate()
      } else {
        toast.error(tr("Failed to update profile"))
      }
    } catch {
      toast.error(tr("Network error saving profile"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-8 select-none">
      <div className="space-y-1">
        <h1 className="text-[20px] font-bold text-[var(--t1)] tracking-tight">
          {tr("Profile")}
        </h1>
        <p className="text-[12.5px] text-[var(--t2)]">
          {tr("Manage your personal details and how your agency teammates see you.")}
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-8 divide-y divide-[var(--line)]">
        {/* Block 1: Personal Details */}
        <div className="pt-2 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-6 items-start">
          <div className="space-y-1">
            <h3 className="text-[13px] font-semibold text-[var(--t1)]">
              {tr("Personal info")}
            </h3>
            <p className="text-[11.5px] text-[var(--t3)] leading-relaxed">
              {tr("Your name and photo appear on internal team notes and customer conversations.")}
            </p>
          </div>

          <div className="space-y-4 max-w-xl">
            {/* Avatar: initials of the real name */}
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-[#E9C77E] text-black font-semibold text-lg flex items-center justify-center shrink-0" aria-hidden="true">
                {initialsOf(name || email)}
              </div>
              <p className="text-[11.5px] text-[var(--t3)] leading-relaxed">{tr("Your initials are shown until profile photos are supported.")}</p>
            </div>

            {/* Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-name"
                className="text-[11.5px] text-[var(--t2)] font-medium block"
              >
                {tr("Full name")}
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-[34px] rounded-[6px] bg-[var(--s2)] border border-[var(--line2)] px-3 text-[12.5px] text-[var(--t1)] outline-none focus:border-[var(--line3)]"
              />
            </div>

            {/* Email (read-only) */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="text-[11.5px] text-[var(--t2)] font-medium block"
              >
                {tr("Email address")}
              </label>
              <div className="h-[34px] rounded-[6px] bg-[var(--s2)]/50 border border-[var(--line)] px-3 flex items-center justify-between">
                <span className="font-mono text-[12px] text-[var(--t2)]">
                  <bdi dir="ltr">{email}</bdi>
                </span>
                <span className="text-[10.5px] text-[var(--t3)] font-mono">
                  {tr("Read-only")}
                </span>
              </div>
              <p className="text-[11px] text-[var(--t3)]">
                {tr("Email address is tied to your primary Google authentication.")}
              </p>
            </div>
          </div>
        </div>

        {/* Block 2: Localization */}
        <div className="pt-6 grid grid-cols-1 md:grid-cols-[190px_1fr] gap-6 items-start">
          <div className="space-y-1">
            <h3 className="text-[13px] font-semibold text-[var(--t1)]">
              {tr("Preferences")}
            </h3>
            <p className="text-[11.5px] text-[var(--t3)] leading-relaxed">
              {tr("Default language and timezone for reporting timestamps.")}
            </p>
          </div>

          <div className="space-y-4 max-w-xl">
            {/* Language */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-language"
                className="text-[11.5px] text-[var(--t2)] font-medium block"
              >
                {tr("Interface language")}
              </label>
              <select
                id="profile-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as "en" | "ar")}
                className="w-full h-[34px] rounded-[6px] bg-[var(--s2)] border border-[var(--line2)] px-3 text-[12.5px] text-[var(--t1)] outline-none cursor-pointer"
              >
                <option value="en">{tr("English (United States)")}</option>
                <option value="ar">العربية</option>
              </select>
            </div>

            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={saving}
                className="h-[30px] px-4 text-xs font-semibold"
              >
                {saving ? tr("Saving...") : tr("Save changes")}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
