import { z } from 'zod'
import { statusSchema, type EquipmentItem } from '../shared/contracts.ts'
import { METRICS, METRIC_KEYS } from '../shared/metrics.ts'

export const orderColumn = z.enum(['name', 'site', 'status', ...METRIC_KEYS])

/** Sort the full filtered snapshot. A missing or stale measurement ranks last in either direction. */
export function fleetOrder(column: z.infer<typeof orderColumn>, direction: 'asc' | 'desc', now: number) {
  const sign = direction === 'asc' ? 1 : -1
  return (a: EquipmentItem, b: EquipmentItem) => {
    const tie = a.id - b.id
    if (column === 'name' || column === 'site') return sign * a[column].localeCompare(b[column]) || tie
    if (column === 'status') {
      return sign * (statusSchema.options.indexOf(a.latest.status) - statusSchema.options.indexOf(b.latest.status)) || tie
    }
    const x = a.latest.readings[column]
    const y = b.latest.readings[column]
    const limit = METRICS[column].staleAfterMs
    const unavailableX = x.value === null || now - x.timestamp > limit
    const unavailableY = y.value === null || now - y.timestamp > limit
    if (unavailableX || unavailableY) return Number(unavailableX) - Number(unavailableY) || tie
    return sign * (x.value! - y.value!) || tie
  }
}
