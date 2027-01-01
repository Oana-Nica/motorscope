import { useSyncExternalStore } from 'react'

/** Server time. Freshness must not depend on the user's own clock being right. */
let offset = 0
let current = Date.now()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

const tick = () => {
  current = serverNow()
  listeners.forEach((l) => l())
}
export const serverNow = () => Date.now() + offset
export function syncClock(serverTime: number) {
  offset = serverTime - Date.now()
  tick()
}
function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    current = serverNow()
    timer = setInterval(tick, 1000)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) clearInterval(timer)
  }
}
/** Re-renders once a second; one timer is shared by every user. */
export const useNow = () => useSyncExternalStore(subscribe, () => current)

export const formatTime = (ts: number) => new Date(ts).toLocaleTimeString('en-GB')
export const formatDateTime = (ts: number) =>
  new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })
