import { useObjectUrl } from '../lib/useObjectUrl'

/** Zeigt ein Foto aus IndexedDB, sonst eine ruhige Platzhalterfläche. */
export function Photo({ blob, alt, className = '', label }: { blob?: Blob; alt: string; className?: string; label?: string }) {
  const url = useObjectUrl(blob)
  return (
    <div className={`overflow-hidden bg-surface border border-line flex items-center justify-center ${className}`}>
      {url ? (
        <img src={url} alt={alt} className="w-full h-full object-cover" />
      ) : (
        <span className="text-muted text-xs">{label ?? 'Kein Foto'}</span>
      )}
    </div>
  )
}
