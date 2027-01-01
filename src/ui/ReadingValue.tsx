import type { Reading } from '../../shared/contracts.ts'
import { breach, METRICS, type Metric } from '../../shared/metrics.ts'
import { formatTime } from '../lib/clock.ts'

export type Freshness = 'fresh' | 'missing' | 'stale'
export function freshness(reading: Reading, metric: Metric, now: number): Freshness {
  if (reading.value === null) return 'missing'
  return now - reading.timestamp > METRICS[metric].staleAfterMs ? 'stale' : 'fresh'
}

export const formatValue = (metric: Metric, value: number | null | undefined) =>
  value == null ? 'N/A' : value.toLocaleString('en-US', { minimumFractionDigits: METRICS[metric].digits, maximumFractionDigits: METRICS[metric].digits })

/** Three separate states: a value (zero included), no value, and an old value. */
export function ReadingValue({ metric, reading, now, compact }: { metric: Metric; reading: Reading; now: number; compact?: boolean }) {
  const state = freshness(reading, metric, now)
  if (state === 'missing') return <span className="text-muted">N/A</span>
  const text = `${formatValue(metric, reading.value)}${compact ? '' : ` ${METRICS[metric].unit}`}`
  if (state === 'fresh') {
    const severity = compact && breach(metric, reading.value)
    // A new value is a new element, so CSS can light it up once. The text stays in one piece for screen readers.
    if (!compact) return <span key={text} className="reading-lit">{text}</span>
    if (!severity) return <span>{text}</span>
    const label = severity === 'critical' ? 'Critical' : 'Warning'
    return (
      <span className="limit-value" data-state={severity} title={label}>
        <span className="sr-only">{label} </span>{text}
      </span>
    )
  }
  const since = `Stale since ${formatTime(reading.timestamp)}`
  return (
    <span className="text-muted" title={since}>
      {text} {compact ? <span role="img" aria-label={since}>⚠</span> : <span className="block text-sm font-normal">⚠ {since}</span>}
    </span>
  )
}
