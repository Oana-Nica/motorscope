import { expect, test } from 'vitest'
import { fleet, latestAt } from '../../server/simulator.ts'
import { fleetCsv } from '../features/equipment/ExportButton.tsx'

test('CSV preserves zero and missing status, quotes text, and escapes formula prefixes', () => {
  const latest = latestAt(17, 100)
  latest.readings.vibration.value = null
  const csv = fleetCsv([{ ...fleet[16]!, latest, site: 'A, "B"', drives: '=1+2' }], 100_000)
  expect(csv).toContain('"A, ""B"""')
  expect(csv).toContain('"\'=1+2"')
  expect(csv).toContain(',0,"fresh"')
  expect(csv).toContain(',,"missing"')
})
