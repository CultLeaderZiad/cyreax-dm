import { IBM_Plex_Sans_Arabic, Lalezar } from "next/font/google"

// Both faces draw Arabic and Latin, so public pages have the same voice in each language.
// app/shop.css refers to them by family name.
export const display = Lalezar({ subsets: ["arabic", "latin"], weight: "400", variable: "--font-shop-display", display: "swap" })
export const text = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600"], variable: "--font-shop-text", display: "swap" })
