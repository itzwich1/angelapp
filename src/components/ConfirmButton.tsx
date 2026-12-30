import { useState } from 'react'

/** Zweistufiger Löschen-Knopf statt Browser-Dialog (der in manchen Umgebungen blockiert ist). */
export function ConfirmButton({ label, question, confirm = 'Ja, löschen', onConfirm }: { label: string; question: string; confirm?: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} className="min-h-11 text-sm text-danger">
        {label}
      </button>
    )
  return (
    <div role="alertdialog" aria-label={question} className="flex flex-wrap items-center gap-x-5 gap-y-1">
      <span className="text-sm text-muted">{question}</span>
      <button type="button" onClick={onConfirm} className="min-h-11 text-sm font-medium text-danger">
        {confirm}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="min-h-11 text-sm text-ink">
        Abbrechen
      </button>
    </div>
  )
}
