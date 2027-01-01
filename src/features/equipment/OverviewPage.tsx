import { useDeferredValue, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { statusSchema, type Equipment, type Status } from '../../../shared/contracts.ts'
import { METRIC_KEYS, METRICS } from '../../../shared/metrics.ts'
import { formatTime, useNow } from '../../lib/clock.ts'
import { useFilters } from '../../lib/useFilters.ts'
import { useApi, useLatest, useLiveEquipment } from '../../realtime/RealtimeProvider.tsx'
import { keys, seedLatest } from '../../realtime/telemetryCache.ts'
import { CountUp } from '../../ui/CountUp.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { Pagination } from '../../ui/Pagination.tsx'
import { QueryState } from '../../ui/QueryState.tsx'
import { ReadingValue } from '../../ui/ReadingValue.tsx'
import { StatusLabel } from '../../ui/StatusLabel.tsx'
import { TableViewport } from '../../ui/TableViewport.tsx'
import { SortHeading, type Order } from '../../ui/TableTools.tsx'
import { ExportButton } from './ExportButton.tsx'
import { MotorPreview } from './MotorPreview.tsx'
import { FleetColumns, useFleetLayout, type SensorColumn } from './FleetColumns.tsx'

export function OverviewPage() {
  const api = useApi()
  const client = useQueryClient()
  const [filters, setFilters] = useFilters(['q', 'site', 'status', 'page', 'sort', 'dir'])
  const [selected, setSelected] = useState<number | null>()
  const [pair, setPair] = useState<Equipment[]>([])
  const order: Order = { sort: filters.sort ?? 'status', dir: filters.dir === 'desc' ? 'desc' : 'asc' }
  const { visible, compact, toggleCompact, setColumns } = useFleetLayout(order.sort)
  const heading = { order, onOrder: (next: Order) => setFilters(next) }
  const query = useDeferredValue(JSON.stringify(filters)) // typing stays responsive
  const page = Number(filters.page ?? 1)

  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: keys.list(JSON.parse(query)),
    queryFn: async ({ signal }) => {
      const result = await api.listEquipment(JSON.parse(query), signal)
      seedLatest(client, result.items)
      return result
    },
    placeholderData: keepPreviousData,
    refetchInterval: 15_000, // counts and order; the values themselves are live
  })
  useLiveEquipment(data?.items.map((e) => e.id) ?? [])

  // A status change can remove the last row on a filtered page.
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const updating = isPlaceholderData || query !== JSON.stringify(filters)
  useEffect(() => {
    if (data && !updating && page > pages) setFilters({ page: String(pages) })
  }, [data, updating, page, pages, setFilters])

  if (!data) return <QueryState error={error} onRetry={refetch} loading="Loading motors…" />
  const fleetSize = Object.values(data.counts).reduce((sum, count) => sum + count, 0)
  const index = Math.max(0, data.items.findIndex(m => m.id === selected))
  const motor = selected === null ? undefined : data.items[index]

  const previewMotor = (id: number) => {
    // The card might be closed. Mount it before moving keyboard focus.
    flushSync(() => setSelected(id))
    const preview = document.querySelector<HTMLElement>('.preview')
    preview?.focus({ preventScroll: true })
    preview?.scrollIntoView({ block: 'nearest' })
  }
  const closePreview = () => {
    const trigger = document.querySelector<HTMLButtonElement>('.preview-button[aria-pressed=true]')
    flushSync(() => setSelected(null))
    trigger?.focus()
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Motor fleet</h1>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted"><Icon name="clock" size={15} />Counts and order refresh every 15 s</span>
      </div>
      <div className="fleet-grid" role="group" aria-label="Filter motors by status">
        <button className="panel fleet-total" aria-pressed={!filters.status} onClick={() => setFilters({ status: '' })}>
          <FleetRing counts={data.counts} total={fleetSize} />
          <span>All motors<strong><CountUp value={fleetSize} /></strong></span>
        </button>
        {statusSchema.options.map((s) => (
          <button key={s} aria-pressed={filters.status === s} onClick={() => setFilters({ status: filters.status === s ? '' : s })}
            data-state={s} data-alarm={s === 'critical' && data.counts[s] > 0} className="motor-card panel">
            <span className="flex items-center gap-2 capitalize"><span className="icon-tile"><Icon name={s} /></span>{s}</span>
            <span className="mt-2 flex items-baseline justify-between gap-1 tabular-nums">
              <strong><CountUp value={data.counts[s]} /></strong>
              <span className="text-xs text-muted">{fleetSize ? ((100 * data.counts[s]) / fleetSize).toFixed(1) + '%' : '—'}</span>
            </span>
          </button>
        ))}
      </div>
      <div className={`panel fleet-panel mt-4 ${compact ? 'dense' : ''}`}>
        {motor && <MotorPreview motor={motor} index={index} count={data.items.length} busy={updating}
          onSelect={next => setSelected(data.items[next]!.id)} onClose={closePreview} />}
        <div className="toolbar flex flex-wrap items-center gap-3 p-4">
          <h2 className="mr-auto flex items-center gap-2 text-base font-semibold">
            Motor readings <span role="status" className="result-count">{data.total.toLocaleString('en-US')}</span>
          </h2>
          <label className="search-field relative">
            <Icon name="search" />
            <input className="field max-w-full" type="search" placeholder="Tag or equipment…" aria-label="Search by tag or driven equipment" value={filters.q ?? ''} onChange={(e) => setFilters({ q: e.target.value })} />
          </label>
          <select className="field max-w-full" aria-label="Site" value={filters.site ?? ''} onChange={(e) => setFilters({ site: e.target.value })}>
            <option value="">All my sites</option>
            {data.sites.map((s) => <option key={s.name} value={s.name}>{s.name} ({s.industry})</option>)}
          </select>
          <FleetColumns visible={visible} onChange={metrics => {
            setColumns(metrics)
            if (visible.some(([m]) => m === order.sort && !metrics.includes(m))) setFilters({ sort: '', dir: '' })
          }} />
          <ExportButton filters={filters} disabled={updating || !data.total} />
          <button className="btn compact-button" aria-pressed={compact} onClick={toggleCompact}>
            <Icon name="compact" size={16} />Compact
          </button>
          {data.items.length > 0 && (filters.status || filters.site || filters.q) && (
            <button className="text-sm font-medium text-action hover:underline" onClick={() => setFilters({ q: '', site: '', status: '' })}>Clear filters</button>
          )}
          {error && <span role="alert" className="text-sm">Could not refresh this list. <button className="underline" onClick={() => refetch()}>Try again</button></span>}
        </div>
        {pair.length > 0 && (
          <div className="compare-strip">
            <span>Select two motors</span>
            {pair.map(item => (
              <button key={item.id} className="btn" aria-label={`Remove ${item.name}`} onClick={() => setPair(pair.filter(m => m.id !== item.id))}>
                {item.name} ×
              </button>
            ))}
            {pair.length === 2 && <Link className="btn primary" to={`/compare/${pair[0]!.id}/${pair[1]!.id}`}>Compare motors</Link>}
          </div>
        )}
        {data.items.length === 0 ? (
          <div className="border-t border-line p-6 text-sm text-muted">
            No motor matches these filters. <button className="underline" onClick={() => setFilters({ q: '', site: '', status: '' })}>Clear filters</button>
          </div>
        ) : (
          <TableViewport key={page} busy={updating} className="overflow-hidden rounded-b-xl border-t border-line">
            <table className="table motor-list" aria-label="Motor readings">
              <thead>
                <tr>
                  <SortHeading {...heading} field="name">Motor{!compact && ' / Drive'}</SortHeading>
                  <SortHeading {...heading} field="status">Status</SortHeading>
                  <SortHeading {...heading} field="site">Site</SortHeading>
                  {visible.map(([m, label]) => (
                    <SortHeading key={m} {...heading} field={m} numeric>
                      <span>{label} <small>{METRICS[m].unit}</small></span>
                    </SortHeading>
                  ))}
                  <th className="num">Updated</th>
                </tr>
              </thead>
              <tbody>{data.items.map((e) => (
                <EquipmentRow key={e.id} equipment={e} columns={visible} checked={pair.some(item => item.id === e.id)}
                  full={pair.length === 2} onToggle={checked => setPair(checked ? [...pair, e] : pair.filter(item => item.id !== e.id))}
                  selected={motor?.id === e.id} onPreview={() => previewMotor(e.id)} />
              ))}</tbody>
            </table>
          </TableViewport>
        )}
      </div>
      <Pagination page={Math.min(page, pages)} total={data.total} pageSize={data.pageSize} busy={updating}
        onChange={value => setFilters({ page: String(value) })} />
    </>
  )
}

/** Subscribes to its own machine only, so one update re-renders one row. */
function EquipmentRow({ equipment, selected, onPreview, columns, checked, full, onToggle }: {
  equipment: Equipment; selected: boolean; onPreview: () => void; columns: SensorColumn[]
  checked: boolean; full: boolean; onToggle: (checked: boolean) => void
}) {
  const latest = useLatest(equipment.id)
  const now = useNow()
  if (!latest) return null
  const updated = Math.max(...METRIC_KEYS.map((m) => latest.readings[m].timestamp))
  return (
    <tr data-selected={selected}>
      <td>
        <div className="motor-identity">
          <input type="checkbox" aria-label={`Compare ${equipment.name}`} title="Select for comparison"
            checked={checked} disabled={full && !checked} onChange={e => onToggle(e.target.checked)} />
          <button className="preview-button" title={`Preview ${equipment.name}`} aria-label={`Preview ${equipment.name}`} aria-pressed={selected} onClick={onPreview}>
            <Icon name="eye" />
          </button>
          <Link to={`/equipment/${equipment.id}`}>{equipment.name}
            <small>{equipment.drives} · {equipment.ratedKw} kW</small>
          </Link>
        </div>
      </td>
      <td><StatusLabel status={latest.status} /></td>
      <td className="site-cell">{equipment.site}<small>{equipment.industry}</small></td>
      {columns.map(([m]) => <td key={m} className="num"><ReadingValue compact metric={m} reading={latest.readings[m]} now={now} /></td>)}
      <td className="num text-muted">{formatTime(updated)}</td>
    </tr>
  )
}

function FleetRing({ counts, total }: { counts: Record<Status, number>; total: number }) {
  let end = 0
  const segments = statusSchema.options.map((status) => {
    const start = end
    end += counts[status] / (total || 1) * 100
    return `var(--${status}) ${start}% ${end}%`
  })
  return <span aria-hidden className="fleet-ring" style={{ background: total ? `conic-gradient(${segments.join(',')})` : 'var(--line)' }} />
}
