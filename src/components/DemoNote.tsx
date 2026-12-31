import type { ReactNode } from 'react'
import { API } from '../lib/api'

/** Hinweis auf Beispieldaten; erscheint nur, solange kein Server eingerichtet ist */
export function DemoNote({ children }: { children: ReactNode }) {
  if (API) return null
  return (
    <p className="mt-5 rounded-[14px] border border-dashed border-field px-4 py-3 text-[13px] leading-relaxed text-muted">
      <span className="text-accent">Vorschau.</span> {children}
    </p>
  )
}
