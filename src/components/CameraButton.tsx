import { useRef, type ReactNode } from 'react'

/**
 * Öffnet direkt die Rückkamera des Handys oder mit source="gallery" die Fotogalerie (auf dem Desktop: Dateiauswahl).
 * Das native Kamera-Fenster liefert die beste Bildqualität und funktioniert auch in der installierten PWA.
 */
export function CameraButton({
  onPhoto,
  source = 'camera',
  className,
  children,
  ariaLabel,
}: {
  onPhoto: (file: File) => void
  source?: 'camera' | 'gallery'
  className?: string
  children: ReactNode
  ariaLabel?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className={className} aria-label={ariaLabel} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture={source === 'camera' ? 'environment' : undefined}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onPhoto(file)
        }}
      />
    </>
  )
}
