import { display, text } from "@/components/layout/shop-fonts"

/**
 * Ground of every public page. Its "shop-ground" class switches the whole page
 * to the shop colours and fonts (app/shop.css), whatever the dashboard theme is.
 * "wall" fills the screen for single-card pages such as login.
 */
export function FrontBackground({ tone = "floor" }: { tone?: "floor" | "wall" }) {
  return (
    <div
      className={`shop-ground shop-ground--${tone} ${display.variable} ${text.variable}`}
      data-shop-tone={tone}
      aria-hidden="true"
    />
  )
}
