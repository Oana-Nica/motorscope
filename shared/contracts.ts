import { z } from 'zod'
import { METRIC_KEYS } from './metrics.ts'

export const MAX_SAMPLES = 100_000

export const metricSchema = z.enum(METRIC_KEYS)
export const statusSchema = z.enum(['critical', 'warning', 'running', 'stopped', 'offline'])
export type Status = z.infer<typeof statusSchema>

export const equipmentSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  /** What the motor drives, such as a pump or an aerator. */
  drives: z.string(),
  site: z.string(),
  industry: z.string(),
  ratedKw: z.number(),
  efficiencyClass: z.enum(['IE1', 'IE2', 'IE3']),
})
export type Equipment = z.infer<typeof equipmentSchema>

/** `value: null` means the sensor reported nothing. Zero is a real measurement. */
export const readingSchema = z.object({
  value: z.number().nullable(),
  timestamp: z.number(),
  sequence: z.number().int(),
})
export type Reading = z.infer<typeof readingSchema>

/** The current state of one machine. REST snapshots and live events share the same sequences. */
export const latestSchema = z.object({
  status: statusSchema,
  statusSequence: z.number().int(),
  readings: z.record(metricSchema, readingSchema),
})
export type Latest = z.infer<typeof latestSchema>

export const equipmentItemSchema = equipmentSchema.extend({ latest: latestSchema })
export type EquipmentItem = z.infer<typeof equipmentItemSchema>

export const equipmentPageSchema = z.object({
  items: z.array(equipmentItemSchema),
  total: z.number().int(),
  pageSize: z.number().int(),
  counts: z.record(statusSchema, z.number().int()),
  sites: z.array(z.object({ name: z.string(), industry: z.string() })),
})

/** Columnar: every series shares `timestamps`, so tooltips line up across metrics. */
export const telemetrySchema = z.object({
  from: z.number(),
  to: z.number(),
  samplesPerBucket: z.number().int(),
  sourceSamples: z.number().int(),
  timestamps: z.array(z.number()),
  series: z.partialRecord(metricSchema, z.array(z.number().nullable())),
})
export type Telemetry = z.infer<typeof telemetrySchema>

export const alertSchema = z.object({
  id: z.number().int(),
  equipmentId: z.number().int(),
  equipmentName: z.string(),
  site: z.string(),
  metric: metricSchema,
  severity: z.enum(['critical', 'warning']),
  value: z.number(),
  occurredAt: z.number(),
  status: z.enum(['active', 'acknowledged', 'resolved']),
})
export type Alert = z.infer<typeof alertSchema>

export const predictionSchema = z.object({
  equipmentId: z.number().int(),
  equipmentName: z.string(),
  site: z.string(),
  fault: z.string(),
  component: z.enum(['Power', 'Stator', 'Rotor', 'Motor', 'Load']),
  risk: z.number().min(0).max(1),
  horizonHours: z.number(),
  generatedAt: z.number(),
  anomalies: z.array(z.object({ metric: metricSchema, detectedAt: z.number(), description: z.string() })),
  recommendations: z.array(z.string()),
})
export type Prediction = z.infer<typeof predictionSchema>

export const energySchema = z.object({
  hours: z.number(),
  /** Shown next to the results, because every saving depends on them. */
  assumptions: z.object({ co2KgPerKwh: z.number(), pricePerKwh: z.number() }),
  demand: z.array(z.object({ ts: z.number(), kw: z.number() })),
  sites: z.array(z.object({ name: z.string(), industry: z.string(), motors: z.number().int(), kwh: z.number(), avoidableKwh: z.number() })),
  opportunities: z.array(z.object({
    equipmentId: z.number().int(), equipmentName: z.string(), site: z.string(), ratedKw: z.number(),
    efficiencyClass: z.string(), avoidableKwhPerYear: z.number(),
  })),
})
export type Energy = z.infer<typeof energySchema>

export const telemetryEventSchema = z.object({
  equipmentId: z.number().int(),
  metric: metricSchema,
  value: z.number().nullable(),
  unit: z.string(),
  timestamp: z.number(),
  sequence: z.number().int(),
})
export type TelemetryEvent = z.infer<typeof telemetryEventSchema>

export const statusEventSchema = z.object({
  equipmentId: z.number().int(),
  status: statusSchema,
  sequence: z.number().int(),
})
export type StatusEvent = z.infer<typeof statusEventSchema>

export const serverMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), serverTime: z.number() }),
  z.object({ type: z.literal('telemetry'), events: z.array(telemetryEventSchema), statuses: z.array(statusEventSchema) }),
  z.object({ type: z.literal('alerts-changed') }),
])
export type ServerMessage = z.infer<typeof serverMessageSchema>

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('auth'), token: z.string() }),
  /** Replaces the whole subscription, so a repeated message is harmless. */
  z.object({ type: z.literal('subscribe'), equipmentIds: z.array(z.number().int()).max(200) }),
])
export type ClientMessage = z.infer<typeof clientMessageSchema>

export const roleSchema = z.enum(['operator', 'engineer', 'administrator'])
export type Role = z.infer<typeof roleSchema>
