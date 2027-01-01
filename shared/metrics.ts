export const METRIC_KEYS = ['voltage', 'current', 'power', 'powerFactor', 'unbalance', 'harmonics', 'temperature', 'vibration', 'speed'] as const
export type Metric = (typeof METRIC_KEYS)[number]

interface MetricInfo {
  label: string
  unit: string
  digits: number
  /** A reading older than this is shown as stale. */
  staleAfterMs: number
  limits?: { warning: number; critical: number; /** `low`: the danger is falling below. */ side: 'high' | 'low' }
}

export const METRICS: Record<Metric, MetricInfo> = {
  voltage: { label: 'Voltage', unit: 'V', digits: 0, staleAfterMs: 10_000, limits: { warning: 380, critical: 360, side: 'low' } },
  current: { label: 'Current', unit: 'A', digits: 1, staleAfterMs: 10_000 },
  power: { label: 'Active power', unit: 'kW', digits: 1, staleAfterMs: 20_000 },
  powerFactor: { label: 'Power factor', unit: 'PF', digits: 2, staleAfterMs: 20_000 },
  unbalance: { label: 'Current unbalance', unit: '%', digits: 1, staleAfterMs: 10_000, limits: { warning: 5, critical: 10, side: 'high' } },
  harmonics: { label: 'Harmonic distortion', unit: '%', digits: 1, staleAfterMs: 10_000, limits: { warning: 8, critical: 12, side: 'high' } },
  temperature: { label: 'Winding temperature', unit: '°C', digits: 1, staleAfterMs: 10_000, limits: { warning: 110, critical: 130, side: 'high' } },
  vibration: { label: 'Vibration', unit: 'mm/s', digits: 1, staleAfterMs: 10_000, limits: { warning: 7, critical: 11, side: 'high' } },
  speed: { label: 'Speed', unit: 'RPM', digits: 0, staleAfterMs: 10_000 },
}

export type Severity = 'critical' | 'warning'
export function breach(metric: Metric, value: number | null): Severity | undefined {
  const limits = METRICS[metric].limits
  if (value === null || !limits) return undefined
  const beyond = (limit: number) => (limits.side === 'high' ? value >= limit : value <= limit)
  return beyond(limits.critical) ? 'critical' : beyond(limits.warning) ? 'warning' : undefined
}
