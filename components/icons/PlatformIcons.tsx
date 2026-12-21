import { useId } from "react"
import React from "react"

interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string
  className?: string
}

/** Official Instagram Brand Icon (gradient rounded square with camera glyph) */
export function InstagramIcon({ size = 20, className = "", ...props }: IconProps) {
  // Unique per instance: a shared id breaks when the first copy sits in a hidden subtree.
  const gradientId = useId()
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      {...props}
    >
      <defs>
        <radialGradient
          id={gradientId}
          cx="10%"
          cy="100%"
          r="150%"
          fx="10%"
          fy="100%"
        >
          <stop offset="0%" stopColor="#FFD521" />
          <stop offset="10%" stopColor="#F50000" />
          <stop offset="50%" stopColor="#B900B4" />
          <stop offset="100%" stopColor="#405DE6" />
        </radialGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill={`url(#${gradientId})`} />
      <path
        d="M12 7.03c-2.74 0-4.97 2.23-4.97 4.97 0 2.74 2.23 4.97 4.97 4.97s4.97-2.23 4.97-4.97c0-2.74-2.23-4.97-4.97-4.97zm0 8.2c-1.78 0-3.23-1.45-3.23-3.23 0-1.78 1.45-3.23 3.23-3.23 1.78 0 3.23 1.45 3.23 3.23 0 1.78-1.45 3.23-3.23 3.23zm6.33-8.38c0 .64-.52 1.16-1.16 1.16-.64 0-1.16-.52-1.16-1.16 0-.64.52-1.16 1.16-1.16.64 0 1.16.52 1.16 1.16zm2.6 1.18c-.06-1.28-.35-2.42-1.29-3.35-.94-.94-2.07-1.23-3.35-1.29-1.32-.08-5.27-.08-6.59 0-1.27.06-2.41.35-3.35 1.29-.94.94-1.23 2.07-1.29 3.35-.08 1.32-.08 5.27 0 6.59.06 1.28.35 2.42 1.29 3.35.94.94 2.07 1.23 3.35 1.29 1.32.08 5.27.08 6.59 0 1.28-.06 2.42-.35 3.35-1.29.94-.94 1.23-2.07 1.29-3.35.08-1.32.08-5.27 0-6.59zm-2.07 8.35c-.28.7-.82 1.24-1.52 1.52-1.05.42-3.55.32-4.74.32-1.19 0-3.69.09-4.74-.32-.7-.28-1.24-.82-1.52-1.52-.42-1.05-.32-3.55-.32-4.74 0-1.19-.09-3.69.32-4.74.28-.7.82-1.24 1.52-1.52 1.05-.42 3.55-.32 4.74-.32 1.19 0 3.69-.09 4.74.32.7.28 1.24.82 1.52 1.52.42 1.05.32 3.55.32 4.74 0 1.19.1 3.69-.32 4.74z"
        fill="#FFFFFF"
      />
    </svg>
  )
}

/** Official Facebook Brand Icon (User provided brand mark) */
export function FacebookIcon({ size = 20, className = "", ...props }: IconProps) {
  return (
    <img
      src="/facebook.png"
      alt="Facebook"
      className={className}
      style={{
        width: typeof size === "number" ? `${size}px` : size,
        height: typeof size === "number" ? `${size}px` : size,
        objectFit: "contain",
        display: "inline-block",
      }}
      {...(props as any)}
    />
  )
}

/** Official Messenger Brand Icon (User provided brand mark) */
export function MessengerIcon({ size = 20, className = "", ...props }: IconProps) {
  return (
    <img
      src="/messenger.png"
      alt="Messenger"
      className={className}
      style={{
        width: typeof size === "number" ? `${size}px` : size,
        height: typeof size === "number" ? `${size}px` : size,
        objectFit: "contain",
        display: "inline-block",
      }}
      {...(props as any)}
    />
  )
}

/** Official Telegram Brand Icon */
export function TelegramIcon({ size = 20, className = "", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="12" fill="#229ED9" />
      <path
        d="M5.4 11.9l11.4-4.7c.5-.2 1 .1 1 .7 0 .2 0 .4-.1.5l-2 9.5c-.1.7-.6.9-1.1.6l-3.2-2.4-1.5 1.5c-.2.2-.3.3-.6.3l.2-3.3 6-5.4c.3-.2 0-.4-.3-.2l-7.4 4.7-3.2-1c-.7-.2-.7-.7.2-1.1z"
        fill="#FFFFFF"
      />
    </svg>
  )
}


/** WebChat Live Widget Icon */
export function WebChatIcon({ size = 20, className = "", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="12" fill="#E5A93C" />
      <path
        d="M7 11.5c0-2.5 2.2-4.5 5-4.5s5 2 5 4.5c0 2.5-2.2 4.5-5 4.5-.7 0-1.4-.1-2-.4l-2.2.7.6-2c-.9-.8-1.4-1.7-1.4-2.8z"
        fill="#09090B"
      />
      <circle cx="9.8" cy="11.5" r="0.75" fill="#E5A93C" />
      <circle cx="12" cy="11.5" r="0.75" fill="#E5A93C" />
      <circle cx="14.2" cy="11.5" r="0.75" fill="#E5A93C" />
    </svg>
  )
}
