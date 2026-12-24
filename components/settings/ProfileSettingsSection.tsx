"use client"

import React, { useRef, useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { toast } from "sonner"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { useTr } from "@/lib/i18n/useTr"
import { uploadImage } from "@/lib/client-image"
import { refreshSession } from "@/hooks/use-instagram-session"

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
  const [photoBusy, setPhotoBusy] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const photo: string | null = meData?.profilePic || null

  const changePhoto = async (file: File | null) => {
    setPhotoBusy(true)
    try {
      let error: string | null = null
      if (file) {
        const result = await uploadImage("/api/user/avatar", file, 1024)
        if ("error" in result) error = result.error
      } else {
        const res = await fetch("/api/user/avatar", { method: "DELETE" })
        if (!res.ok) error = "Could not remove the photo. Please try again."
      }
      if (error) {
        toast.error(error)
        return
      }
      await Promise.all([mutate(), refreshSession()])
      toast.success(file ? tr("Photo updated") : tr("Photo removed"))
    } catch {
      toast.error(tr("Network error saving profile"))
    } finally {
      setPhotoBusy(false)
      if (photoInput.current) photoInput.current.value = ""
    }
  }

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
        await Promise.all([mutate(), refreshSession()])
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || tr("Failed to update profile"))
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
        <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-tight">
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
            <p className="text-[12px] text-[var(--t3)] leading-relaxed">
              {tr("Your name and photo appear in the menu and in your team list.")}
            </p>
          </div>

          <div className="space-y-4 max-w-xl">
            {/* Photo, or the initials of the real name */}
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 overflow-hidden rounded-full bg-[#E9C77E] text-black font-semibold text-lg flex items-center justify-center shrink-0" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo ? <img src={photo} alt="" className="size-full object-cover" /> : initialsOf(name || email)}
              </div>
              <div className="space-y-1.5">
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label={tr("Profile photo")}
                  onChange={(e) => e.target.files?.[0] && changePhoto(e.target.files[0])}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={photoBusy} onClick={() => photoInput.current?.click()} className="h-[34px] px-3 text-xs">
                    {photoBusy ? tr("Uploading...") : photo ? tr("Change photo") : tr("Upload photo")}
                  </Button>
                  {photo && (
                    <Button type="button" variant="ghost" size="sm" disabled={photoBusy} onClick={() => changePhoto(null)} className="h-[34px] px-3 text-xs">
                      {tr("Remove photo")}
                    </Button>
                  )}
                </div>
                <p className="text-[12px] text-[var(--t3)] leading-relaxed">{tr("PNG, JPG or WebP. Shown as a square.")}</p>
              </div>
            </div>

            {/* Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-name"
                className="text-[12px] text-[var(--t2)] font-medium block"
              >
                {tr("Full name")}
              </label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-[34px] rounded-[6px] bg-[var(--s2)] border border-[var(--line2)] px-3 text-[12.5px] text-[var(--t1)] outline-none focus:border-[var(--line3)]"
              />
            </div>

            {/* Email (read-only) */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="text-[12px] text-[var(--t2)] font-medium block"
              >
                {tr("Email address")}
              </label>
              <div className="h-[34px] rounded-[6px] bg-[var(--s2)]/50 border border-[var(--line)] px-3 flex items-center justify-between">
                <span className="tabular-nums text-[12px] text-[var(--t2)]">
                  <bdi dir="ltr">{email}</bdi>
                </span>
                <span className="text-[12px] text-[var(--t3)] tabular-nums">
                  {tr("Read-only")}
                </span>
              </div>
              <p className="text-[12px] text-[var(--t3)]">
                {tr("This is the email you sign in with. It cannot be changed here.")}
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
            <p className="text-[12px] text-[var(--t3)] leading-relaxed">
              {tr("The language of the app. It changes as soon as you pick it.")}
            </p>
          </div>

          <div className="space-y-4 max-w-xl">
            {/* Language */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-language"
                className="text-[12px] text-[var(--t2)] font-medium block"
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
