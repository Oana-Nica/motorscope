import { expect, test } from 'vitest'
import { fleetOrder } from '../../server/fleetSort.ts'
import { fleet, latestAt } from '../../server/simulator.ts'

function motor(id: number, value: number | null, timestamp = 100_000) {
  const latest = latestAt(id, 100)
  latest.readings.temperature = { value, timestamp, sequence: 100 }
  return { ...fleet[id - 1]!, latest }
}

test('fleet sorting ranks fresh temperatures first and breaks ties by stable motor id', () => {
  const rows = [motor(2, 80), motor(3, null), motor(4, 140, 80_000), motor(5, 0), motor(1, 80)]
  expect(rows.sort(fleetOrder('temperature', 'desc', 100_000)).map(m => m.id)).toEqual([1, 2, 5, 3, 4])
  expect(rows.sort(fleetOrder('temperature', 'asc', 100_000)).map(m => m.id)).toEqual([5, 1, 2, 3, 4])
})
