import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono, Noto_Sans_Arabic, Cairo, Alexandria } from "next/font/google"
import { SiteAnalytics } from "@/components/layout/SiteAnalytics"
import "./globals.css"
import { Toaster } from "@/components/ui/sonner"
import { ThemeProvider } from "@/components/theme-provider"

import { GlobalBanner } from "@/components/layout/GlobalBanner"
import { GlobalUpdatesListener } from "@/components/layout/GlobalUpdatesListener"
import { WebVitalsReporter } from "@/components/performance/WebVitalsReporter"

import { LanguageProvider } from "@/lib/i18n/LanguageContext"
import { RuntimeTranslator } from "@/lib/i18n/RuntimeTranslator"
import { VoxelArcBackdrop } from "@/components/ui/voxel-arc"
import { ErrorBoundary } from "@/components/ui/error-boundary"
import { SWRProvider } from "@/components/swr-provider"
import SkipLink from "@/components/a11y/SkipLink"
import CookieBanner from "@/components/layout/CookieBanner"

const _geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" })
const _geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })
const _notoSansArabic = Noto_Sans_Arabic({ subsets: ["arabic"], variable: "--font-noto-arabic", display: "swap" })
// Headings and figures: drawn for Latin and Arabic together, so both languages share one voice.
const _alexandria = Alexandria({ subsets: ["arabic", "latin"], variable: "--font-alexandria", display: "swap" })
const _cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo", display: "swap" })

import { BRAND } from "@/lib/brand"

export const metadata: Metadata = {
  applicationName: BRAND.name,
  title: {
    default: `${BRAND.name} - ${BRAND.tagline}`,
    template: `%s | ${BRAND.name}`,
  },
  description: `${BRAND.name} — Automate your DMs across Instagram, Messenger, and Telegram with AI-powered conversation intelligence.`,
  openGraph: {
    title: `${BRAND.name} - ${BRAND.tagline}`,
    description: "Automate your DMs across Instagram, Messenger, and Telegram with AI-powered conversation intelligence.",
    siteName: BRAND.name,
    images: [{ url: "/brand/cyreax-logo.png", width: 1200, height: 630, alt: BRAND.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND.name} - ${BRAND.tagline}`,
    description: "Automate your DMs across Instagram, Messenger, and Telegram with AI-powered conversation intelligence.",
    images: ["/brand/cyreax-logo.png"],
  },
  icons: {
    icon: [
      { url: "/brand/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/brand/cyreax-logo.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/brand/icon-32.png",
    apple: "/brand/icon-180.png",
  },
  manifest: "/manifest.json",
  other: {
    "theme-color": "#09090B",
  },
}

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
}

const fontVariables = [_geist.variable, _geistMono.variable, _notoSansArabic.variable, _cairo.variable, _alexandria.variable].filter(Boolean).join(' ')

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        {/* Applies the saved language direction before first paint, so Arabic
            users don't see a left-to-right layout flash. Pages stay static. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var l=localStorage.getItem("cyreax-language")||localStorage.getItem("helixa-language");if(l==="ar"||l==="en"){document.documentElement.lang=l;document.documentElement.dir=l==="ar"?"rtl":"ltr"}}catch(e){}`,
          }}
        />
        {/* A refresh starts at the top instead of where the visitor had scrolled to.
            Back and forward keep their position: the browser takes over again
            at the first interaction, or shortly after load. A refresh on a #section stays there. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var n=performance.getEntriesByType("navigation")[0];if(n&&n.type==="reload"&&(!location.hash||location.pathname==="/")){history.scrollRestoration="manual";if(location.pathname==="/"&&/^#[\\w-]+$/.test(location.hash))history.replaceState(history.state,"","/"+location.search);var s=function(){if(scrollY)scrollTo({top:0,behavior:"instant"})};addEventListener("scroll",s);var d=function(){removeEventListener("scroll",s);history.scrollRestoration="auto"};addEventListener("load",function(){setTimeout(d,500)});["pointerdown","keydown","wheel","touchstart"].forEach(function(e){addEventListener(e,d,{once:true,passive:true})})}}catch(e){}`,
          }}
        />
      </head>
      <body className="font-sans antialiased bg-[var(--bg)] text-[var(--t1)]" suppressHydrationWarning>
        <ErrorBoundary>
          <LanguageProvider>
            <SkipLink />
            <RuntimeTranslator />
            <ThemeProvider>
              <SWRProvider>
                <VoxelArcBackdrop />
                <GlobalBanner />
                <GlobalUpdatesListener />
                <WebVitalsReporter />
                {children}
                <Toaster />
                <CookieBanner />
              </SWRProvider>
            </ThemeProvider>
          </LanguageProvider>
        </ErrorBoundary>
        <SiteAnalytics />
      </body>
    </html>
  )
}
