import type { Energy } from '../shared/contracts.ts'
import { EFFICIENCY, fleet, SITES, valueAt } from './simulator.ts'

const ASSUMPTIONS = { co2KgPerKwh: 0.28, pricePerKwh: 0.12 }
const HOURS_PER_YEAR = 8760

/**
 * Energy is active power integrated over time. The avoidable part is what an
 * IE3 motor would have saved doing the same work.
 */
export function energyFor(siteNames: string[], hours: number, now: number): Energy {
  const step = hours <= 24 ? 600 : 3600
  const times = Array.from({ length: (hours * 3600) / step }, (_, i) => now - now % step - i * step).reverse()
  const demand = times.map((t) => ({ ts: t * 1000, kw: 0 }))
  const motors = fleet.filter((m) => siteNames.includes(m.site)).map((motor) => {
    let kwh = 0
    times.forEach((t, i) => {
      const kw = valueAt(motor.id, 'power', t) ?? 0
      demand[i]!.kw += kw
      kwh += (kw * step) / 3600
    })
    return { motor, kwh, avoidable: kwh * (1 - EFFICIENCY[motor.efficiencyClass] / EFFICIENCY.IE3) }
  })
  return {
    hours, assumptions: ASSUMPTIONS,
    demand: demand.map((d) => ({ ts: d.ts, kw: Math.round(d.kw) })),
    sites: SITES.filter((s) => siteNames.includes(s.name)).map(({ name, industry }) => {
      const own = motors.filter((m) => m.motor.site === name)
      return {
        name, industry, motors: own.length,
        kwh: own.reduce((sum, m) => sum + m.kwh, 0), avoidableKwh: own.reduce((sum, m) => sum + m.avoidable, 0),
      }
    }),
    opportunities: motors.filter((m) => m.avoidable > 0).sort((a, b) => b.avoidable - a.avoidable).slice(0, 10)
      .map(({ motor, avoidable }) => ({
        equipmentId: motor.id, equipmentName: motor.name, site: motor.site, ratedKw: motor.ratedKw,
        efficiencyClass: motor.efficiencyClass, avoidableKwhPerYear: Math.round((avoidable / hours) * HOURS_PER_YEAR),
      })),
  }
}
