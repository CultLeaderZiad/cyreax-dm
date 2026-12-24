import type { Metadata } from "next"
import { Header } from "@/components/layout/Header"
import { Footer } from "@/components/layout/Footer"
import { FrontBackground } from "@/components/layout/FrontBackground"
import { ArabicTitle } from "@/lib/i18n/ByLanguage"
import GuideBody from "./GuideBody"

export const metadata: Metadata = { title: "How to find your account details" }

export default function ConnectGuidePage() {
  return (
    <div className="relative flex min-h-screen flex-col justify-between text-white">
      <ArabicTitle title="إزاي تلاقي بيانات حساباتك" />
      <FrontBackground />
      <div>
        <Header />
        <GuideBody />
      </div>
      <Footer />
    </div>
  )
}
