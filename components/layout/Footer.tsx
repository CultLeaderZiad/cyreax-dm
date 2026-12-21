"use client"

import Link from "next/link"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { BRAND } from "@/lib/brand"
import { BrandLogo } from "@/components/ui/BrandLogo"
import { useTr } from "@/lib/i18n/useTr"

export function Footer() {
  const { tr } = useTr()
  const { t, language } = useLanguage()

  const isAr = language === "ar"
  const supportEmail = BRAND.emails.support
  const socials = BRAND.socials

  return (
    <footer className="relative bg-[#050508] border-t border-white/[0.08] overflow-hidden text-neutral-400 font-sans">
      {/* Top subtle grid lines aesthetic */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <div className="absolute top-0 inset-x-0 h-6 pointer-events-none opacity-20 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/10 via-transparent to-transparent" />

      {/* Massive Background Watermark Typography: "CYREAX DM" (Responsive Single-Line SVG) */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden px-4 sm:px-8">
        <svg
          viewBox="0 0 1300 170"
          className="w-full max-w-7xl h-auto max-h-[85%] select-none pointer-events-none opacity-[0.055] transition-opacity duration-700"
          style={{ willChange: "transform, opacity" }}
          aria-hidden="true"
        >
          <text
            x="50%"
            y="52%"
            textAnchor="middle"
            dominantBaseline="middle"
            fill="currentColor"
            className="font-black fill-white text-[150px] tracking-[-0.035em] uppercase select-none"
            style={{ fontFamily: "inherit" }}
          >
            {tr("CYREAX DM")}
          </text>
        </svg>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-8 lg:gap-12">
          {/* Brand Col */}
          <div className="md:col-span-4 lg:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <BrandLogo variant="wordmark" size="md" />
            </Link>
            <p className="text-sm text-neutral-400 leading-relaxed max-w-sm">
              {isAr
                ? "منصة الأتمتة الاجتماعية الشاملة للرسائل المباشرة. إدارة علاقات العملاء، والردود الآلية، ومحركات الذكاء الاصطناعي — صُممت للشركات الحديثة وصناع المحتوى."
                : "The all-in-one DM automation platform. CRM, auto-DMs, and AI growth engines — built for modern brands, creators, and agencies."}
            </p>
            {Object.keys(socials).length > 0 && (
              <div className="pt-2 flex items-center gap-4 text-xs font-mono-ui">
                {socials.github && (
                  <a
                    href={socials.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-neutral-400 hover:text-white transition-colors flex items-center gap-1.5"
                  >
                    <span>{tr("GitHub")}</span>
                  </a>
                )}
                {socials.linkedin && (
                  <a
                    href={socials.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-neutral-400 hover:text-[#0A66C2] transition-colors flex items-center gap-1.5"
                  >
                    <span>{tr("LinkedIn")}</span>
                  </a>
                )}
                {socials.telegram && (
                  <a
                    href={socials.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-neutral-400 hover:text-[#2AABEE] transition-colors flex items-center gap-1.5"
                  >
                    <span>{tr("Telegram")}</span>
                  </a>
                )}
              </div>
            )}
            {supportEmail && (
              <p className="text-xs text-neutral-500 leading-relaxed">
                {isAr ? "للتواصل:" : "Contact:"}{" "}
                <a href={`mailto:${supportEmail}`} className="text-neutral-400 hover:text-white transition-colors">
                  {supportEmail}
                </a>
              </p>
            )}
          </div>

          {/* Product Col */}
          <div className="md:col-span-3 lg:col-span-2 space-y-4">
            <h4 className="font-mono-ui text-[11px] uppercase tracking-[0.2em] text-neutral-400 font-semibold">
              {isAr ? "المنتج" : "Product"}
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/dashboard/inbox" className="hover:text-white transition-colors">
                  {isAr ? "إدارة جهات الاتصال" : "CRM & Contacts"}
                </Link>
              </li>
              <li>
                <Link href="/dashboard/automations" className="hover:text-white transition-colors">
                  {isAr ? "الأتمتة" : "Automations"}
                </Link>
              </li>
              <li>
                <Link href="/dashboard/ai-engine" className="hover:text-white transition-colors">
                  {isAr ? "محرك الذكاء الاصطناعي" : "AI Engine"}
                </Link>
              </li>
              <li>
                <Link href="/dashboard/connected-platforms" className="hover:text-white transition-colors">
                  {isAr ? "المنصات المتصلة" : "Integrations"}
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-white transition-colors">
                  {t.pricing || "Pricing"}
                </Link>
              </li>
              <li>
                <Link href="/updates" className="hover:text-white transition-colors">
                  {isAr ? "التحديثات وسجل التغيير" : "Changelog & Updates"}
                </Link>
              </li>
            </ul>
          </div>

          {/* Company Col */}
          <div className="md:col-span-3 lg:col-span-3 space-y-4">
            <h4 className="font-mono-ui text-[11px] uppercase tracking-[0.2em] text-neutral-400 font-semibold">
              {isAr ? "الشركة" : "Company"}
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  {isAr ? "عن المنصة" : "About"}
                </Link>
              </li>
              <li>
                <Link href="/updates" className="hover:text-white transition-colors">
                  {isAr ? "سجل التغييرات" : "Changelog"}
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-white transition-colors">
                  {t.faq || "FAQ"}
                </Link>
              </li>
              {socials.github && (
                <li>
                  <a href={socials.github} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                    {isAr ? "مستودع GitHub" : "GitHub Repository"}
                  </a>
                </li>
              )}
            </ul>
          </div>

          {/* Legal Col */}
          <div className="md:col-span-2 lg:col-span-2 space-y-4">
            <h4 className="font-mono-ui text-[11px] uppercase tracking-[0.2em] text-neutral-400 font-semibold">
              {isAr ? "قانوني" : "Legal"}
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/terms" className="hover:text-white transition-colors">
                  {t.terms || "Terms of Service"}
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-white transition-colors">
                  {t.privacy || "Privacy Policy"}
                </Link>
              </li>
              <li>
                <Link href="/data-deletion" className="hover:text-white transition-colors">
                  {t.dataDeletion || "Data deletion"}
                </Link>
              </li>
              <li>
                <Link href="/refund" className="hover:text-white transition-colors">
                  {isAr ? "سياسة الاسترداد والإلغاء" : "Refund & Cancellation"}
                </Link>
              </li>
              <li>
                <Link href="/cookies" className="hover:text-white transition-colors">
                  {isAr ? "ملفات تعريف الارتباط" : "Cookie Policy"}
                </Link>
              </li>
              <li>
                <Link href="/accessibility" className="hover:text-white transition-colors">
                  {isAr ? "إمكانية الوصول" : "Accessibility"}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-white/[0.08] mt-12 pt-8 flex flex-col xl:flex-row items-center justify-between gap-6 text-xs font-mono-ui text-neutral-500">
          <div>
            © 2026 {BRAND.name}. {t.rightsReserved ? t.rightsReserved.toUpperCase() : "ALL RIGHTS RESERVED."}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-y-2 gap-x-4">
            <div className="flex items-center gap-3">
              <Link href="/pricing" className="hover:text-neutral-300 transition-colors">
                {t.pricing || "Pricing"}
              </Link>
              <Link href="/privacy" className="hover:text-neutral-300 transition-colors">
                {t.privacy || "Privacy"}
              </Link>
              <Link href="/refund" className="hover:text-neutral-300 transition-colors">
                {isAr ? "الاسترداد" : "Refunds"}
              </Link>
              <Link href="/terms" className="hover:text-neutral-300 transition-colors">
                {t.terms || "Terms"}
              </Link>
              <Link href="/cookies" className="hover:text-neutral-300 transition-colors">
                {isAr ? "الكوكيز" : "Cookies"}
              </Link>
            </div>

            {Object.keys(socials).length > 0 && (
              <>
                <span className="text-white/20">|</span>
                <div className="flex items-center gap-3">
                  {socials.github && (
                    <a
                      href={socials.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-neutral-300 transition-colors"
                    >
                      {tr("GitHub")}
                    </a>
                  )}
                  {socials.linkedin && (
                    <a
                      href={socials.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-neutral-300 transition-colors"
                    >
                      {tr("LinkedIn")}
                    </a>
                  )}
                  {socials.telegram && (
                    <a
                      href={socials.telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#2AABEE] transition-colors"
                    >
                      {t.telegramSupport || "Telegram support"}
                    </a>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-[2px] bg-emerald-500 animate-pulse" />
            <span className="font-bold text-neutral-400 tracking-wider text-[11px]">
              {isAr ? "المنصة تعمل" : "PLATFORM ONLINE"}
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default Footer
