import { useState } from 'react'
import { api, messageOf, type FriendCatchData } from '../lib/api'

/** Gratulieren; noch einmal tippen nimmt es zurück */
export function PetriButton({ c, onChange, className = '' }: { c: FriendCatchData; onChange: (c: FriendCatchData) => void; className?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function toggle() {
    setBusy(true)
    setError('')
    try {
      onChange(await api<FriendCatchData>(c.mine ? 'DELETE' : 'PUT', `/catches/${c.user.id}/${c.id}/petri`))
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={`shrink-0 ${className}`}>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={c.mine}
        aria-label={`Petri! ${c.petri} ${c.petri === 1 ? 'Glückwunsch' : 'Glückwünsche'}`}
        className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] border px-4 text-sm ${c.mine ? 'border-accent text-accent' : 'border-field text-ink'}`}
      >
        Petri! {c.petri > 0 && <span className="font-display">{c.petri}</span>}
      </button>
      {error && (
        <p role="alert" className="mt-2 max-w-40 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
