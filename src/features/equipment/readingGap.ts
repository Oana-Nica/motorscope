import type { Latest } from '../../../shared/contracts.ts'
import { METRICS, type Metric } from '../../../shared/metrics.ts'
import { freshness } from '../../ui/ReadingValue.tsx'

/** The simulator timestamps both machines on the same one-second clock. */
export function readingGap(a: Latest | undefined, b: Latest | undefined, metric: Metric, now: number, live: boolean) {
  if (!live) return { reason: 'Waiting for a live connection' }
  if (!a || !b) return { reason: 'Waiting for readings' }
  if (a.status === 'offline' || b.status === 'offline') return { reason: 'Motor offline' }
  const first = a.readings[metric]
  const second = b.readings[metric]
  if (first.value === null || second.value === null) return { reason: 'Missing reading' }
  if (freshness(first, metric, now) !== 'fresh' || freshness(second, metric, now) !== 'fresh') {
    return { reason: 'Stale reading' }
  }
  if (first.timestamp !== second.timestamp) return { reason: 'Waiting for matching timestamps' }
  // Use the same decimal rounding as the two cards, without grouping separators.
  const displayed = (value: number) => Number(value.toLocaleString('en-US', {
    maximumFractionDigits: METRICS[metric].digits, useGrouping: false,
  }))
  return { value: displayed(Math.abs(displayed(first.value) - displayed(second.value))), timestamp: first.timestamp }
}
