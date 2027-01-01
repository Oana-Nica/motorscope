import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createApi, type Api } from '../api/client.ts'
import { useAuth, useUser } from '../auth/auth.tsx'
import { syncClock } from '../lib/clock.ts'
import { LiveSocket } from './liveSocket.ts'
import { keys, resync, TelemetryBuffer, type Row } from './telemetryCache.ts'

interface Services { api: Api; socket: LiveSocket; buffer: TelemetryBuffer }
const ServicesContext = createContext<Services | null>(null)

/** One API client and one WebSocket per signed-in user. Mount with `key={token}`. */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const { expire } = useAuth()
  const { token } = useUser()
  const [services] = useState<Services>(() => {
    const buffer = new TelemetryBuffer(client)
    const socket = new LiveSocket({
      url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`,
      token,
      onUnauthorized: expire,
      onResync: () => resync(client),
      onMessage: (message) => {
        if (message.type === 'telemetry') buffer.push(message.events, message.statuses)
        else if (message.type === 'alerts-changed') void client.invalidateQueries({ queryKey: keys.alerts })
        else syncClock(message.serverTime)
      },
    })
    return { api: createApi(token, expire), socket, buffer }
  })
  useEffect(() => {
    services.socket.connect()
    return () => services.socket.close()
  }, [services])
  return <ServicesContext value={services}>{children}</ServicesContext>
}

function useServices() {
  const value = useContext(ServicesContext)
  if (!value) throw new Error('This hook needs a RealtimeProvider')
  return value
}
export const useApi = () => useServices().api

export function useConnection() {
  const { socket } = useServices()
  return useSyncExternalStore(socket.subscribe, socket.getState)
}

/** Live updates for the machines on this page, and only those. */
export function useLiveEquipment(ids: number[]) {
  const { socket } = useServices()
  const key = ids.join(',')
  const stable = useMemo(() => (key ? key.split(',').map(Number) : []), [key])
  useEffect(() => {
    socket.setEquipment(stable)
    return () => socket.setEquipment([])
  }, [socket, stable])
}

export function useLatest(id: number) {
  const { api } = useServices()
  return useQuery({ queryKey: keys.latest(id), queryFn: async ({ signal }) => (await api.getEquipment(id, signal)).latest }).data
}

const NO_ROWS: Row[] = []
export function useLiveTail(id: number): Row[] {
  const { buffer } = useServices()
  useEffect(() => buffer.watchTail(id), [buffer, id])
  return useQuery<Row[]>({ queryKey: keys.tail(id), queryFn: () => NO_ROWS, enabled: false }).data ?? NO_ROWS
}
