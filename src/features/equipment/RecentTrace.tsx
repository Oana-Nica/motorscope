import { useQuery } from '@tanstack/react-query'
import type { Metric } from '../../../shared/metrics.ts'
import { serverNow } from '../../lib/clock.ts'
import { useApi, useLiveTail } from '../../realtime/RealtimeProvider.tsx'
import { keys, type Row } from '../../realtime/telemetryCache.ts'
import { toRows } from './timeRange.ts'

const minute = 60_000

/** One history request covers the whole set of miniature charts. */
export function useRecentReadings(id: number, metrics: Metric[], now: number) {
  const api = useApi()
  const tail = useLiveTail(id)
  const history = useQuery({
    queryKey: keys.telemetry(id, { metrics, range: 'preview' }),
    queryFn: ({ signal }) => {
      const to = serverNow()
      return api.getTelemetry(id, { metrics, from: to - minute, to }, signal)
    },
    refetchOnMount: 'always',
    refetchInterval: minute,
  })
  const data = history.data ? toRows(history.data, tail) : tail
  const end = Math.max(now, data.at(-1)?.ts ?? now)
  return { rows: data.filter(row => row.ts >= end - minute), error: history.error, end }
}

const minimumSpan: Record<Metric, number> = {
  powerFactor: .05, temperature: 2, speed: 30, voltage: 8, power: 1, current: 1,
  unbalance: .6, harmonics: .6, vibration: .6,
}

/** Keep real time gaps and avoid magnifying sub-unit noise into large swings. */
export function Trace({ rows, metric, now: end }: { rows: Row[]; metric: Metric; now: number }) {
  const values = rows.map(r => r[metric]).filter(v => v != null)
  if (!values.length) return <span />
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = Math.max(high - low, minimumSpan[metric])
  // Whole seconds, so each redraw moves the line by one fixed step that CSS can smooth out.
  const now = Math.ceil(end / 1000) * 1000
  let last = 0
  let head = ''
  let path = ''
  for (const row of rows) {
    const v = row[metric]
    if (v == null) { last = 0; continue }
    const x = 120 * (1 - (now - row.ts) / minute)
    const y = 12 - 20 * (v - (low + high) / 2) / span
    path += `${!last || row.ts - last > 1500 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    head = `M${x.toFixed(1)} ${y.toFixed(1)}h.01`
    last = row.ts
  }
  return <svg aria-hidden className="trace" viewBox="0 0 120 24" preserveAspectRatio="none">
    <g key={now} className="trace-scroll" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      {now - last < 5000 && <path className="trace-head" d={head} strokeWidth="5" vectorEffect="non-scaling-stroke" />}
    </g>
  </svg>
}
