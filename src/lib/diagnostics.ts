import { useSyncExternalStore } from 'react'

/**
 * Counts failures and measures live latency. Only the kind and a short reason are
 * recorded, never payloads or tokens. In production this would feed a monitoring
 * service; here it is shown in the Demo menu.
 */
export type DiagnosticKind = 'connection' | 'api' | 'validation'
export interface Diagnostics { connection: number; api: number; validation: number; p95LatencyMs?: number; recentMs: number[]; sampleCount: number }

const LATENCY_SAMPLES = 200
let snapshot: Diagnostics = { connection: 0, api: 0, validation: 0, recentMs: [], sampleCount: 0 }
const latencies: number[] = []
const listeners = new Set<() => void>()
const update = (next: Partial<Diagnostics>) => {
  snapshot = { ...snapshot, ...next }
  listeners.forEach((l) => l())
}

export function report(kind: DiagnosticKind, reason: string) {
  console.warn(`[${kind}] ${reason}`)
  update({ [kind]: snapshot[kind] + 1 })
}
export function recordLatency(ms: number) {
  latencies.push(ms)
  if (latencies.length > LATENCY_SAMPLES) latencies.shift()
  const sorted = latencies.toSorted((a, b) => a - b)
  update({
    p95LatencyMs: Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1]!),
    recentMs: latencies.slice(-24),
    sampleCount: latencies.length,
  })
}
export const useDiagnostics = () => useSyncExternalStore(
  (l) => { listeners.add(l); return () => { listeners.delete(l) } },
  () => snapshot,
)
