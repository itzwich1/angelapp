/** Drei Kennzahlen nebeneinander, wie auf der Artenseite */
export function Stats({ items }: { items: { label: string; value: string; accent?: boolean }[] }) {
  return (
    <div className="grid grid-cols-3 border-y border-line">
      {items.map(({ label, value, accent }, i) => (
        <div key={label} className={`min-w-0 py-3 ${i ? 'border-l border-line pl-4' : ''}`}>
          <div className="text-xs text-muted">{label}</div>
          <div className={`mt-0.5 truncate font-display text-2xl font-light tracking-[-0.02em] ${accent ? 'text-accent' : ''}`}>{value}</div>
        </div>
      ))}
    </div>
  )
}
