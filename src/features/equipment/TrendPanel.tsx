import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { METRIC_KEYS, METRICS, type Metric } from '../../../shared/metrics.ts'
import { serverNow } from '../../lib/clock.ts'
import { useFilters } from '../../lib/useFilters.ts'
import { useApi, useLiveTail } from '../../realtime/RealtimeProvider.tsx'
import { keys, type Row } from '../../realtime/telemetryCache.ts'
import { QueryState } from '../../ui/QueryState.tsx'
import { formatValue } from '../../ui/ReadingValue.tsx'
import { TableViewport } from '../../ui/TableViewport.tsx'
import { alertKey, useAlerts } from '../alerts/useAlerts.ts'
import { parseMetrics, parseRange, PRESET_LABELS, PRESETS, toRows, validateWindow, type Preset, type TimeRange } from './timeRange.ts'
import { TrendChart } from './TrendChart.tsx'

const PAIR: [Metric, Metric] = ['voltage', 'temperature']
const SINGLE = Object.fromEntries(METRIC_KEYS.map((m) => [m, [m]])) as Record<Metric, [Metric]>
const NO_TAIL: Row[] = []

export function TrendPanel({ id }: { id: number }) {
  const api = useApi()
  const [filters, setFilters] = useFilters(['range', 'from', 'to', 'metrics', 'split', 'alert'])
  const range = parseRange(filters)
  const metrics = parseMetrics(filters.metrics)
  const live = range.kind === 'preset'
  const tail = useLiveTail(id)
  const { data: alerts } = useAlerts()
  const selected = filters.alert && !live
    ? alerts?.find(a => a.equipmentId === id && alertKey(a) === filters.alert)
    : undefined

  // The window is part of the key, so zooming in asks the server for finer detail.
  const history = useQuery({
    queryKey: keys.telemetry(id, { range, metrics }),
    queryFn: ({ signal }) => {
      const to = live ? serverNow() : range.to
      return api.getTelemetry(id, { metrics, to, from: live ? to - PRESETS[range.preset] : range.from }, signal)
    },
    placeholderData: (previous, query) => (query?.queryKey[2] === id ? previous : undefined),
    refetchOnMount: live ? 'always' : true, // a cached copy would leave a gap before the live points
    refetchInterval: live ? 5 * 60_000 : false,
  })
  const rows = useMemo(() => history.data && toRows(history.data, live ? tail : NO_TAIL), [history.data, live, tail])

  // Only mark the actual window returned by the server, never a placeholder or future data.
  const marker = selected && history.data && !history.isPlaceholderData &&
    selected.occurredAt >= history.data.from && selected.occurredAt <= history.data.to &&
    metrics.includes(selected.metric) ? selected : undefined

  const chartsRef = useRef<HTMLDivElement>(null)
  const visited = useRef<string | undefined>(undefined)
  const target = marker && alertKey(marker)
  useEffect(() => {
    if (!filters.alert) visited.current = undefined
    if (!target || visited.current === target) return
    const chart = chartsRef.current?.querySelector<HTMLElement>('figure[data-alert]')
    if (!chart) return
    const frame = requestAnimationFrame(() => {
      visited.current = target
      chart.focus({ preventScroll: true })
      chart.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [target, filters.alert])

  // Stable, so a live update re-renders a chart only when its data changed.
  const setWindow = useCallback((from: number, to: number) =>
    setFilters({ range: '', from: String(from), to: String(to) }, { replace: false }), [setFilters])

  const toggle = (metric: Metric) => {
    const next = metrics.includes(metric) ? metrics.filter((m) => m !== metric) : [...metrics, metric]
    if (next.length) setFilters({ metrics: next.join(',') })
  }
  const canPair = PAIR.every((m) => metrics.includes(m))
  const paired = canPair && !filters.split
  const charts = [...(paired ? [PAIR] : []), ...metrics.filter((m) => !paired || !PAIR.includes(m)).map((m) => SINGLE[m])]

  return (
    <section aria-labelledby="trends">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="trends" className="text-lg font-semibold">Trends</h2>
        {live ? <span className="text-xs text-muted">Drag to zoom · 10 s minimum</span> : (
          <button className="btn" onClick={() => setFilters({ range: '15m', from: '', to: '', alert: '' })}>Return to last 15 min</button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Time range">
        {(Object.keys(PRESETS) as Preset[]).map((p) => (
          <button key={p} className="btn" aria-pressed={live && range.preset === p} onClick={() => setFilters({ range: p, from: '', to: '', alert: '' }, { replace: false })}>{PRESET_LABELS[p]}</button>
        ))}
        <details key={JSON.stringify(range)} open={!live}>
          <summary className="btn list-none">Custom range</summary>
          <CustomRange range={range} onApply={setWindow} />
        </details>
      </div>
      <div className="metric-picker mt-3 flex flex-wrap items-center gap-2 text-sm">
        {METRIC_KEYS.map((m) => (
          <label key={m} className="flex items-center gap-2"><input type="checkbox" checked={metrics.includes(m)} onChange={() => toggle(m)} />{METRICS[m].label}</label>
        ))}
        {canPair && <button className="btn ml-auto" onClick={() => setFilters({ split: paired ? '1' : '' })}>{paired ? 'Separate voltage and temperature' : 'Combine voltage and temperature'}</button>}
      </div>
      {!rows || !history.data ? <QueryState error={history.error} onRetry={history.refetch} loading="Loading history…" /> : (
        <>
          {history.error && <p role="alert" className="mt-3 text-sm">Could not load this range: {history.error.message}. <button className="underline" onClick={() => history.refetch()}>Try again</button></p>}
          <div ref={chartsRef} className={`mt-3 grid gap-4 ${history.isPlaceholderData ? 'opacity-60' : ''}`}>
            {charts.map((m) => <TrendChart key={m.join()} rows={rows} metrics={m} onZoom={setWindow} live={live && !history.isPlaceholderData}
              marker={marker && m.includes(marker.metric) ? marker : undefined} />)}
          </div>
          <p className="mt-2 text-sm text-muted">
            {history.data.sourceSamples.toLocaleString('en-US')} samples per metric, drawn as {history.data.timestamps.length} historical points.
            {history.data.samplesPerBucket > 1 && ' Each interval keeps its lowest and highest values. Times are approximate at this scale.'}
          </p>
          {live && <p className="text-xs text-muted">New readings are appended between history refreshes.</p>}
          <Summary rows={rows} metrics={metrics} />
        </>
      )}
    </section>
  )
}

const toInput = (ts: number) => new Date(ts - new Date(ts).getTimezoneOffset() * 60_000).toISOString().slice(0, 19)

function CustomRange({ range, onApply }: { range: TimeRange; onApply: (from: number, to: number) => void }) {
  const [from, setFrom] = useState(range.kind === 'fixed' ? toInput(range.from) : '')
  const [to, setTo] = useState(range.kind === 'fixed' ? toInput(range.to) : '')
  const [error, setError] = useState<string>()
  return (
    <form className="mt-2 flex flex-wrap items-center gap-2 text-sm" onSubmit={(e) => {
      e.preventDefault()
      const window = [new Date(from).getTime(), new Date(to).getTime()] as const
      const problem = validateWindow(...window, serverNow())
      setError(problem)
      if (!problem) onApply(...window)
    }}>
      <input className="field" type="datetime-local" step={1} aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} />
      <span>to</span>
      <input className="field" type="datetime-local" step={1} aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} />
      <button className="btn">Apply</button>
      {error && <span role="alert">{error}</span>}
    </form>
  )
}

/** The text alternative to the charts. */
function Summary({ rows, metrics }: { rows: Row[]; metrics: Metric[] }) {
  return (
    <details className="panel mt-3 overflow-hidden">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Summary table for this range</summary>
      <TableViewport className="border-t border-line">
        <table className="table" aria-label="Trend summary">
          <thead><tr><th>Metric</th><th className="num">Lowest</th><th className="num">Highest</th><th className="num">Last plotted</th></tr></thead>
          <tbody>
            {metrics.map((m) => {
              const values = rows.map((r) => r[m]).filter((v) => v != null)
              return (
                <tr key={m}>
                  <td>{METRICS[m].label} ({METRICS[m].unit})</td>
                  <td className="num">{formatValue(m, values.length ? Math.min(...values) : null)}</td>
                  <td className="num">{formatValue(m, values.length ? Math.max(...values) : null)}</td>
                  <td className="num">{formatValue(m, rows.at(-1)?.[m])}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableViewport>
    </details>
  )
}
