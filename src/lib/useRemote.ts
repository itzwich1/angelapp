import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { API, ApiError, api } from './api'

/** Beispiele getrennt ablegen, damit sie später nie zwischen echten Daten auftauchen */
const keyOf = (path: string) => (API ? path : `beispiel:${path}`)

/**
 * Daten vom Server: zeigt sofort den zuletzt geladenen Stand (auch ohne Netz) und lädt beim Öffnen,
 * bei der Rückkehr in die App und wenn wieder Netz da ist neu.
 */
export function useRemote<T>(path: string) {
  const cached = useLiveQuery(async () => ({ path, value: (await db.cache.get(keyOf(path)))?.value as T | undefined }), [path])
  const [error, setError] = useState<ApiError>()

  const reload = useCallback(async () => {
    try {
      await setRemote(path, await api<T>('GET', path))
      setError(undefined)
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('unknown')
      // Nicht mehr sichtbar (gelöscht oder nicht mehr befreundet): auch den alten Stand entfernen
      if (err.status === 404) await db.cache.delete(keyOf(path))
      setError(err)
    }
  }, [path])

  useEffect(() => {
    void reload()
    const onVisible = () => document.visibilityState === 'visible' && void reload()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', reload)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', reload)
    }
  }, [reload])

  return { data: cached?.path === path ? cached.value : undefined, error, reload }
}

export const setRemote = (path: string, value: unknown) => db.cache.put({ key: keyOf(path), value })
