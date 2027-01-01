import { onlineManager, QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Latest, TelemetryEvent } from '../../shared/contracts.ts'
import { METRIC_KEYS } from '../../shared/metrics.ts'
import { appendEvents, createQueryClient, keys, resync, TelemetryBuffer } from '../realtime/telemetryCache.ts'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const snapshot = (sequence: number, value: number | null): Latest => ({
  status: 'running', statusSequence: sequence,
  readings: Object.fromEntries(METRIC_KEYS.map((m) => [m, { value, sequence, timestamp: sequence * 1000 }])) as Latest['readings'],
})
const event = (sequence: number, value: number | null): TelemetryEvent =>
  ({ equipmentId: 1, metric: 'temperature', value, unit: '°C', timestamp: sequence * 1000, sequence })

function setup() {
  const client = createQueryClient()
  client.setQueryData(keys.latest(1), snapshot(10, 50))
  const buffer = new TelemetryBuffer(client)
  const push = (...events: TelemetryEvent[]) => { buffer.push(events, []); vi.advanceTimersByTime(250) }
  return { client, buffer, push, temperature: () => client.getQueryData<Latest>(keys.latest(1))!.readings.temperature }
}

test('AT-02 a newer live event updates the reading', () => {
  const { push, temperature } = setup()
  push(event(11, 61))
  expect(temperature()).toEqual({ value: 61, sequence: 11, timestamp: 11_000 })
})
test('AT-03 duplicate and older events are ignored', () => {
  const { push, temperature } = setup()
  push(event(12, 62), event(12, 99), event(11, 99))
  push(event(9, 99))
  expect(temperature().value).toBe(62)
})
test('AT-04 a slow REST snapshot cannot replace a newer live value', () => {
  const { client, push, temperature } = setup()
  push(event(20, 70))
  client.setQueryData(keys.latest(1), snapshot(15, 55))
  expect(temperature().value).toBe(70)
  expect(client.getQueryData<Latest>(keys.latest(1))!.readings.voltage.value).toBe(55)
})
test('a burst is written to the cache once', () => {
  const { client, buffer } = setup()
  const write = vi.spyOn(client, 'setQueryData')
  for (let i = 11; i < 31; i++) buffer.push([event(i, i)], [])
  expect(write).not.toHaveBeenCalled()
  vi.advanceTimersByTime(250)
  expect(write).toHaveBeenCalledTimes(1)
})
test('the live tail groups metrics by time and keeps nulls as gaps', () => {
  const rows = appendEvents([{ ts: 1000, temperature: 1 }], [event(1, 9), event(2, null), { ...event(2, 400), metric: 'voltage' }])
  expect(rows).toEqual([{ ts: 1000, temperature: 1 }, { ts: 2000, temperature: null, voltage: 400 }])
})

test('the chart keeps its live points after the sensor cards unsubscribe', () => {
  const { client, buffer, push } = setup()
  const releaseCards = buffer.watchTail(1)
  const releaseChart = buffer.watchTail(1)
  releaseCards()
  push(event(11, 61))
  expect(client.getQueryData(keys.tail(1))).toEqual([{ ts: 11_000, temperature: 61 }])
  releaseChart()
  push(event(12, 62))
  expect(client.getQueryData(keys.tail(1))).toHaveLength(1)
})

test('a paused snapshot cannot count as successful recovery', async () => {
  const client = createQueryClient()
  const observer = new QueryObserver(client, { queryKey: keys.detail(1), queryFn: async () => 'new' })
  client.setQueryData(keys.detail(1), 'old')
  const unsubscribe = observer.subscribe(() => {})
  try {
    onlineManager.setOnline(false)
    await expect(resync(client)).rejects.toThrow('paused')
    expect(client.getQueryData(keys.detail(1))).toBe('old')
    onlineManager.setOnline(true)
    await resync(client)
    expect(client.getQueryData(keys.detail(1))).toBe('new')
  } finally {
    onlineManager.setOnline(true)
    unsubscribe()
    client.clear()
  }
})
