import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { breach, METRIC_KEYS, METRICS } from '../../../shared/metrics.ts'
import { Allowed } from '../../auth/auth.tsx'
import { formatTime, serverNow, useNow } from '../../lib/clock.ts'
import { useApi, useLatest, useLiveEquipment } from '../../realtime/RealtimeProvider.tsx'
import { keys, seedLatest } from '../../realtime/telemetryCache.ts'
import { QueryState } from '../../ui/QueryState.tsx'
import { ReadingValue, freshness } from '../../ui/ReadingValue.tsx'
import { StatusLabel } from '../../ui/StatusLabel.tsx'
import { RecentAlerts } from '../alerts/RecentAlerts.tsx'
import { PredictionPanel } from '../maintenance/PredictionPanel.tsx'
import { MotorDiagram } from './MotorDiagram.tsx'
import { Trace, useRecentReadings } from './RecentTrace.tsx'
import { TrendPanel } from './TrendPanel.tsx'

export function EquipmentPage() {
  const id = Number(useParams().id)
  const api = useApi()
  const client = useQueryClient()
  const { data: machine, error, refetch } = useQuery({
    queryKey: keys.detail(id),
    queryFn: async ({ signal }) => {
      const item = await api.getEquipment(id, signal)
      seedLatest(client, [item])
      return item
    },
  })
  if (!machine) return <><BackLink /><QueryState error={error} onRetry={refetch} loading="Loading motor…" /></>
  return (
    <>
      <BackLink />
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold">{machine.name}</h1>
        <span className="text-muted">{machine.drives} at {machine.site}, {machine.ratedKw} kW, {machine.efficiencyClass}</span>
        <FaultMenu key={id} id={id} />
      </div>
      <LiveCards id={id} />
      <MotorDiagram id={id} drives={machine.drives} />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <TrendPanel key={id} id={id} />
        <div className="grid gap-4">
          <Allowed to="predictions:view"><PredictionPanel id={id} /></Allowed>
          <RecentAlerts equipmentId={id} />
        </div>
      </div>
    </>
  )
}

const BackLink = () => <Link className="text-sm text-action hover:underline" to="/">← All motors</Link>

function LiveCards({ id }: { id: number }) {
  useLiveEquipment([id])
  const latest = useLatest(id)
  const now = useNow()
  const { rows, end, error } = useRecentReadings(id, [...METRIC_KEYS], now)
  if (!latest) return null
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <div className="panel px-4 py-3">
        <dt className="text-sm text-muted">Motor status</dt>
        <dd className="mt-1 text-lg font-semibold"><StatusLabel status={latest.status} /></dd>
        <dd className="mt-2 text-xs text-muted">{error ? 'History unavailable' : 'Sensor trends · Last 60 s'}</dd>
      </div>
      {METRIC_KEYS.map((m) => {
        const reading = latest.readings[m]
        const quality = freshness(reading, m, now)
        const severity = quality === 'fresh' ? breach(m, reading.value) : undefined
        return (
          <div key={m} className="panel sensor px-4 py-3" data-state={severity} data-quality={quality}>
            <dt className="text-sm text-muted">{METRICS[m].label}</dt>
            <dd className="sensor-reading mt-1 text-lg font-semibold tabular-nums">
              <ReadingValue metric={m} reading={reading} now={now} />
              <Trace rows={rows} metric={m} now={end} />
            </dd>
            <dd className="flex flex-wrap justify-between gap-1 text-xs text-muted">
              <span>{formatTime(reading.timestamp)}</span>
              {severity && <strong key={severity} className="capitalize">{severity}</strong>}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

const faults = [
  ['stator', 'Stator fault'], ['dip', 'Voltage dip'],
  ['missing', 'Missing vibration'], ['frozen', 'Stale temperature'],
] as const

function FaultMenu({ id }: { id: number }) {
  const api = useApi()
  const now = useNow()
  const [ends, setEnds] = useState<Record<string, number>>({})
  const fault = useMutation({
    mutationFn: (type: string) => api.demo(`/equipment/${id}/fault?type=${type}`),
    onSuccess: (_, type) => {
      const end = Math.floor(serverNow() / 1000) * 1000 + 45_000
      setEnds((previous) => ({ ...previous, [type]: end }))
    },
  })
  return (
    <div className="simulation ml-auto flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>Simulate for 45 s</span>
      {faults.map(([type, name]) => {
        const seconds = Math.ceil(((ends[type] ?? 0) - now) / 1000)
        return (
          <button key={type} className="btn text-ink" disabled={fault.isPending || seconds > 0} onClick={() => fault.mutate(type)}>
            {name}{seconds > 0 && <>
              <span className="ml-1 tabular-nums">{seconds}s</span>
              <i aria-hidden className="fault-time" style={{ transform: `scaleX(${seconds / 45})` }} />
            </>}
          </button>
        )
      })}
      {fault.isError && <span role="alert">Simulation failed. Try again.</span>}
      {fault.isSuccess && <span className="sr-only" role="status">{faults.find(([key]) => key === fault.variables)?.[1]} started</span>}
    </div>
  )
}
