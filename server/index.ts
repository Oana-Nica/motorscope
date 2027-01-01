import { createServer, type IncomingMessage } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { z } from 'zod'
import { clientMessageSchema, MAX_SAMPLES, metricSchema, statusSchema, type ServerMessage, type Status, type Telemetry } from '../shared/contracts.ts'
import { METRIC_KEYS, METRICS } from '../shared/metrics.ts'
import { can } from '../shared/permissions.ts'
import { findOpenAlert, listAlerts, scan } from './alerts.ts'
import { fleetOrder, orderColumn } from './fleetSort.ts'
import { bucketOffsets, bucketSize, minMax } from './downsample.ts'
import { authenticate, handleOidc, revoke, type Principal } from './oidc.ts'
import { energyFor } from './energy.ts'
import { FAULTS, fleet, findEquipment, injectFault, latestAt, predictionFor, reportedAt, SITES, valueAt } from './simulator.ts'

import { loadWeb } from './web.ts'

const web = process.argv.includes('--web') ? loadWeb() : null
const PORT = Number((web ? process.env.PORT : process.env.API_PORT) ?? 4000)
const host = web && process.env.RENDER_EXTERNAL_URL ? '0.0.0.0' : '127.0.0.1'
const PAGE_SIZE = 25
const nowSecond = () => Math.floor(Date.now() / 1000)


class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

async function readBody(req: IncomingMessage) {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 10_000) throw new HttpError(413, 'Request too large')
  }
  return raw
}

const listQuery = z.object({
  sort: orderColumn.default('status'), dir: z.enum(['asc', 'desc']).default('asc'),
  q: z.string().default(''), site: z.string().default(''),
  status: statusSchema.optional(), page: z.coerce.number().int().min(1).default(1),
})
const telemetryQuery = z.object({
  metrics: z.string().transform((s) => s.split(',')).pipe(z.array(metricSchema).min(1)),
  from: z.coerce.number(), to: z.coerce.number(),
  maxPoints: z.coerce.number().int().min(100).max(4000).default(800),
})
const parse = <T>(schema: z.ZodType<T>, params: URLSearchParams): T => {
  const result = schema.safeParse(Object.fromEntries(params))
  if (!result.success) throw new HttpError(400, `Invalid ${result.error.issues[0]?.path.join('.')}`)
  return result.data
}

function listEquipment(user: Principal, params: URLSearchParams, all = false) {
  const { q, site, status, page, sort, dir } = parse(listQuery, params)
  const second = nowSecond()
  const counts = Object.fromEntries(statusSchema.options.map((s) => [s, 0])) as Record<Status, number>
  const matching = fleet
    .filter((e) => user.sites.includes(e.site) && (!site || e.site === site) && `${e.name} ${e.drives} ${e.id}`.toLowerCase().includes(q.trim().toLowerCase()))
    .map((e) => ({ ...e, latest: latestAt(e.id, second) }))
  for (const e of matching) counts[e.latest.status]++
  const items = matching
    .filter((e) => !status || e.latest.status === status)
    .sort(fleetOrder(sort, dir, second * 1000))
  return { items: all ? items : items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: items.length, pageSize: PAGE_SIZE, counts, sites: SITES.filter((s) => user.sites.includes(s.name)).map(({ name, industry }) => ({ name, industry })) }
}

function telemetry(id: number, params: URLSearchParams): Telemetry {
  const { metrics, from, to, maxPoints } = parse(telemetryQuery, params)
  const first = Math.ceil(from / 1000)
  const samples = Math.min(Math.floor(to / 1000), nowSecond()) - first + 1
  if (samples < 1) throw new HttpError(400, 'The time range is empty or in the future')
  if (samples > MAX_SAMPLES) throw new HttpError(400, `The time range holds more than ${MAX_SAMPLES.toLocaleString('en-US')} samples`)
  const size = bucketSize(samples, maxPoints)
  return {
    from: first * 1000, to: (first + samples - 1) * 1000, samplesPerBucket: size, sourceSamples: samples,
    timestamps: bucketOffsets(samples, size).map((o) => (first + o) * 1000),
    series: Object.fromEntries(metrics.map((m) => [m, minMax(Array.from({ length: samples }, (_, i) => valueAt(id, m, first + i)), size)])),
  }
}

function handleApi(method: string, url: URL, user: Principal, token: string): unknown {
  const path = url.pathname.replace('/api', '')
  const route = `${method} ${path}`
  /** Every equipment route goes through here, so site scope cannot be forgotten. */
  const scoped = (id: number) => {
    const machine = findEquipment(id)
    if (!machine) throw new HttpError(404, 'This machine does not exist')
    if (!user.sites.includes(machine.site)) throw new HttpError(403, 'Your account does not cover this site')
    return machine
  }

  if (route === 'GET /equipment/export') return listEquipment(user, url.searchParams, true).items
  if (route === 'GET /equipment') return listEquipment(user, url.searchParams)
  if (route === 'GET /alerts') return listAlerts().filter((a) => user.sites.includes(a.site))
  if (route === 'GET /predictions') {
    if (!can(user.role, 'predictions:view')) throw new HttpError(403, 'Your role cannot view maintenance insights')
    return fleet.filter((e) => user.sites.includes(e.site)).map((e) => predictionFor(e.id, nowSecond()))
      .filter((p) => p !== null).sort((a, b) => b.risk - a.risk)
  }
  if (route === 'GET /energy') {
    const { hours, site } = parse(z.object({ hours: z.enum(['24', '168']).default('24'), site: z.string().default('') }), url.searchParams)
    if (site && !user.sites.includes(site)) throw new HttpError(403, 'Your account does not cover this site')
    return energyFor(site ? [site] : user.sites, Number(hours), nowSecond())
  }
  if (route === 'POST /demo/outage') {
    user.outageUntil = Date.now() + 8_000
    for (const [ws, client] of clients) {
      if (client.token === token) ws.terminate()
    }
    return { ok: true }
  }
  if (route === 'POST /demo/expire-session') {
    revoke(token)
    return { ok: true }
  }

  const acknowledge = path.match(/^\/alerts\/(\d+)\/acknowledge$/)
  if (method === 'POST' && acknowledge) {
    if (!can(user.role, 'alerts:acknowledge')) throw new HttpError(403, 'Your role cannot acknowledge alerts')
    const alert = findOpenAlert(Number(acknowledge[1]))
    if (!alert) throw new HttpError(404, 'This alert is already resolved')
    scoped(alert.equipmentId)
    alert.status = 'acknowledged'
    broadcast({ type: 'alerts-changed' })
    return alert
  }

  const equipment = path.match(/^\/equipment\/(\d+)(?:\/(\w+))?$/)
  if (equipment) {
    const machine = scoped(Number(equipment[1]))
    const action = `${method} ${equipment[2] ?? ''}`
    if (action === 'GET ') return { ...machine, latest: latestAt(machine.id, nowSecond()) }
    if (action === 'GET telemetry') return telemetry(machine.id, url.searchParams)
    if (action === 'GET predictions') {
      if (!can(user.role, 'predictions:view')) throw new HttpError(403, 'Your role cannot view maintenance insights')
      return { prediction: predictionFor(machine.id, nowSecond()) }
    }
    if (action === 'POST fault') {
      injectFault(machine.id, parse(z.object({ type: z.enum(FAULTS) }), url.searchParams).type, nowSecond())
      return { ok: true }
    }
  }
  throw new HttpError(404, 'Not found')
}

const http = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Frame-Options', 'DENY')
  if (web) res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  const send = (status: number, body: unknown) =>
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body))
  try {
    if (!req.url?.startsWith('/')) return send(400, { error: 'Invalid path' })
    const url = new URL('http://localhost' + req.url)
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (url.pathname === '/healthz') return send(200, { ok: true })
      if (web && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/oidc/')) {
        return void web(url.pathname, res)
      }
    }
    const body = await readBody(req)
    if (url.pathname.startsWith('/oidc/')) return void handleOidc(req, res, url, body)
    const token = req.headers.authorization?.replace('Bearer ', '') ?? ''
    const user = authenticate(token)
    if (!user) throw new HttpError(401, 'Sign in required')
    send(200, handleApi(req.method ?? 'GET', url, user, token))
  } catch (error) {
    if (error instanceof HttpError) return send(error.status, { error: error.message })
    console.error('Unexpected error', error)
    send(500, { error: 'Unexpected server error' })
  }
})

interface Client { user: Principal; token: string; equipmentIds: number[] }
const clients = new Map<WebSocket, Client>()
const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 })

http.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws') return socket.destroy()
  if (web && process.env.RENDER_EXTERNAL_URL && req.headers.origin !== process.env.RENDER_EXTERNAL_URL) return socket.destroy()
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.on('error', () => ws.terminate())
    ws.on('close', () => clients.delete(ws))
    ws.on('message', (raw) => {
      let json: unknown
      try { json = JSON.parse(String(raw)) } catch { return ws.close(4400, 'Invalid message') }
      const message = clientMessageSchema.safeParse(json)
      if (!message.success) return ws.close(4400, 'Invalid message')
      if (message.data.type === 'auth') {
        const user = authenticate(message.data.token)
        if (!user) return ws.close(4401, 'Sign in required')
        if (Date.now() < (user.outageUntil ?? 0)) return ws.close(1013, 'Simulated outage')
        clients.set(ws, { user, token: message.data.token, equipmentIds: [] })
        return push(ws, { type: 'ready', serverTime: Date.now() })
      }
      const client = clients.get(ws)
      if (!client) return ws.close(4401, 'Sign in required')
      client.equipmentIds = message.data.equipmentIds.filter((id) => client.user.sites.includes(findEquipment(id)?.site ?? ''))
    })
  })
})

function push(ws: WebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message))
}
function broadcast(message: ServerMessage) {
  for (const ws of clients.keys()) push(ws, message)
}

// Each machine reports once a second. Sent even when empty, as a heartbeat.
setInterval(() => {
  const second = nowSecond()
  for (const [ws, { token, equipmentIds }] of clients) {
    // Checked on every tick: an open socket must not outlive its session.
    if (!authenticate(token)) {
      clients.delete(ws)
      ws.close(4401, 'Session expired')
      continue
    }
    push(ws, {
      type: 'telemetry',
      statuses: equipmentIds.map((equipmentId) => ({ equipmentId, status: latestAt(equipmentId, second).status, sequence: second })),
      events: equipmentIds.flatMap((equipmentId) => METRIC_KEYS
        .filter((metric) => reportedAt(equipmentId, metric, second) === second)
        .map((metric) => ({ equipmentId, metric, value: valueAt(equipmentId, metric, second), unit: METRICS[metric].unit, timestamp: second * 1000, sequence: second }))),
    })
  }
}, 1000)

const SLICES = 4
let slice = 0
setInterval(() => {
  if (scan(nowSecond(), slice, SLICES)) broadcast({ type: 'alerts-changed' })
  slice = (slice + 1) % SLICES
}, 500)

http.listen(PORT, host, () => console.log(`MotorScope on ${host}:${PORT}`))
