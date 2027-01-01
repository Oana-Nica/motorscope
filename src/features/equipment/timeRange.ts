import { MAX_SAMPLES, type Telemetry } from '../../../shared/contracts.ts'
import { METRIC_KEYS, type Metric } from '../../../shared/metrics.ts'
import type { Row } from '../../realtime/telemetryCache.ts'

export const PRESETS = { '15m': 900_000, '1h': 3_600_000, '6h': 21_600_000, '24h': 86_400_000, max: MAX_SAMPLES * 1000 - 1 } as const
export type Preset = keyof typeof PRESETS
export const PRESET_LABELS: Record<Preset, string> = { '15m': '15 min', '1h': '1 hour', '6h': '6 hours', '24h': '24 hours', max: '100,000 samples' }

export function durationLabel(ms: number): string {
  const total = Math.floor(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const seconds = total % 60
  return [hours && `${hours} h`, minutes && `${minutes} min`, seconds && `${seconds} s`].filter(Boolean).join(' ') || '0 s'
}

/** A preset follows the present; a fixed window stays where it is. */
export type TimeRange = { kind: 'preset'; preset: Preset } | { kind: 'fixed'; from: number; to: number }

export function parseRange(params: { range?: string; from?: string; to?: string }): TimeRange {
  const from = Number(params.from)
  const to = Number(params.to)
  if (params.from && params.to && from < to) return { kind: 'fixed', from, to }
  return { kind: 'preset', preset: params.range && params.range in PRESETS ? (params.range as Preset) : '1h' }
}

export function parseMetrics(value: string | undefined): Metric[] {
  const chosen = METRIC_KEYS.filter((m) => value?.split(',').includes(m))
  return chosen.length ? chosen : ['voltage', 'temperature', 'vibration']
}

export function validateWindow(from: number, to: number, now: number): string | undefined {
  if (!from || !to) return 'Enter a start and an end.'
  if (from >= to) return 'The start must be before the end.'
  if (from > now) return 'The start is in the future.'
  if (to - from > PRESETS.max) return 'Choose a window of at most 27 hours (100,000 samples).'
}

/** History from REST, followed by the live points that are newer than it. */
export function toRows(history: Telemetry, tail: Row[]): Row[] {
  const rows: Row[] = history.timestamps.map((ts, i) => {
    const row: Row = { ts }
    for (const metric of METRIC_KEYS) {
      const series = history.series[metric]
      if (series) row[metric] = series[i] ?? null
    }
    return row
  })
  return [...rows, ...tail.filter((r) => r.ts > history.to)]
}

/** Round axis steps covering the data. */
export function axisTicks(min: number, max: number): number[] {
  // The smallest of 1, 2 or 5 times a power of ten that gives at most four steps.
  const rough = Math.max((max - min) / 4, 0.05)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough * 0.999)!
  const first = Math.floor(min / step)
  const count = Math.max(2, Math.ceil(max / step) - first + 1)
  return Array.from({ length: count }, (_, i) => Number(((first + i) * step).toPrecision(12)))
}
