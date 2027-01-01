import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { backoffDelay, LiveSocket } from '../realtime/liveSocket.ts'

class FakeSocket {
  static all: FakeSocket[] = []
  sent: unknown[] = []
  onopen?: () => void
  onmessage?: (e: { data: string }) => void
  onclose?: (e: { code: number }) => void
  constructor() { FakeSocket.all.push(this) }
  send(data: string) { this.sent.push(JSON.parse(data)) }
  close() {}
  ready() { this.onopen?.(); this.onmessage?.({ data: JSON.stringify({ type: 'ready', serverTime: 1 }) }) }
}
const latest = () => FakeSocket.all.at(-1)!

function setup() {
  let finishResync = () => {}
  const handlers = {
    onMessage: vi.fn(), onUnauthorized: vi.fn(),
    onResync: vi.fn(() => new Promise<void>((resolve) => { finishResync = resolve })),
  }
  const socket = new LiveSocket({ url: 'ws://test', token: 'secret', ...handlers })
  socket.setEquipment([7])
  socket.connect()
  latest().ready()
  return { socket, ...handlers, finishResync: () => finishResync() }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  FakeSocket.all = []
  vi.stubGlobal('WebSocket', FakeSocket)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

test('backoff grows, is jittered and is capped', () => {
  expect(backoffDelay(1, () => 1)).toBe(500)
  expect(backoffDelay(3, () => 0)).toBe(1000)
  expect(backoffDelay(50, () => 1)).toBe(15_000)
})
test('authenticates first, then subscribes', () => {
  const { socket, onResync } = setup()
  expect(latest().sent).toEqual([{ type: 'auth', token: 'secret' }, { type: 'subscribe', equipmentIds: [7] }])
  expect(socket.getState()).toEqual({ kind: 'live' })
  expect(onResync).not.toHaveBeenCalled()
})
test('AT-04 after a drop it resubscribes and is live only once data is restored', async () => {
  const { socket, finishResync } = setup()
  latest().onclose?.({ code: 1006 })
  const retry = socket.getState()
  if (retry.kind !== 'reconnecting') throw new Error('Expected reconnect after close')
  expect(retry.attempt).toBe(1)
  expect(retry.delayMs).toBeGreaterThanOrEqual(250)
  vi.advanceTimersByTime(Math.floor(retry.delayMs) - 1)
  expect(FakeSocket.all).toHaveLength(1)
  vi.advanceTimersByTime(2)
  expect(FakeSocket.all).toHaveLength(2)
  latest().ready()
  expect(latest().sent).toContainEqual({ type: 'subscribe', equipmentIds: [7] })
  expect(socket.getState()).toEqual({ kind: 'syncing' })
  finishResync()
  await vi.advanceTimersByTimeAsync(0)
  expect(socket.getState()).toEqual({ kind: 'live' })
})
test('silence is treated as a dead connection', () => {
  const { socket } = setup()
  vi.advanceTimersByTime(5_000)
  expect(socket.getState().kind).toBe('reconnecting')
})
test('AT-01 malformed messages are dropped', () => {
  const { onMessage } = setup()
  onMessage.mockClear()
  latest().onmessage?.({ data: 'not json' })
  latest().onmessage?.({ data: '{"type":"telemetry","events":[{"equipmentId":"x"}],"statuses":[]}' })
  expect(onMessage).not.toHaveBeenCalled()
})
test('a rejected token is not retried', () => {
  const { onUnauthorized } = setup()
  latest().onclose?.({ code: 4401 })
  vi.advanceTimersByTime(60_000)
  expect(onUnauthorized).toHaveBeenCalledTimes(1)
  expect(FakeSocket.all).toHaveLength(1)
})

test('failed recovery stays degraded until REST succeeds without reopening the socket', async () => {
  const { socket, onResync } = setup()
  onResync.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(undefined)
  latest().onclose?.({ code: 1006 })
  vi.advanceTimersByTime(500)
  latest().ready()
  await vi.advanceTimersByTimeAsync(0)
  expect(socket.getState().kind).toBe('degraded')
  vi.advanceTimersByTime(3500)
  latest().onmessage?.({ data: JSON.stringify({ type: 'alerts-changed' }) })
  await vi.advanceTimersByTimeAsync(1500)
  expect(socket.getState().kind).toBe('live')
  expect(FakeSocket.all).toHaveLength(2)
  expect(onResync).toHaveBeenCalledTimes(2)
})

test('a stalled snapshot degrades despite heartbeats and its late response cannot restore Live', async () => {
  const { socket, finishResync, onResync } = setup()
  latest().onclose?.({ code: 1006 })
  vi.advanceTimersByTime(500)
  latest().ready()
  const heartbeat = () => latest().onmessage?.({ data: JSON.stringify({ type: 'alerts-changed' }) })
  for (let i = 0; i < 4; i++) {
    await vi.advanceTimersByTimeAsync(2000)
    heartbeat()
  }
  expect(socket.getState().kind).toBe('degraded')
  finishResync()
  await vi.advanceTimersByTimeAsync(3000)
  expect(socket.getState().kind).toBe('degraded')
  heartbeat()
  await vi.advanceTimersByTimeAsync(2000)
  expect(onResync).toHaveBeenCalledTimes(2)
  expect(socket.getState().kind).toBe('degraded')
  finishResync()
  await vi.advanceTimersByTimeAsync(0)
  expect(socket.getState().kind).toBe('live')
})
