import { serverMessageSchema, type ClientMessage, type ServerMessage } from '../../shared/contracts.ts'
import { report } from '../lib/diagnostics.ts'

/** `syncing`: connected again, but the snapshot from before the gap is still being replaced. */
export type ConnectionState =
  | { kind: 'connecting' }
  | { kind: 'live' }
  | { kind: 'syncing' }
  | { kind: 'degraded' }
  | { kind: 'reconnecting'; attempt: number; delayMs: number }
  | { kind: 'closed' }

const BASE_DELAY = 500
const MAX_DELAY = 15_000
const SILENCE_LIMIT = 5_000
const RESTORE_LIMIT = 8_000

/** Capped exponential backoff with jitter, so clients do not all return at once. */
export function backoffDelay(attempt: number, random = Math.random) {
  const ceiling = Math.min(MAX_DELAY, BASE_DELAY * 2 ** (attempt - 1))
  return ceiling / 2 + random() * (ceiling / 2)
}

interface Options {
  url: string
  token: string
  onMessage: (message: ServerMessage) => void
  /** Refetch over REST what was missed. The state becomes `live` when this settles. */
  onResync: () => Promise<unknown>
  onUnauthorized: () => void
}

export class LiveSocket {
  private options: Options
  private ws?: WebSocket
  private ready = false
  private hasBeenLive = false
  private attempt = 0
  private equipmentIds: number[] = []
  private state: ConnectionState = { kind: 'connecting' }
  private listeners = new Set<() => void>()
  private retryTimer?: ReturnType<typeof setTimeout>
  private resyncTimer?: ReturnType<typeof setTimeout>
  private silenceTimer?: ReturnType<typeof setTimeout>

  constructor(options: Options) { this.options = options }

  getState = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  connect() {
    const ws = new WebSocket(this.options.url)
    this.ws = ws
    this.ready = false
    this.watchSilence()
    // The token goes in the first message: browsers cannot set WebSocket headers,
    // and a token in the URL would end up in access logs.
    ws.onopen = () => this.send({ type: 'auth', token: this.options.token })
    ws.onmessage = (event) => { if (ws === this.ws) this.receive(event.data) }
    ws.onclose = (event) => {
      if (ws !== this.ws) return // an old socket that was already replaced
      if (event.code === 4401) {
        this.close()
        this.options.onUnauthorized()
      } else this.scheduleRetry()
    }
  }

  close() {
    clearTimeout(this.resyncTimer)
    clearTimeout(this.retryTimer)
    clearTimeout(this.silenceTimer)
    const ws = this.ws
    this.ws = undefined
    ws?.close()
    this.setState({ kind: 'closed' })
  }

  /** The machines on screen. Sent again after every reconnect. */
  setEquipment(ids: number[]) {
    this.equipmentIds = ids
    if (this.ready) this.send({ type: 'subscribe', equipmentIds: ids })
  }

  private send(message: ClientMessage) { this.ws?.send(JSON.stringify(message)) }

  private receive(data: unknown) {
    this.watchSilence()
    let json: unknown
    try { json = JSON.parse(String(data)) } catch { return report('validation', 'live message is not JSON') }
    const message = serverMessageSchema.safeParse(json)
    if (!message.success) return report('validation', `live message: ${message.error.issues[0]?.path.join('.')}`)
    if (message.data.type === 'ready') this.handleReady()
    this.options.onMessage(message.data)
  }

  private handleReady() {
    const ws = this.ws
    this.ready = true
    this.attempt = 0
    this.setEquipment(this.equipmentIds)
    if (!this.hasBeenLive) {
      this.hasBeenLive = true
      return this.setState({ kind: 'live' })
    }
    this.setState({ kind: 'syncing' })
    if (ws) void this.restore(ws)
  }

  // Keep streaming while REST recovers. An earlier socket cannot promote its replacement.
  private async restore(ws: WebSocket) {
    // WebSocket heartbeats say nothing about a stalled or paused REST snapshot.
    // Ignore a late completion after the deadline. The next attempt starts a new refetch.
    let deadline: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        this.options.onResync(),
        new Promise<never>((_, reject) => {
          deadline = setTimeout(() => reject(new Error('Snapshot recovery timed out')), RESTORE_LIMIT)
        }),
      ])
      if (this.ws === ws) this.setState({ kind: 'live' })
    } catch {
      if (this.ws !== ws) return
      this.setState({ kind: 'degraded' })
      this.resyncTimer = setTimeout(() => {
        if (this.ws === ws) void this.restore(ws)
      }, 5000)
    } finally {
      clearTimeout(deadline)
    }
  }

  /** A dead network often never fires `close`. The server sends every second, so silence is the signal. */
  private watchSilence() {
    clearTimeout(this.silenceTimer)
    this.silenceTimer = setTimeout(() => this.scheduleRetry(), SILENCE_LIMIT)
  }

  private scheduleRetry() {
    clearTimeout(this.silenceTimer)
    clearTimeout(this.resyncTimer)
    clearTimeout(this.retryTimer)
    const old = this.ws
    this.ws = undefined
    this.ready = false
    old?.close()
    if (this.attempt === 0) report('connection', 'live connection lost')
    this.attempt += 1
    const delayMs = backoffDelay(this.attempt)
    this.setState({ kind: 'reconnecting', attempt: this.attempt, delayMs })
    this.retryTimer = setTimeout(() => this.connect(), delayMs)
  }

  private setState(state: ConnectionState) {
    this.state = state
    this.listeners.forEach((l) => l())
  }
}
