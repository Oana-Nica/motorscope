import { useQuery } from '@tanstack/react-query'
import type { Prediction } from '../../../shared/contracts.ts'
import { METRICS } from '../../../shared/metrics.ts'
import { formatDateTime } from '../../lib/clock.ts'
import { useApi } from '../../realtime/RealtimeProvider.tsx'
import { keys } from '../../realtime/telemetryCache.ts'
import { CountUp } from '../../ui/CountUp.tsx'
import { QueryState } from '../../ui/QueryState.tsx'

import './forecast.css'

export function PredictionPanel({ id }: { id: number }) {
  const api = useApi()
  const { data, error, refetch } = useQuery({ queryKey: [...keys.predictions, id], queryFn: ({ signal }) => api.getPrediction(id, signal), refetchInterval: 60_000 })
  return (
    <section className="panel p-4 text-sm" aria-labelledby="prediction">
      <h2 id="prediction" className="text-base font-semibold">Maintenance estimate</h2>
      <p className="mt-1 text-xs text-muted">Simulated forecast. Short demo faults only affect live readings and alerts.</p>
      {data ? <PredictionDetails prediction={data.prediction} /> : <QueryState error={error} onRetry={refetch} loading="Loading estimate…" />}
    </section>
  )
}

export function PredictionDetails({ prediction: p }: { prediction: Prediction | null }) {
  if (!p) return <p className="mt-2 text-muted">Unavailable. The backend has no estimate for this motor, which does not mean the risk is low.</p>
  const percent = Math.round(p.risk * 100)
  return (
    <div className="forecast-details">
      <div className="risk-summary">
        <div className="risk-meter">
          <svg aria-hidden viewBox="0 0 80 80" fill="none" strokeWidth="6">
            <circle cx="40" cy="40" r="34" stroke="var(--line)" />
            <circle className="risk-arc" cx="40" cy="40" r="34" pathLength="100" transform="rotate(-90 40 40)"
              stroke="var(--series-2)" strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100 - percent} />
          </svg>
          <strong><CountUp value={percent} />%</strong>
        </div>
        <div>
          <p className="font-semibold">{p.fault}</p>
          <p>Estimated failure risk within {p.horizonHours} h</p>
        </div>
      </div>
      <p className="text-xs text-muted">Simulated estimate · {formatDateTime(p.generatedAt)}</p>
      <h3>Recommended actions</h3>
      <ol className="grid list-decimal gap-1 pl-5">{p.recommendations.map(r => <li key={r}>{r}</li>)}</ol>
      <h3>Anomalies</h3>
      <ul className="anomaly-list">{p.anomalies.map(a => (
        <li key={a.metric}>
          <strong>{METRICS[a.metric].label}</strong>
          <p>{a.description}</p>
          <time className="text-xs text-muted" dateTime={new Date(a.detectedAt).toISOString()}>{formatDateTime(a.detectedAt)}</time>
        </li>
      ))}</ul>
    </div>
  )
}
