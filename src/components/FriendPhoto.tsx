import { useEffect, useRef, useState } from 'react'
import { friendPhoto, type FriendCatchData } from '../lib/api'
import { Photo } from './Photo'

/** Foto eines Freundes; wird erst geladen, wenn es in die Nähe des sichtbaren Bereichs kommt */
export function FriendPhoto({ c, kind, alt, label, className }: { c: FriendCatchData; kind: 'photo' | 'thumb'; alt: string; label?: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const [blob, setBlob] = useState<Blob>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const seen = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '400px' })
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])

  const key = `${c.user.id}/${c.id}/${c.version}`
  useEffect(() => {
    if (!near || !c.photo) return
    let current = true
    setFailed(false)
    friendPhoto(c, kind).then(
      (b) => current && setBlob(b),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, key, kind, c.photo])

  return (
    <div ref={box}>
      <Photo blob={c.photo ? blob : undefined} alt={alt} className={className} label={label ?? (!c.photo ? 'Kein Foto' : failed ? 'Foto nicht geladen' : ' ')} />
    </div>
  )
}
