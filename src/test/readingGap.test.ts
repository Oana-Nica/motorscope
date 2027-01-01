import { expect, test } from 'vitest'
import { latestAt } from '../../server/simulator.ts'
import { readingGap } from '../features/equipment/readingGap.ts'

test('comparing matched readings treats zero as data and preserves units', () => {
  const a = latestAt(1, 100)
  const b = latestAt(2, 100)
  a.readings.speed.value = 0
  b.readings.speed.value = 1500
  expect(readingGap(a, b, 'speed', 100_000, true)).toEqual({ value: 1500, timestamp: 100_000 })
  expect(readingGap(b, a, 'speed', 100_000, true).value).toBe(1500)
})

test('a gap needs matching, fresh sensor readings and a live connection', () => {
  const a = latestAt(1, 100)
  const b = latestAt(2, 100)
  expect(readingGap(a, b, 'speed', 100_000, false).value).toBeUndefined()
  expect(readingGap(a, b, 'speed', 112_000, true).reason).toBe('Stale reading')
  b.readings.speed.timestamp -= 1000
  expect(readingGap(a, b, 'speed', 100_000, true).reason).toMatch(/matching/)
  b.readings.speed.value = null
  expect(readingGap(a, b, 'speed', 100_000, true).reason).toBe('Missing reading')
  a.status = 'offline'
  expect(readingGap(a, b, 'speed', 100_000, true).reason).toBe('Motor offline')
})

test('the difference agrees with the precision visible on the two cards', () => {
  const a = latestAt(1, 100)
  const b = latestAt(2, 100)
  a.readings.temperature.value = 79.94
  b.readings.temperature.value = 72.46
  expect(readingGap(a, b, 'temperature', 100_000, true).value).toBe(7.4)
})
