import { z } from 'zod'
import { alertSchema, equipmentItemSchema, equipmentPageSchema, energySchema, predictionSchema, telemetrySchema } from '../../shared/contracts.ts'
import type { Metric } from '../../shared/metrics.ts'
import { report } from '../lib/diagnostics.ts'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const okSchema = z.object({ ok: z.literal(true) })

export function createApi(token: string, onUnauthorized: () => void) {
  /** Every response is validated here, so components can trust their types. */
  async function request<T>(path: string, schema: z.ZodType<T>, options: { method?: 'POST'; signal?: AbortSignal } = {}): Promise<T> {
    const response = await fetch(`/api${path}`, { ...options, headers: { authorization: `Bearer ${token}` } })
    const body: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      if (response.status === 401) onUnauthorized()
      report('api', `${response.status} from ${path.split('?')[0]}`)
      const error = z.object({ error: z.string() }).safeParse(body)
      throw new ApiError(response.status, error.success ? error.data.error : 'The service is unavailable')
    }
    const result = schema.safeParse(body)
    if (!result.success) {
      report('validation', `${path.split('?')[0]}: ${result.error.issues[0]?.path.join('.')}`)
      throw new Error('The server sent data in an unexpected format')
    }
    return result.data
  }

  return {
    exportEquipment: (filters: Record<string, string>) =>
      request(`/equipment/export?${new URLSearchParams(filters)}`, z.array(equipmentItemSchema)),
    listEquipment: (filters: Record<string, string>, signal?: AbortSignal) =>
      request(`/equipment?${new URLSearchParams(filters)}`, equipmentPageSchema, { signal }),
    getEquipment: (id: number, signal?: AbortSignal) => request(`/equipment/${id}`, equipmentItemSchema, { signal }),
    getTelemetry: (id: number, query: { metrics: Metric[]; from: number; to: number }, signal?: AbortSignal) =>
      request(`/equipment/${id}/telemetry?${new URLSearchParams({ metrics: query.metrics.join(','), from: String(query.from), to: String(query.to) })}`, telemetrySchema, { signal }),
    listAlerts: (signal?: AbortSignal) => request('/alerts', z.array(alertSchema), { signal }),
    acknowledgeAlert: (id: number) => request(`/alerts/${id}/acknowledge`, alertSchema, { method: 'POST' }),
    listPredictions: (signal?: AbortSignal) => request('/predictions', z.array(predictionSchema), { signal }),
    getPrediction: (id: number, signal?: AbortSignal) =>
      request(`/equipment/${id}/predictions`, z.object({ prediction: predictionSchema.nullable() }), { signal }),
    getEnergy: (query: Record<string, string>, signal?: AbortSignal) => request(`/energy?${new URLSearchParams(query)}`, energySchema, { signal }),
    demo: (path: string) => request(path, okSchema, { method: 'POST' }),
  }
}
export type Api = ReturnType<typeof createApi>
