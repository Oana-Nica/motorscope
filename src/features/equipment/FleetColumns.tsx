import { useState } from 'react'
import { z } from 'zod'
import { metricSchema } from '../../../shared/contracts.ts'
import { METRICS, METRIC_KEYS, type Metric } from '../../../shared/metrics.ts'

export type SensorColumn = [Metric, string]
const COLUMNS: SensorColumn[] = [
  ['power', 'Power'], ['current', 'Current'], ['unbalance', 'Unbalance'],
  ['temperature', 'Winding'], ['vibration', 'Vibration'], ['speed', 'Speed'],
  ['voltage', 'Voltage'], ['powerFactor', 'Power factor'], ['harmonics', 'Harmonics'],
]
const storageKey = 'motorscope-fleet-layout'
const schema = z.object({ metrics: z.array(metricSchema), compact: z.boolean() })
type Layout = z.infer<typeof schema>
const defaults: Layout = { metrics: ['power', 'current', 'unbalance', 'temperature', 'vibration'], compact: false }

function loadLayout() {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) return schema.parse(JSON.parse(raw))
  } catch { /* A blocked or outdated preference can be ignored. */ }
  return defaults
}

export function useFleetLayout(sort: string) {
  const [layout, setLayout] = useState(loadLayout)
  // A shared sort link should always show the column it orders by.
  const visible = COLUMNS.filter(([m]) => m === sort || layout.metrics.includes(m))
  const save = (next: Layout) => {
    setLayout(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Session only. */ }
  }
  return {
    visible, compact: layout.compact,
    toggleCompact: () => save({ ...layout, compact: !layout.compact }),
    setColumns: (metrics: Metric[]) => save({ ...layout, metrics }),
  }
}

export function FleetColumns({ visible, onChange }: { visible: typeof COLUMNS; onChange: (metrics: Metric[]) => void }) {
  const metrics = visible.map(([m]) => m)
  return (
    <details className="column-menu" onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
    }} onKeyDown={e => {
      if (e.key === 'Escape') {
        e.currentTarget.open = false
        e.currentTarget.querySelector('summary')?.focus()
      }
    }}>
      <summary className="btn">Columns</summary>
      <div className="panel">
        <div className="column-count">Sensor columns <span>{metrics.length} / {COLUMNS.length}</span></div>
        {COLUMNS.map(([m, label]) => (
          <label key={m}>
            <input type="checkbox" aria-label={label} checked={metrics.includes(m)}
              onChange={e => onChange(e.target.checked ? [...metrics, m] : metrics.filter(k => k !== m))} />
            {label}<small>{METRICS[m].unit}</small>
          </label>
        ))}
        <div className="column-actions">
          <button type="button" onClick={() => onChange([...METRIC_KEYS])}>Show all</button>
          <button type="button" onClick={() => onChange(defaults.metrics)}>Reset columns</button>
        </div>
      </div>
    </details>
  )
}
