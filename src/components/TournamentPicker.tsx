import { useEffect, useRef } from 'react'
import type { Tournament } from '../lib/db'
import { fmtRange } from '../lib/format'
import { mismatch, mismatchText, statusOf, type Scorable } from '../lib/tournament'
import { CloseIcon, PlusIcon } from './Icons'

/** Auswahl des Turniers, für das ein Fang zählt. Unpassende Turniere sind gesperrt und nennen den Grund. */
export function TournamentPicker({
  tournaments,
  value,
  info,
  onChange,
  onClose,
  onCreate,
}: {
  tournaments: Tournament[]
  value?: number
  info: Omit<Scorable, 'length'>
  onChange: (id: number | null) => void
  onClose: () => void
  onCreate: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  const rated = tournaments.map((t) => ({ t, reason: mismatch(t, info) }))
  const fitting = rated.filter((x) => !x.reason)
  // Längst beendete Turniere weglassen, geplante und falsche Fischart mit Grund zeigen
  const blocked = rated.filter((x) => x.reason && (x.reason === 'species' || x.t.id === value || statusOf(x.t) !== 'finished'))

  const option = (key: number | null, name: string, text: string, disabled = false) => (
    <label key={key ?? 'none'} className={`flex min-h-11 items-center gap-3.5 border-b border-line py-3 ${disabled ? 'text-muted' : ''}`}>
      <input
        type="radio"
        name="tournament"
        checked={(value ?? null) === key}
        disabled={disabled}
        onChange={() => onChange(key)}
        className="choice"
      />
      <span className="min-w-0">
        <span className="block truncate text-[15px]">{name}</span>
        <span className="mt-0.5 block text-xs text-muted">{text}</span>
      </span>
    </label>
  )

  return (
    <dialog
      ref={dialog}
      aria-label="Turnier wählen"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      className="mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-[20px] border-t border-field bg-surface text-ink backdrop:bg-black/70"
    >
      <div className="px-7 pt-6 pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-medium tracking-[-0.01em]">Turnier wählen</h2>
          <button
            type="button"
            aria-label="Schließen"
            onClick={() => dialog.current?.close()}
            className="flex h-11 w-11 items-center justify-end text-muted"
          >
            <CloseIcon />
          </button>
        </div>
        {fitting.map(({ t }) => option(t.id, t.name, [fmtRange(t.start, t.end), t.water].filter(Boolean).join(' · ')))}
        {option(null, 'Kein Turnier', 'Der Fang steht nur in deinem Fangbuch')}
        {blocked.map(({ t, reason }) => option(t.id, t.name, `${fmtRange(t.start, t.end)} · ${mismatchText[reason!]}`, true))}
        <button type="button" onClick={onCreate} className="flex min-h-13 w-full items-center gap-3 text-[15px]">
          <PlusIcon />
          Neues Turnier anlegen
        </button>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className="mt-3 h-14 w-full rounded-[14px] bg-ink text-[15px] font-medium text-bg"
        >
          Übernehmen
        </button>
      </div>
    </dialog>
  )
}
