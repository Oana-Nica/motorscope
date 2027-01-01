import { Link } from 'react-router'
import { METRICS } from '../../../shared/metrics.ts'
import { Allowed } from '../../auth/auth.tsx'
import { formatDateTime } from '../../lib/clock.ts'
import { useFilters } from '../../lib/useFilters.ts'
import { Icon } from '../../ui/Icon.tsx'
import { Notice } from '../../ui/Notice.tsx'
import { Pagination } from '../../ui/Pagination.tsx'
import { QueryState } from '../../ui/QueryState.tsx'
import { StatusLabel } from '../../ui/StatusLabel.tsx'
import { SortHeading, useTableOrder } from '../../ui/TableTools.tsx'
import { TableViewport } from '../../ui/TableViewport.tsx'
import { alertKey, alertLink, useAcknowledge, useAlertLog } from './useAlerts.ts'

const PAGE_SIZE = 25

export function AlertsPage() {
  const { data, error, refetch, pending } = useAlertLog()
  const acknowledge = useAcknowledge()
  const [filters, setFilters] = useFilters(['severity', 'status', 'q', 'page'])

  const q = filters.q?.trim().toLowerCase() ?? ''
  const matching = (data ?? []).filter((a) => (!filters.severity || a.severity === filters.severity) && a.equipmentName.toLowerCase().includes(q))
  const filtered = matching.filter((a) => !filters.status || a.status === filters.status)
  const { sorted: alerts, heading } = useTableOrder(filtered, { sort: 'occurred', dir: 'desc' }, {
    occurred: a => a.occurredAt, name: a => a.equipmentName, severity: a => a.severity, status: a => a.status, metric: a => a.metric,
  })
  const requested = Number(filters.page ?? 1)
  const pages = Math.max(1, Math.ceil(alerts.length / PAGE_SIZE))
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1
  const offset = (page - 1) * PAGE_SIZE
  if (!data) return <QueryState error={error} onRetry={refetch} loading="Loading alerts…" />
  return (
    <>
      <h1 className="text-2xl font-semibold">Alerts</h1>
      <div className="toolbar mt-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Alert status" className="filter-strip">
          {['', 'active', 'acknowledged', 'resolved'].map((status) => (
            <button key={status} aria-pressed={(filters.status ?? '') === status} onClick={() => setFilters({ status })}>
              {status || 'All'} <span>{status ? matching.filter((a) => a.status === status).length : matching.length}</span>
            </button>
          ))}
        </div>
        <input className="field" type="search" placeholder="Motor tag" aria-label="Search by motor tag" value={filters.q ?? ''} onChange={(e) => setFilters({ q: e.target.value })} />
        <select className="field" aria-label="Severity" value={filters.severity ?? ''} onChange={(e) => setFilters({ severity: e.target.value })}>
          <option value="">Any severity</option><option value="critical">Critical</option><option value="warning">Warning</option>
        </select>
        <span role="status" className="text-sm text-muted">{alerts.length} {alerts.length === 1 ? 'alert' : 'alerts'}</span>
      </div>
      {error && <p role="alert" className="mt-3 text-sm">Could not refresh alerts. <button className="underline" onClick={() => refetch()}>Try again</button></p>}
      {acknowledge.isSuccess && <Notice key={acknowledge.submittedAt}>Alert acknowledged · {acknowledge.data.equipmentName}</Notice>}
      {acknowledge.error && <p role="alert" className="mt-3 text-sm">Not acknowledged: {acknowledge.error.message}.</p>}
      {alerts.length === 0 ? <p className="panel mt-3 p-6 text-sm text-muted">No alerts match these filters.{' '}
        {(filters.status || filters.severity || filters.q) &&
          <button className="underline" onClick={() => setFilters({ status: '', severity: '', q: '' })}>Clear filters</button>}
      </p> : (
        <TableViewport key={page} className="panel mt-3 overflow-hidden">
          <table className="table alert-log" aria-label="Motor alerts">
            <thead><tr>
              <SortHeading {...heading} field="name">Motor / Site</SortHeading>
              <SortHeading {...heading} field="severity">Severity</SortHeading>
              <SortHeading {...heading} field="metric">Measurement</SortHeading>
              <SortHeading {...heading} field="occurred" numeric>Occurred</SortHeading>
              <SortHeading {...heading} field="status">Status</SortHeading>
              <th><span className="sr-only">Action</span></th>
            </tr></thead>
            <tbody>
              {alerts.slice(offset, offset + PAGE_SIZE).map((a) => (
                <tr key={a.id} data-priority={a.status === 'active' ? a.severity : undefined}>
                  <td><Link to={`/equipment/${a.equipmentId}`}>{a.equipmentName}</Link><small>{a.site}</small></td>
                  <td><StatusLabel status={a.severity} /></td>
                  <td className="whitespace-nowrap"><Link className="hover:underline" to={alertLink(a)}><strong>{a.value} {METRICS[a.metric].unit}</strong><small>{METRICS[a.metric].label}</small></Link></td>
                  <td className="num text-muted">{formatDateTime(a.occurredAt)}</td>
                  <td className="capitalize"><span key={a.status} className="alert-state" data-progress={a.status}>{a.status === 'active' ? <Icon name="alerts" size={14} /> : <Icon name="check" size={14} />}{a.status}</span></td>
                  <td className="text-right">
                    {pending.has(alertKey(a)) && a.status !== 'resolved' ? <span className="working" role="status">Saving…</span>
                      : a.status === 'active' && <Allowed to="alerts:acknowledge"><button className="btn" aria-label={`Acknowledge ${a.equipmentName} ${a.metric}`} onClick={() => acknowledge.mutate(a)}>Acknowledge</button></Allowed>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableViewport>
      )}
      <Pagination page={page} total={alerts.length} pageSize={PAGE_SIZE}
        onChange={value => setFilters({ page: String(value) })} />
    </>
  )
}
