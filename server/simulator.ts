import type { Equipment, Latest, Prediction, Reading, Status } from '../shared/contracts.ts'
import { breach, METRIC_KEYS, type Metric } from '../shared/metrics.ts'

/**
 * Three-phase motors in several industries. Every value is a pure function of
 * (motor, metric, second), so REST snapshots, history and live events always
 * agree, and the second doubles as the event sequence.
 */
export const SITES = [
  { name: 'Harbour refinery', tag: 'RF', industry: 'Oil and gas', drives: ['Reagent dosing pump', 'Feed pump', 'Cooling fan', 'Agitator', 'Gas compressor'] },
  { name: 'Eastfield wastewater works', tag: 'WW', industry: 'Water and waste', drives: ['Aerator', 'Sludge pump', 'Lift pump', 'Mixer', 'Blower'] },
  { name: 'Ridge power station', tag: 'PS', industry: 'Power and utilities', drives: ['Boiler feed pump', 'Induced draft fan', 'Condensate pump', 'Coal conveyor', 'Cooling water pump'] },
  { name: 'Norwood chemical plant', tag: 'CH', industry: 'Chemicals', drives: ['Reactor agitator', 'Transfer pump', 'Centrifuge', 'Vacuum pump', 'Extraction fan'] },
  { name: 'Kestrel mine', tag: 'MN', industry: 'Mining and metallurgy', drives: ['Ore conveyor', 'Crusher', 'Slurry pump', 'Ventilation fan', 'Ball mill'] },
  { name: 'Millbrook assembly plant', tag: 'MF', industry: 'Manufacturing', drives: ['Line conveyor', 'Air compressor', 'Hydraulic pump', 'Paint booth fan', 'Chiller'] },
]
const RATINGS = [7.5, 15, 30, 55, 75, 110, 160, 250]
const DAY = 86_400
const FAULT_CYCLE = 3 * DAY
const startedAt = Math.floor(Date.now() / 1000)

function random(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

export const fleet: Equipment[] = Array.from({ length: 600 }, (_, i) => {
  const id = i + 1
  const site = SITES[i % SITES.length]!
  const number = Math.floor(i / SITES.length)
  return {
    id, name: `${site.tag}-M-${String(number + 1).padStart(3, '0')}`,
    drives: site.drives[number % site.drives.length]!, site: site.name, industry: site.industry,
    ratedKw: RATINGS[Math.floor(random(id + 0.1) * RATINGS.length)]!,
    efficiencyClass: (['IE1', 'IE2', 'IE3', 'IE3'] as const)[Math.floor(random(id + 0.6) * 4)]!,
  }
})
export const findEquipment = (id: number) => fleet[id - 1]
export const EFFICIENCY = { IE1: 0.895, IE2: 0.925, IE3: 0.945 }

export const FAULTS = ['stator', 'dip', 'missing', 'frozen'] as const
export type Fault = (typeof FAULTS)[number]
const injected = new Map<number, { fault: Fault; from: number; to: number }[]>()
export function injectFault(id: number, fault: Fault, second: number) {
  injected.set(id, [...(injected.get(id) ?? []), { fault, from: second, to: second + 45 }])
}
const activeFault = (id: number, fault: Fault, second: number) =>
  injected.get(id)?.find((f) => f.fault === fault && second >= f.from && second < f.to)

/** Developing faults: how each one shows in the measurements when fully developed. */
interface Profile {
  fault: string
  component: Prediction['component']
  effect: Partial<Record<Metric, number>>
  signs: [Metric, string][]
  actions: string[]
}
const PROFILES: Profile[] = [
  { fault: 'Bearing wear', component: 'Motor', effect: { vibration: 10, temperature: 18 },
    signs: [['vibration', 'Bearing frequencies growing in the current signature'], ['temperature', 'Rising together with vibration']],
    actions: ['Check lubrication and plan a bearing replacement', 'Include this motor in the next scheduled stop'] },
  { fault: 'Broken rotor bars', component: 'Rotor', effect: { vibration: 6, temperature: 28, speed: -22, power: 0.06 },
    signs: [['speed', 'Slip increasing at the same load'], ['temperature', 'Running hotter at the same load']],
    actions: ['Confirm with a rotor test at the next stop', 'Avoid repeated direct starts until inspected'] },
  { fault: 'Stator insulation fault', component: 'Stator', effect: { unbalance: 11, temperature: 50 },
    signs: [['unbalance', 'Phase currents drifting apart'], ['temperature', 'Winding temperature above its usual range']],
    actions: ['Measure insulation resistance', 'Prepare a replacement motor'] },
  { fault: 'Misalignment or load fault', component: 'Load', effect: { vibration: 9, power: 0.12 },
    signs: [['vibration', 'Vibration at running speed increasing'], ['power', 'More power for the same work']],
    actions: ['Check coupling alignment', 'Inspect the impeller or belt for wear'] },
  { fault: 'Supply quality problem', component: 'Power', effect: { voltage: -46, harmonics: 10 },
    signs: [['harmonics', 'Harmonic distortion increasing'], ['voltage', 'Voltage dropping under load']],
    actions: ['Check supply connections and nearby drives', 'Review harmonic filtering'] },
]
const isStopped = (id: number) => id % 17 === 0
const lastContact = (id: number) => (id % 199 === 0 ? startedAt - 7200 : Infinity)
const profileOf = (id: number) => (id % 11 === 0 && !isStopped(id) ? PROFILES[(id / 11) % PROFILES.length] : undefined)
/** 0 to 1 over three days, after which the motor is "repaired". */
const development = (id: number, second: number) => (second / FAULT_CYCLE + random(id + 0.3)) % 1

function physical(id: number, metric: Metric, second: number): number {
  const stopped = isStopped(id)
  const { ratedKw, efficiencyClass } = fleet[id - 1]!
  const noise = random(id * 31 + (second % 1_000_000) * 1.37 + METRIC_KEYS.indexOf(metric) * 7.7) - 0.5
  const wave = Math.sin(second / 600 + random(id) * Math.PI * 2)
  const load = 0.62 + random(id + 0.8) * 0.2 + 0.08 * Math.sin((second / DAY) * Math.PI * 2) + wave * 0.03
  const added = (profileOf(id)?.effect[metric] ?? 0) * development(id, second)
  const stator = activeFault(id, 'stator', second) ? 1 : 0
  switch (metric) {
    case 'voltage': return 402 + random(id + 0.2) * 6 - wave * 2 + noise + added - (activeFault(id, 'dip', second) ? 52 : 0)
    case 'power': return stopped ? 0 : ((ratedKw * load) / EFFICIENCY[efficiencyClass]) * (1 + added + noise * 0.01)
    case 'powerFactor': return stopped ? 0 : 0.7 + load * 0.2 + noise * 0.004
    case 'current': {
      if (stopped) return 0
      const at = (m: Metric) => physical(id, m, second)
      return (at('power') * 1000) / (Math.sqrt(3) * at('voltage') * at('powerFactor'))
    }
    case 'unbalance': return stopped ? 0 : 1 + random(id + 0.9) + wave * 0.2 + noise * 0.2 + added + stator * 11
    case 'harmonics': return 2.5 + random(id + 0.4) * 1.5 + wave * 0.2 + noise * 0.2 + added
    case 'temperature': return stopped ? 24 + wave : 72 + random(id + 0.5) * 14 + wave * 3 + noise * 0.8 + added + stator * 58
    case 'vibration': return stopped ? 0 : 2 + random(id + 0.7) * 1.5 + wave * 0.3 + noise * 0.2 + added
    case 'speed': return stopped ? 0 : 1488 - load * 14 + noise * 2 + added
  }
}

export function valueAt(id: number, metric: Metric, second: number): number | null {
  if (second > lastContact(id)) return null
  if (metric === 'vibration' && (activeFault(id, 'missing', second) || (id % 29 === 0 && second % 600 < 120))) return null
  if (metric === 'temperature' && activeFault(id, 'frozen', second)) return null
  return Math.round(physical(id, metric, second) * 100) / 100
}

/** The second at which this metric last reported, or `second` itself when it is reporting now. */
export function reportedAt(id: number, metric: Metric, second: number) {
  const frozen = metric === 'temperature' && activeFault(id, 'frozen', second)
  return frozen ? frozen.from - 1 : Math.min(second, lastContact(id))
}

export function readingAt(id: number, metric: Metric, second: number): Reading {
  const at = reportedAt(id, metric, second)
  return { value: valueAt(id, metric, at), timestamp: at * 1000, sequence: at }
}

export function latestAt(id: number, second: number): Latest {
  const readings = Object.fromEntries(METRIC_KEYS.map((m) => [m, readingAt(id, m, second)])) as Latest['readings']
  const breaches = METRIC_KEYS.map((m) => breach(m, readings[m].value))
  let status: Status = readings.speed.value === 0 ? 'stopped' : 'running'
  if (second > lastContact(id)) status = 'offline'
  else if (breaches.includes('critical')) status = 'critical'
  else if (breaches.includes('warning')) status = 'warning'
  return { status, statusSequence: second, readings }
}

/** Stands in for a backend model. Motors without an estimate return null. */
export function predictionFor(id: number, second: number): Prediction | null {
  const motor = findEquipment(id)
  const profile = profileOf(id)
  const amount = development(id, second)
  if (!motor || !profile || amount < 0.35 || second > lastContact(id)) return null
  // The second sign appears later than the first.
  const signs = profile.signs.map(([metric, description], i) => ({ metric, description, from: 0.3 + i * 0.25 }))
  return {
    equipmentId: id, equipmentName: motor.name, site: motor.site,
    fault: profile.fault, component: profile.component,
    risk: Math.round(Math.min(0.97, amount) * 100) / 100,
    horizonHours: Math.max(1, Math.round(((1 - amount) * FAULT_CYCLE) / 3600)),
    generatedAt: Math.floor(second / 60) * 60_000,
    anomalies: signs.filter((s) => amount > s.from).reverse()
      .map(({ metric, description, from }) => ({ metric, description, detectedAt: (second - Math.round((amount - from) * FAULT_CYCLE)) * 1000 })),
    recommendations: profile.actions,
  }
}
