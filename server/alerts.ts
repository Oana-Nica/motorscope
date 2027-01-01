import type { Alert } from '../shared/contracts.ts'
import { breach, METRIC_KEYS, type Metric } from '../shared/metrics.ts'
import { fleet, valueAt } from './simulator.ts'

const KEEP_RESOLVED = 200
let nextId = 1
const open = new Map<string, Alert>()
let resolved: Alert[] = []

const raise = (id: number, metric: Metric, severity: Alert['severity'], value: number, second: number) => {
  const machine = fleet[id - 1]!
  open.set(`${id}:${metric}`, {
    id: nextId++, equipmentId: id, equipmentName: machine.name, site: machine.site,
    metric, severity, value, occurredAt: second * 1000, status: 'active',
  })
}

/** Checks one slice of the fleet and says whether any alert changed. */
export function scan(second: number, slice: number, slices: number): boolean {
  let changed = false
  for (let i = slice; i < fleet.length; i += slices) {
    const { id } = fleet[i]!
    for (const metric of METRIC_KEYS) {
      const value = valueAt(id, metric, second)
      if (value === null) continue
      const key = `${id}:${metric}`
      const severity = breach(metric, value)
      const current = open.get(key)
      if (severity && !current) {
        raise(id, metric, severity, value, second)
        changed = true
      } else if (current && severity === 'critical' && current.severity === 'warning') {
        // Escalation needs attention again, even if the warning was acknowledged.
        Object.assign(current, { severity, value, occurredAt: second * 1000, status: 'active' })
        changed = true
      } else if (current && !severity && second * 1000 - current.occurredAt > 60_000) {
        // Open for at least a minute, so a noisy signal at the limit does not flap.
        open.delete(key)
        resolved = [{ ...current, status: 'resolved' as const }, ...resolved].slice(0, KEEP_RESOLVED)
        changed = true
      }
    }
  }
  return changed
}

export const listAlerts = () => [...open.values(), ...resolved].sort((a, b) => b.occurredAt - a.occurredAt || b.id - a.id)
export const findOpenAlert = (id: number) => [...open.values()].find((a) => a.id === id)
