import { QueryClient, type QueryFilters } from '@tanstack/react-query'
import type { EquipmentItem, Latest, StatusEvent, TelemetryEvent } from '../../shared/contracts.ts'
import { METRIC_KEYS, type Metric } from '../../shared/metrics.ts'
import { ApiError } from '../api/client.ts'
import { recordLatency } from '../lib/diagnostics.ts'

const FLUSH_MS = 250
/** Fifteen minutes. History is refetched every five, so the two always overlap. */
const TAIL_LIMIT = 900

export type Row = { ts: number } & Partial<Record<Metric, number | null>>

export const keys = {
  equipment: ['equipment'] as const,
  list: (filters: Record<string, string>) => ['equipment', 'list', filters] as const,
  detail: (id: number) => ['equipment', 'detail', id] as const,
  latest: (id: number) => ['equipment', 'latest', id] as const,
  tail: (id: number) => ['equipment', 'tail', id] as const,
  telemetry: (id: number, query: object) => ['equipment', 'telemetry', id, query] as const,
  alerts: ['alerts'] as const,
  predictions: ['predictions'] as const,
  energy: (query: object) => ['energy', query] as const,
}

/**
 * The one rule for current values: the higher sequence wins, per metric. It is
 * used for live events and REST snapshots alike, so neither a duplicate event nor
 * a slow response can replace a newer value.
 */
export function mergeLatest(old: Latest | undefined, next: Latest): Latest {
  if (!old) return next
  let changed = false
  const readings = { ...old.readings }
  for (const metric of METRIC_KEYS) {
    if (next.readings[metric].sequence > old.readings[metric].sequence) {
      readings[metric] = next.readings[metric]
      changed = true
    }
  }
  const newerStatus = next.statusSequence > old.statusSequence
  if (!changed && !newerStatus) return old
  return {
    status: newerStatus ? next.status : old.status,
    statusSequence: Math.max(old.statusSequence, next.statusSequence),
    readings,
  }
}

export function createQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx or an invalid payload will not fix itself.
        retry: (count, error) => count < 2 && (error instanceof TypeError || (error instanceof ApiError && error.status >= 500)),
      },
    },
  })
  // TanStack Query calls this for every write to a `latest` entry, whatever its source.
  client.setQueryDefaults(['equipment', 'latest'], {
    staleTime: Infinity,
    structuralSharing: (old, next) => mergeLatest(old as Latest | undefined, next as Latest),
  })
  return client
}

export function seedLatest(client: QueryClient, items: EquipmentItem[]) {
  for (const item of items) client.setQueryData(keys.latest(item.id), item.latest)
}

/** Refetch everything after a gap. `latest` entries are refreshed through list and detail. */
export async function resync(client: QueryClient) {
  const snapshots: QueryFilters = { predicate: ({ queryKey }) =>
    queryKey[1] !== 'latest' && queryKey[1] !== 'tail' }
  await client.invalidateQueries(snapshots, { throwOnError: true })
  // TanStack skips initially paused requests when awaiting a refetch.
  if (client.getQueryCache().findAll({ ...snapshots, type: 'active', fetchStatus: 'paused' }).length) {
    throw new Error('Snapshot recovery paused')
  }
}

/** Collects live events and writes them to the query cache at most four times a second. */
export class TelemetryBuffer {
  private client: QueryClient
  private events: TelemetryEvent[] = []
  private statuses: StatusEvent[] = []
  private timer?: ReturnType<typeof setTimeout>
  private firstReceivedAt = 0
  private tailWatchers = new Map<number, number>()

  constructor(client: QueryClient) { this.client = client }

  /** Also keep recent points for this machine, to extend its charts. */
  watchTail(id: number) {
    // Sensor cards and the full chart can mount and unmount independently.
    const watchers = this.tailWatchers
    watchers.set(id, (watchers.get(id) ?? 0) + 1)
    return () => {
      const count = watchers.get(id) ?? 0
      if (count <= 1) watchers.delete(id)
      else watchers.set(id, count - 1)
    }
  }

  push(events: TelemetryEvent[], statuses: StatusEvent[]) {
    if (!events.length && !statuses.length) return
    this.events.push(...events)
    this.statuses.push(...statuses)
    if (this.timer) return
    this.firstReceivedAt = performance.now()
    this.timer = setTimeout(() => this.flush(), FLUSH_MS)
  }

  private flush() {
    const { events, statuses, firstReceivedAt } = this
    this.events = []
    this.statuses = []
    this.timer = undefined

    const byMachine = new Map<number, { events: TelemetryEvent[]; status?: StatusEvent }>()
    const entry = (id: number) => {
      const found = byMachine.get(id) ?? { events: [] }
      byMachine.set(id, found)
      return found
    }
    for (const event of events) entry(event.equipmentId).events.push(event)
    for (const status of statuses) entry(status.equipmentId).status = status

    for (const [id, update] of byMachine) {
      this.client.setQueryData<Latest>(keys.latest(id), (old) => {
        if (!old) return undefined // no snapshot yet; it will carry this value
        const readings = { ...old.readings }
        for (const { metric, value, timestamp, sequence } of update.events) {
          if (sequence > readings[metric].sequence) readings[metric] = { value, timestamp, sequence }
        }
        return {
          status: update.status?.status ?? old.status,
          statusSequence: update.status?.sequence ?? old.statusSequence,
          readings,
        }
      })
      if (this.tailWatchers.has(id)) {
        this.client.setQueryData<Row[]>(keys.tail(id), (old) => appendEvents(old ?? [], update.events))
      }
    }
    // Measured to the next frame, because that is when the user can see it.
    requestAnimationFrame(() => recordLatency(performance.now() - firstReceivedAt))
  }
}

export function appendEvents(rows: Row[], events: TelemetryEvent[]): Row[] {
  const last = rows.at(-1)?.ts ?? 0
  const added = new Map<number, Row>()
  for (const { timestamp, metric, value } of events) {
    if (timestamp <= last) continue
    const row = added.get(timestamp) ?? { ts: timestamp }
    row[metric] = value
    added.set(timestamp, row)
  }
  if (!added.size) return rows
  return [...rows, ...[...added.values()].sort((a, b) => a.ts - b.ts)].slice(-TAIL_LIMIT)
}
