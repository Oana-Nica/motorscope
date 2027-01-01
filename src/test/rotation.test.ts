import { expect, test } from 'vitest'
import { latestAt } from '../../server/simulator.ts'
import { isRotating } from '../features/equipment/rotation.ts'

test('motion represents fresh positive RPM even when an unrelated metric is critical', () => {
  const motor = latestAt(1, 100)
  motor.status = 'critical'
  expect(isRotating(motor, 100_000, true)).toBe(true)
  expect(isRotating(motor, 100_000, false)).toBe(false)
  expect(isRotating(motor, 111_000, true)).toBe(false)
  for (const value of [0, null]) {
    motor.readings.speed.value = value
    expect(isRotating(motor, 100_000, true)).toBe(false)
  }
})
