import { expect, test } from 'vitest'
import { latestAt } from '../../server/simulator.ts'
import { partCondition } from '../features/equipment/condition.ts'

test('old temperature cannot indicate a healthy stator or a current breach', () => {
  const { readings } = latestAt(1, 100)
  readings.temperature.timestamp = 89_000
  expect(partCondition(['temperature', 'unbalance'], readings, 100_000)).toBe('stale')
  readings.temperature.value = 145
  expect(partCondition(['temperature', 'unbalance'], readings, 100_000)).toBe('stale')
  readings.unbalance.value = 12
  expect(partCondition(['temperature', 'unbalance'], readings, 100_000)).toBe('critical')
})

test('missing vibration differs from zero vibration', () => {
  const { readings } = latestAt(1, 100)
  readings.vibration.value = null
  expect(partCondition(['speed', 'vibration'], readings, 100_000)).toBe('missing')
  readings.vibration.value = 0
  expect(partCondition(['speed', 'vibration'], readings, 100_000)).toBe('normal')
})
