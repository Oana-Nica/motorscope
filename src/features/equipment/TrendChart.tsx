import { memo, useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Alert } from '../../../shared/contracts.ts'
import { METRICS, type Metric } from '../../../shared/metrics.ts'
import { formatDateTime } from '../../lib/clock.ts'
import type { Row } from '../../realtime/telemetryCache.ts'
import { ExpandChart } from '../../ui/ExpandChart.tsx'
import { formatValue } from '../../ui/ReadingValue.tsx'
import { SeriesKey } from '../../ui/SeriesKey.tsx'
import { StatusLabel } from '../../ui/StatusLabel.tsx'
import { axisTicks, durationLabel } from './timeRange.ts'

/** Every metric has its own chart, except temperature, which can share one with voltage. */
const colorOf = (metric: Metric) => (metric === 'temperature' ? 'var(--series-2)' : 'var(--series-1)')
const tick = { fill: 'var(--muted)', fontSize: 12 }

function extent(rows: Row[], metric: Metric) {
  let min = Infinity
  let max = -Infinity
  for (const row of rows) {
    const v = row[metric]
    if (v == null) continue
    if (v < min) min = v
    if (v > max) max = v
  }
  return min > max ? undefined : { min, max }
}

/** One metric with its limits, or two metrics that each get their own axis. Drag to zoom. */
export const TrendChart = memo(function TrendChart({ rows, metrics, onZoom, marker, live }: {
  live: boolean
  marker?: Alert
  rows: Row[]; metrics: [Metric] | [Metric, Metric]; onZoom: (from: number, to: number) => void
}) {
  const [drag, setDrag] = useState<{ start: number; end: number }>()
  const [highlight, setHighlight] = useState<number>()
  const [compact, setCompact] = useState(false)
  const single = metrics.length === 1
  const axes = useMemo(() => metrics.map((metric) => {
    const range = extent(rows, metric)
    const limits = single ? METRICS[metric].limits : undefined
    if (!range) return { metric, range, ticks: [0, 1] }
    // Always show the nearest limit, so the distance to it can be judged.
    return { metric, range, ticks: axisTicks(Math.min(range.min, limits?.warning ?? Infinity), Math.max(range.max, limits?.warning ?? -Infinity)) }
  }), [rows, metrics, single])

  const span = (rows.at(-1)?.ts ?? 0) - (rows[0]?.ts ?? 0)
  const formatTick = (ts: number) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(span < 600_000 && { second: '2-digit' }) })
  const selecting = !!drag
  const duration = drag ? Math.abs(drag.end - drag.start) : 0
  const canZoom = duration >= 10_000
  useEffect(() => {
    if (!selecting) return
    const cancel = () => setDrag(undefined)
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', cancel)
    }
  }, [selecting])

  const finish = () => {
    if (drag && canZoom) onZoom(Math.min(drag.start, drag.end), Math.max(drag.start, drag.end))
    setDrag(undefined)
  }
  const title = metrics.map((m) => METRICS[m].label).join(' and ')
  const last = live ? rows.at(-1) : undefined
  const empty = axes.every((a) => !a.range)
  const primary = METRICS[metrics[0]]
  const limits = single && !empty ? primary.limits : undefined
  const thresholds = limits ? (['warning', 'critical'] as const).filter(level => {
    const { ticks } = axes[0]!
    return limits[level] >= ticks[0]! && limits[level] <= ticks.at(-1)!
  }) : []

  return (
    <figure className="panel p-4" data-highlight={highlight} data-alert={marker?.id}
      tabIndex={marker ? -1 : undefined} aria-describedby={marker ? 'marked-alert' : undefined}
      aria-label={`${title} over time. The same data is summarized in the table below.`}>
      <figcaption className="relative flex min-h-9 flex-wrap gap-2 text-sm">
        {metrics.map((m, i) => single ? (
          <span key={m} className="flex items-center gap-2 font-medium">
            <span aria-hidden className="h-0.5 w-4" style={{ background: colorOf(m) }} />{METRICS[m].label} ({METRICS[m].unit})
          </span>
        ) : (
          <SeriesKey key={m} index={i} label={`${METRICS[m].label} (${METRICS[m].unit})`}
            side={compact ? (i ? 'Right' : 'Left') : undefined} highlight={highlight} onHighlight={setHighlight} />
        ))}
        <ExpandChart />
        {drag && <span className="zoom-hint" data-ready={canZoom}>
          {durationLabel(duration)} · {canZoom ? 'Release to zoom' : 'Select at least 10 s'}
          <span>Esc to cancel</span>
        </span>}
      </figcaption>
      {marker && (
        <div key={marker.occurredAt} id="marked-alert" className="marked-alert" data-severity={marker.severity}>
          <StatusLabel status={marker.severity} />
          <span>{METRICS[marker.metric].label} <strong>{formatValue(marker.metric, marker.value)} {METRICS[marker.metric].unit}</strong></span>
          <span className="inline-flex items-center gap-2"><i aria-hidden />Alert at {formatDateTime(marker.occurredAt)}</span>
        </div>
      )}
      {empty ? <p className="grid h-56 place-items-center text-sm text-muted">No data in this time range.</p> : (
        <div className="chart-space relative mt-2 h-56 cursor-crosshair select-none">
          <ResponsiveContainer width="100%" height="100%" onResize={single ? undefined : width => setCompact(width < 430)}>
            <LineChart data={rows} syncId="equipment" syncMethod="value" margin={{ top: 8, right: single ? 8 : 0, bottom: 0, left: 0 }}
              onMouseDown={(e) => { if (e.activeLabel !== undefined) setDrag({ start: Number(e.activeLabel), end: Number(e.activeLabel) }) }}
              onMouseMove={(e) => { if (drag && e.activeLabel !== undefined) setDrag({ ...drag, end: Number(e.activeLabel) }) }}
              onMouseUp={finish} onMouseLeave={() => setDrag(undefined)}>
              <CartesianGrid vertical={false} stroke="var(--line)" yAxisId={metrics[0]} />
              <XAxis dataKey="ts" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={formatTick} tick={tick} stroke="var(--line)" minTickGap={60} />
              {axes.map(({ metric, ticks }, i) => (
                <YAxis key={metric} yAxisId={metric} orientation={i ? 'right' : 'left'} width={single ? 42 : compact ? 36 : 58} tick={single ? tick : { ...tick, fill: colorOf(metric) }} axisLine={false} tickLine={false}
                  ticks={ticks} interval={0} domain={[ticks[0]!, ticks.at(-1)!]} allowDataOverflow
                  label={single || compact ? undefined : { value: `${METRICS[metric].label} (${METRICS[metric].unit})`, angle: i ? 90 : -90, position: i ? 'insideRight' : 'insideLeft', style: { textAnchor: 'middle' }, fill: colorOf(metric), fontSize: 12 }} />
              ))}
              <Tooltip active={selecting ? false : undefined} isAnimationActive={false} labelFormatter={(ts) => formatDateTime(Number(ts))}
                formatter={(value, name) => { const m = name as Metric; return [`${formatValue(m, value as number)} ${METRICS[m].unit}`, METRICS[m].label] }}
                contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, fontSize: 13 }} itemStyle={{ color: 'var(--ink)' }} />
              {limits && thresholds.map(level => (
                <ReferenceLine key={level} yAxisId={metrics[0]} y={limits[level]} stroke={`var(--${level}-ink)`}
                  strokeWidth={1.5} strokeDasharray={level === 'warning' ? '6 4' : '2 3'} />
              ))}
              {metrics.map((m, i) => <Line key={m} className={`series-${i}`} strokeDasharray={i ? '6 3' : undefined} yAxisId={m} dataKey={m} name={m} stroke={colorOf(m)} strokeWidth={2} strokeLinejoin="round" dot={false} connectNulls={false} isAnimationActive={false} />)}
              {last && metrics.map(m => last[m] != null && <ReferenceDot key={`live-${m}`} className="live-dot" yAxisId={m} x={last.ts} y={last[m]!} r={4}
                fill={colorOf(m)} stroke={colorOf(m)} />)}
              {marker && <ReferenceLine className="alert-marker" yAxisId={marker.metric} x={marker.occurredAt}
                stroke={`var(--${marker.severity}-ink)`} strokeWidth={2} strokeDasharray="4 3" />}
              {drag && <ReferenceArea yAxisId={metrics[0]} x1={Math.min(drag.start, drag.end)} x2={Math.max(drag.start, drag.end)}
                stroke={canZoom ? 'var(--action)' : 'var(--warning-ink)'} strokeOpacity={.7} strokeDasharray="4 3"
                fill={canZoom ? 'var(--action)' : 'var(--warning)'} fillOpacity={0.15} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      {limits && <div className="flex flex-wrap justify-end gap-x-4 gap-y-2 text-xs font-medium">
        {thresholds.map(level => (
          <span key={level} style={{ color: `var(--${level}-ink)` }} className="flex items-center gap-2">
            <span aria-hidden className="w-5 border-t-2" style={{ borderStyle: level === 'warning' ? 'dashed' : 'dotted' }} />
            {level === 'warning' ? 'Warning' : 'Critical'} {limits.side === 'low' ? '≤' : '≥'} {limits[level]} {primary.unit}
          </span>
        ))}
      </div>}
    </figure>
  )
})
