import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import type { Prediction } from '../../../shared/contracts.ts'
import { METRICS } from '../../../shared/metrics.ts'
import { Allowed } from '../../auth/auth.tsx'
import { formatDateTime } from '../../lib/clock.ts'
import { useFilters } from '../../lib/useFilters.ts'
import { useApi } from '../../realtime/RealtimeProvider.tsx'
import { keys } from '../../realtime/telemetryCache.ts'
import { MeasureBar, SortHeading, useTableOrder } from '../../ui/TableTools.tsx'
import { Forbidden, QueryState } from '../../ui/QueryState.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { TableViewport } from '../../ui/TableViewport.tsx'
import { PredictionDetails } from './PredictionPanel.tsx'

const trendLink = (p: Prediction) =>
  `/equipment/${p.equipmentId}?range=24h&metrics=${p.anomalies.map(a => a.metric).join(',')}`

/** The route itself is guarded, because hiding the link does not stop a typed URL. */
export const MaintenancePage = () => (
  <Allowed to="predictions:view" fallback={<Forbidden message="Your role cannot view maintenance insights" />}><Insights /></Allowed>
)

function Insights() {
  const api = useApi()
  const panel = useRef<HTMLDialogElement>(null)
  const [reviewId, setReviewId] = useState<number>()
  const [filters, setFilters] = useFilters(['component'])
  const { data, error, refetch } = useQuery({ queryKey: keys.predictions, queryFn: ({ signal }) => api.listPredictions(signal), refetchInterval: 60_000 })

  const components = [...new Set((data ?? []).map((p) => p.component))].sort()
  const filtered = (data ?? []).filter((p) => !filters.component || p.component === filters.component)
  const { sorted: shown, heading } = useTableOrder(filtered, { sort: 'risk', dir: 'desc' }, {
    name: p => p.equipmentName, risk: p => p.risk, horizon: p => p.horizonHours, fault: p => p.fault,
  })
  const review = data?.find(p => p.equipmentId === reviewId)
  if (!data) return <QueryState error={error} onRetry={refetch} loading="Loading maintenance insights…" />
  return (
    <>
      <h1 className="text-2xl font-semibold">Maintenance insights</h1>
      <p className="mt-1 text-sm text-muted">Select a developing fault to review the simulated forecast and recommended actions.</p>
      <dialog ref={panel} className="forecast-drawer" aria-labelledby="forecast-title" onClose={() => setReviewId(undefined)}>
        <header>
          <h2 id="forecast-title">Maintenance forecast</h2>
          <button className="btn" aria-label="Close forecast" onClick={() => panel.current?.close()}><Icon name="close" /></button>
        </header>
        {review ? (
          <>
            <h3 className="mt-6 text-xl font-semibold">{review.equipmentName}</h3>
            <p className="mb-4 text-sm text-muted">{review.site}</p>
            <PredictionDetails prediction={review} />
            <Link className="btn primary mt-6 w-full" to={trendLink(review)}>Inspect motor trends</Link>
          </>
        ) : <p className="mt-5">This motor no longer has a forecast.</p>}
      </dialog>
      <div className="filter-strip mt-4" role="group" aria-label="Filter forecasts by component">
        {['', ...components].map((component) => (
          <button key={component} aria-pressed={(filters.component ?? '') === component} onClick={() => setFilters({ component })}>
            {component || 'All components'} <span>{component ? data.filter((p) => p.component === component).length : data.length}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3">Could not refresh forecasts. <button className="underline" onClick={() => refetch()}>Retry</button></p>}
      {shown.length === 0 ? <p className="panel mt-4 p-6 text-sm text-muted">No estimates are available.</p> : (
        <TableViewport className="panel mt-4 overflow-hidden">
          <table className="table maintenance-list" aria-label="Maintenance forecasts">
            <thead><tr>
              <SortHeading {...heading} field="name">Motor / Site</SortHeading>
              <SortHeading {...heading} field="fault">Developing fault</SortHeading>
              <SortHeading {...heading} field="risk" numeric>Estimated risk</SortHeading>
              <SortHeading {...heading} field="horizon" numeric>Horizon</SortHeading>
              <th>Latest anomaly</th><th>Recommended action</th>
            </tr></thead>
            <tbody>
              {shown.map((p) => {
                const percent = Math.round(p.risk * 100)
                const anomaly = p.anomalies[0]
                return (
                  <tr key={p.equipmentId}>
                    <td className="whitespace-nowrap"><Link className="font-medium hover:underline" to={trendLink(p)}>{p.equipmentName}</Link><small>{p.site}</small></td>
                    <td>
                      <button className="forecast-trigger" aria-haspopup="dialog" aria-label={`${p.fault} forecast for ${p.equipmentName}`}
                        onClick={() => { setReviewId(p.equipmentId); panel.current?.showModal() }}>
                        {p.fault}<Icon name="right" size={15} />
                      </button>
                      <small>{p.component}</small>
                    </td>
                    <td className="num"><MeasureBar value={percent} max={100}>{percent}%</MeasureBar></td>
                    <td className="num">{p.horizonHours} h</td>
                    <td>{anomaly ? <>{METRICS[anomaly.metric].label} <small>{formatDateTime(anomaly.detectedAt)}</small></> : 'None'}</td>
                    <td>{p.recommendations[0]}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TableViewport>
      )}
    </>
  )
}
