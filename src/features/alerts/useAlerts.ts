import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Alert } from '../../../shared/contracts.ts'
import { useApi } from '../../realtime/RealtimeProvider.tsx'
import { keys } from '../../realtime/telemetryCache.ts'

export function useAlerts() {
  const api = useApi()
  return useQuery({ queryKey: keys.alerts, queryFn: ({ signal }) => api.listAlerts(signal) })
}

const acknowledgement = ['alerts', 'acknowledge'] as const

function usePendingAcknowledgements() {
  return useMutationState({
    filters: { mutationKey: acknowledgement, status: 'pending' },
    select: mutation => alertKey(mutation.state.variables as Alert),
  })
}

// Overlay pending changes on the latest snapshot. A socket-triggered refetch can
// update other rows without erasing an in-flight action or reviving a resolved alert.
export function useAlertLog() {
  const { data, error, refetch } = useAlerts()
  const pending = new Set(usePendingAcknowledgements())
  const rows = !pending.size ? data : data?.map(a =>
    a.status === 'active' && pending.has(alertKey(a)) ? { ...a, status: 'acknowledged' as const } : a)
  return { data: rows, error, refetch, pending }
}

export function useAcknowledge() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationKey: acknowledgement,
    mutationFn: (alert: Alert) => api.acknowledgeAlert(alert.id),
    onSuccess: saved => {
      client.setQueryData<Alert[]>(keys.alerts, list => list?.map(a =>
        a.status === 'active' && alertKey(a) === alertKey(saved) ? saved : a))
    },
    onSettled: () => {
      // Let the final request refresh the list once overlapping saves have finished.
      if (client.isMutating({ mutationKey: acknowledgement }) === 1) {
        return client.invalidateQueries({ queryKey: keys.alerts })
      }
    },
  })
}

// IDs can be reused after the simulator restarts or an alert escalates.
export const alertKey = (a: Alert) => `${a.id}-${a.occurredAt}`

/** The measurement behind an alert: its metric, around the time it happened. */
export const alertLink = (a: Alert) =>
  `/equipment/${a.equipmentId}?metrics=${a.metric}&from=${a.occurredAt - 600_000}&to=${a.occurredAt + 300_000}&alert=${alertKey(a)}`
