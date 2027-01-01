import { Link } from 'react-router'
import { METRICS } from '../../../shared/metrics.ts'
import { formatDateTime } from '../../lib/clock.ts'
import { QueryState } from '../../ui/QueryState.tsx'
import { StatusLabel } from '../../ui/StatusLabel.tsx'
import { alertLink, useAlerts } from './useAlerts.ts'

export function RecentAlerts({ equipmentId }: { equipmentId: number }) {
  const { data, error, refetch } = useAlerts()
  const alerts = data?.filter((a) => a.equipmentId === equipmentId).slice(0, 5)
  return (
    <section className="panel p-4 text-sm" aria-labelledby="recent-alerts">
      <h2 id="recent-alerts" className="text-base font-semibold">Recent alerts</h2>
      {!alerts && <QueryState error={error} onRetry={refetch} loading="Loading alerts…" />}
      {alerts?.length === 0 && <p className="mt-2 text-muted">No alerts for this motor.</p>}
      <ul className="mt-2 grid gap-3">
        {alerts?.map((a) => (
          <li key={a.id}>
            <StatusLabel status={a.severity} /> <Link className="text-action hover:underline" to={alertLink(a)}>{METRICS[a.metric].label.toLowerCase()} {a.value} {METRICS[a.metric].unit}</Link>
            <p className="text-muted">{formatDateTime(a.occurredAt)}, {a.status}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
