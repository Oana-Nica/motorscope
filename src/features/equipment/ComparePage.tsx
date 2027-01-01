import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Equipment, Telemetry } from '../../../shared/contracts.ts'
import { METRICS, METRIC_KEYS, type Metric } from '../../../shared/metrics.ts'
import { formatDateTime, formatTime, serverNow, useNow } from '../../lib/clock.ts'
import { useFilters } from '../../lib/useFilters.ts'
import { useApi, useConnection, useLatest, useLiveEquipment } from '../../realtime/RealtimeProvider.tsx'
import { keys, seedLatest } from '../../realtime/telemetryCache.ts'
import { ExpandChart } from '../../ui/ExpandChart.tsx'
import { QueryState } from '../../ui/QueryState.tsx'
import { formatValue, ReadingValue } from '../../ui/ReadingValue.tsx'
import { SeriesKey } from '../../ui/SeriesKey.tsx'
import { StatusLabel } from '../../ui/StatusLabel.tsx'
import { readingGap } from './readingGap.ts'
import { PRESETS, PRESET_LABELS } from './timeRange.ts'

const ranges = ['15m', '1h', '6h', '24h'] as const

export function ComparePage() {
  const [highlight, setHighlight] = useState<number>()
  const { first, second } = useParams()
  const ids = [Number(first), Number(second)]
  const valid = ids[0] !== ids[1] && ids.every(id => Number.isSafeInteger(id) && id > 0)
  const api = useApi()
  const client = useQueryClient()
  const [filters, setFilters] = useFilters(['metric', 'range'])
  const metric = METRIC_KEYS.find(m => m === filters.metric) ?? 'temperature'
  const range = ranges.find(r => r === filters.range) ?? '15m'
  const machines = useQuery({
    queryKey: [...keys.equipment, 'pair', ...ids],
    enabled: valid,
    queryFn: async ({ signal }) => {
      const items = await Promise.all(ids.map(id => api.getEquipment(id, signal)))
      seedLatest(client, items)
      return items
    },
  })
  useLiveEquipment(machines.data ? ids : [])
  const history = useQuery({
    queryKey: [...keys.equipment, 'comparison', ...ids, metric, range],
    enabled: !!machines.data,
    refetchInterval: 15_000,
    queryFn: async ({ signal }) => {
      const to = Math.floor(serverNow() / 1000) * 1000 - 1000
      const interval = { metrics: [metric], from: to - PRESETS[range], to }
      return Promise.all(ids.map(id => api.getTelemetry(id, interval, signal)))
    },
  })
  const items = machines.data
  const series = history.data
  const hasData = series?.some(t => t.series[metric]?.some(n => n !== null))
  const info = METRICS[metric]
  return (
    <div className="comparison">
      <Link to="/" className="text-sm text-action">← All motors</Link>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto">Compare motors</h1>
        <select className="field" aria-label="Measurement" value={metric} onChange={e => setFilters({ metric: e.target.value })}>
          {METRIC_KEYS.map(m => <option key={m} value={m}>{METRICS[m].label} ({METRICS[m].unit})</option>)}
        </select>
        {ranges.map(r => <button className="btn" key={r} aria-pressed={r === range} onClick={() => setFilters({ range: r })}>{PRESET_LABELS[r]}</button>)}
      </div>
      {!valid ? <p>Choose two different motors in the fleet.</p> : !items ? (
        <QueryState error={machines.error} onRetry={machines.refetch} loading="Loading motors…" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((item, i) => <MotorCard key={item.id} item={item} index={i} metric={metric} telemetry={series?.[i]} />)}
          </div>
          <LiveGap first={items[0]!} second={items[1]!} metric={metric} />
          {series && history.error && <p role="alert">Showing previous data. <button className="underline" onClick={() => history.refetch()}>Retry</button></p>}
          {!series ? <QueryState error={history.error} onRetry={history.refetch} loading="Loading trends…" /> : (
            <figure className="panel mt-4 p-5" data-highlight={highlight}>
              <figcaption className="flex flex-wrap items-center gap-4">
                <h2 className="font-semibold">{info.label} ({info.unit})</h2>
                {items.map((item, i) => (
                  <SeriesKey key={item.id} index={i} label={item.name} highlight={highlight} onHighlight={setHighlight} />
                ))}
                <ExpandChart />
              </figcaption>
              {!hasData ? <p className="my-8 text-center text-muted">No readings for this time range.</p> : (
              <div className="chart-space mt-4 h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series[0]!.timestamps.map((ts, i) => ({
                    ts, a: series[0]!.series[metric]?.[i], b: series[1]!.series[metric]?.[i],
                  }))}>
                    <CartesianGrid vertical={false} stroke="var(--line)" />
                    <XAxis dataKey="ts" type="number" domain={['dataMin', 'dataMax']} minTickGap={45} tick={{ fontSize: 12, fill: 'var(--muted)' }}
                      tickFormatter={ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} />
                    <YAxis width={55} tick={{ fontSize: 12, fill: 'var(--muted)' }} domain={['auto', 'auto']} />
                    <Tooltip isAnimationActive={false} labelFormatter={ts => formatDateTime(Number(ts))} contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line)' }} />
                    {items.map((item, i) => (
                      <Line key={item.id} className={`series-${i}`} name={item.name} dataKey={i ? 'b' : 'a'} stroke={`var(--series-${i+1})`}
                        strokeDasharray={i ? '6 3' : undefined} strokeWidth={2} dot={false} isAnimationActive={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              )}
              <p className="mt-2 text-xs text-muted">Current values update live. History refreshes every 15 s. Interval extremes are plotted at approximate times.</p>
            </figure>
          )}
        </>
      )}
    </div>
  )
}

function LiveGap({ first, second, metric }: { first: Equipment; second: Equipment; metric: Metric }) {
  const a = useLatest(first.id)
  const b = useLatest(second.id)
  const now = useNow()
  const live = useConnection().kind === 'live'
  const gap = readingGap(a, b, metric, now, live)
  return (
    <div className="reading-gap">
      <span>Absolute difference</span>
      {gap.value === undefined ? <span>{gap.reason}</span> : (
        <>
          <strong key={metric}>{formatValue(metric, gap.value)} {METRICS[metric].unit}</strong>
          <span>Both sampled at {formatTime(gap.timestamp)}</span>
        </>
      )}
    </div>
  )
}

function MotorCard({ item, index, metric, telemetry }: { item: Equipment; index: number; metric: Metric; telemetry?: Telemetry }) {
  const latest = useLatest(item.id)
  const now = useNow()
  const values = telemetry?.series[metric]?.filter(n => n !== null) ?? []
  return (
    <section className="panel p-4" style={{ borderTop: `3px solid var(--series-${index + 1})` }}>
      <div className="flex items-center justify-between">
        <Link to={`/equipment/${item.id}?metrics=${metric}`} className="font-semibold text-action">{item.name}</Link>
        {latest && <StatusLabel status={latest.status} />}
      </div>
      <p className="my-2 text-sm text-muted">{item.drives} · {item.site}</p>
      <div className="reading">{latest && <ReadingValue metric={metric} reading={latest.readings[metric]} now={now} />}</div>
      <div className="summary-line">
        <span>Low {formatValue(metric, values.length ? Math.min(...values) : null)}</span>
        <span>High {formatValue(metric, values.length ? Math.max(...values) : null)}</span>
        <span>{item.ratedKw} kW · {item.efficiencyClass}</span>
      </div>
    </section>
  )
}
