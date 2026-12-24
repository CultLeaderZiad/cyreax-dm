"use client"

import { useEffect, useRef, type ReactNode } from "react"
import s from "./flow.module.css"

/** A native dialog: focus stays inside and Escape closes it. It rises from the bottom on a phone. */
export function Sheet({ open, title, close, onClose, full, children }: { open: boolean; title: string; close: string; onClose: () => void; full?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog ref={ref} className={s.sheet} data-full={full || undefined} aria-label={title} onClose={() => { if (open) onClose() }} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      {open && (
        <div className={s.sheetBody}>
          <div className={s.sheetHead}><h2 dir="auto">{title}</h2><button type="button" className={s.button} onClick={onClose}>{close}</button></div>
          {children}
        </div>
      )}
    </dialog>
  )
}

