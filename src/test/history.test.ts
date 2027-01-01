import { expect, test } from 'vitest'
import { bucketOffsets, bucketSize, minMax } from '../../server/downsample.ts'
import { breach } from '../../shared/metrics.ts'
import { energyFor } from '../../server/energy.ts'
import { SITES } from '../../server/simulator.ts'
import { axisTicks, parseRange, toRows, validateWindow } from '../features/equipment/timeRange.ts'

test('AT-06 100,000 samples become at most 800 points and keep a one-sample spike', () => {
  const values = Array.from({ length: 100_000 }, (_, i) => (i === 54_321 ? 999 : Math.sin(i / 900)))
  const size = bucketSize(values.length, 800)
  const out = minMax(values, size)
  expect(out.length).toBeLessThanOrEqual(800)
  expect(out).toContain(999)
  expect(bucketOffsets(values.length, size)).toHaveLength(out.length)
})
test('a bucket without values stays a gap, and zero is not a gap', () => {
  expect(minMax([null, null, 0, 0, 5, null], 2)).toEqual([null, null, 0, 0, 5, 5])
})
test('live points continue after history without repeating it', () => {
  const history = { from: 0, to: 2000, samplesPerBucket: 1, sourceSamples: 2, timestamps: [1000, 2000], series: { speed: [0, null] } }
  expect(toRows(history, [{ ts: 2000, speed: 5 }, { ts: 3000, speed: 6 }])).toEqual([{ ts: 1000, speed: 0 }, { ts: 2000, speed: null }, { ts: 3000, speed: 6 }])
})
test('time range comes from the URL and falls back safely', () => {
  expect(parseRange({ from: '10', to: '20' })).toEqual({ kind: 'fixed', from: 10, to: 20 })
  expect(parseRange({ from: '20', to: '10' })).toEqual({ kind: 'preset', preset: '1h' })
  expect(parseRange({ range: 'nonsense' })).toEqual({ kind: 'preset', preset: '1h' })
})
test('custom windows are checked before asking the server', () => {
  expect(validateWindow(10, 20, 100)).toBeUndefined()
  expect(validateWindow(20, 10, 100)).toMatch(/before/)
  expect(validateWindow(NaN, 10, 100)).toMatch(/Enter/)
  expect(validateWindow(1, 200_000_000, 300_000_000)).toMatch(/27 hours/)
})
test('axis ticks are even, round and cover the data', () => {
  expect(axisTicks(56, 97)).toEqual([40, 60, 80, 100])
  expect(axisTicks(30_100, 38_400)).toEqual([30_000, 35_000, 40_000])
  expect(axisTicks(0.82, 0.86)).toEqual([0.8, 0.85, 0.9])
  expect(axisTicks(0, 0)).toHaveLength(2)
})
test('limits work in both directions: heat is dangerous high, voltage is dangerous low', () => {
  expect([100, 115, 131].map((v) => breach('temperature', v))).toEqual([undefined, 'warning', 'critical'])
  expect([400, 375, 350].map((v) => breach('voltage', v))).toEqual([undefined, 'warning', 'critical'])
  expect(breach('vibration', null)).toBeUndefined()
})
test('energy totals agree with the demand curve and respect the site scope', () => {
  const energy = energyFor([SITES[1]!.name], 24, 1_800_000_000)
  expect(energy.sites).toHaveLength(1)
  const meanKw = energy.demand.reduce((sum, d) => sum + d.kw, 0) / energy.demand.length
  expect(energy.sites[0]!.kwh / (meanKw * 24)).toBeCloseTo(1, 2)
  expect(energy.sites[0]!.avoidableKwh).toBeLessThan(energy.sites[0]!.kwh * 0.06)
})
