import type { Latest } from '../../../shared/contracts.ts'
import { breach, METRICS, type Metric } from '../../../shared/metrics.ts'
import { freshness } from '../../ui/ReadingValue.tsx'

/** Keep real breaches visible even when a second sensor stops reporting. */
export function partCondition(metrics: Metric[], readings: Latest['readings'], now: number) {
  const states = metrics.map((m) => {
    const quality = freshness(readings[m], m, now)
    return quality === 'fresh' ? breach(m, readings[m].value) : quality
  })
  for (const state of ['critical', 'warning', 'stale', 'missing'] as const) {
    if (states.includes(state)) return state
  }
  return metrics.some((m) => METRICS[m].limits) ? 'normal' : 'none'
}
