import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/** Filters live in the URL, so a view can be shared, reloaded and reached with Back. */
export function useFilters<K extends string>(names: readonly K[]) {
  const [params, setParams] = useSearchParams()
  const filters = Object.fromEntries(names.flatMap((n) => (params.get(n) ? [[n, params.get(n)!]] : []))) as Partial<Record<K, string>>
  const setFilters = useCallback((next: Partial<Record<K | 'page', string>>, options = { replace: true }) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev)
      out.delete('page') // a changed filter starts again at the first page
      for (const [key, value] of Object.entries(next) as [string, string | undefined][]) {
        if (value) out.set(key, value)
        else out.delete(key)
      }
      return out
    }, options), [setParams])
  return [filters, setFilters] as const
}
