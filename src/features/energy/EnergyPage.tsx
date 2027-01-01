import { TableViewport } from '../../ui/TableViewport.tsx'
import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { CartesianGrid, Area, AreaChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Energy } from '../../../shared/contracts.ts'
import { useUser } from '../../auth/auth.tsx'
import { formatDateTime } from '../../lib/clock.ts'
import { useFilters } from '../../lib/useFilters.ts'
import { useApi } from '../../realtime/RealtimeProvider.tsx'
import { keys } from '../../realtime/telemetryCache.ts'
import { ExpandChart } from '../../ui/ExpandChart.tsx'
import { CountUp } from '../../ui/CountUp.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { MeasureBar, SortHeading, useTableOrder } from '../../ui/TableTools.tsx'
import { QueryState } from '../../ui/QueryState.tsx'
import { EnergyFlow } from './EnergyFlow.tsx'
import { axisTicks } from '../equipment/timeRange.ts'

const whole = (n: number) => Math.round(n).toLocaleString('en-US')
const mwh = (kwh: number) => `${(kwh / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} MWh`
const kw = (n: number) => `${whole(n)} kW`
const dollars = (n: number) => '$' + whole(n)
const tonnes = (kg: number) => `${(kg / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} t`
const tick = { fill: 'var(--muted)', fontSize: 12 }

export function EnergyPage() {
  const api = useApi()
  const { sites } = useUser()
  const [filters, setFilters] = useFilters(['site', 'hours'])
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: keys.energy(filters), queryFn: ({ signal }) => api.getEnergy(filters, signal),
    placeholderData: keepPreviousData, refetchInterval: 5 * 60_000,
  })
  const bySite = useTableOrder(data?.sites ?? [], { sort: 'energy', dir: 'desc' }, {
    site: s => s.name, motors: s => s.motors, energy: s => s.kwh, losses: s => s.avoidableKwh,
    share: s => s.kwh ? s.avoidableKwh / s.kwh : 0,
  })
  const upgrades = useTableOrder(data?.opportunities ?? [], { sort: 'savings', dir: 'desc' }, {
    motor: o => o.equipmentName, site: o => o.site, rated: o => o.ratedKw, savings: o => o.avoidableKwhPerYear,
  })
  if (!data) return <QueryState error={error} onRetry={refetch} loading="Loading energy use…" />

  const { co2KgPerKwh, pricePerKwh } = data.assumptions
  const used = data.sites.reduce((sum, s) => sum + s.kwh, 0)
  const avoidable = data.sites.reduce((sum, s) => sum + s.avoidableKwh, 0)
  const peakUse = Math.max(0, ...data.sites.map(s => s.kwh))
  const peakSavings = Math.max(0, ...data.opportunities.map(o => o.avoidableKwhPerYear))
  const peak = data.demand.reduce<Energy['demand'][number] | undefined>(
    (best, sample) => !best || sample.kw > best.kw ? sample : best, undefined)
  const tiles = [
    ['Energy used', used, mwh, 'energy'],
    ['Peak demand', peak?.kw, kw, 'peak'],
    ['Avoidable losses', avoidable, mwh, 'leaf'],
    ['Avoidable CO₂', avoidable * co2KgPerKwh, tonnes, 'leaf'],
    ['Potential savings', avoidable * pricePerKwh, dollars, 'savings'],
  ] as const
  return (
    <div className={isPlaceholderData ? 'opacity-60' : ''}>
      <h1 className="text-2xl font-semibold">Energy</h1>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {[['24', 'Last 24 hours'], ['168', 'Last 7 days']].map(([value, label]) => (
          <button key={value} className="btn" aria-pressed={(filters.hours ?? '24') === value} onClick={() => setFilters({ hours: value })}>{label}</button>
        ))}
        <select className="field" aria-label="Site" value={filters.site ?? ''} onChange={(e) => setFilters({ site: e.target.value })}>
          <option value="">All my sites</option>
          {sites.map((s) => <option key={s}>{s}</option>)}
        </select>
        {error && <span role="alert" className="text-sm">Could not refresh. <button className="underline" onClick={() => refetch()}>Try again</button></span>}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map(([label, value, format, icon]) => (
          <div key={label} className="panel energy-tile px-4 py-3"><dt className="flex flex-wrap items-center gap-2 text-sm text-muted"><Icon name={icon} />{label}</dt><dd className="mt-1 text-2xl font-semibold">{value === undefined ? 'N/A' : <CountUp value={value} format={format} />}</dd></div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-muted">Estimated savings for the selected period with IE3 motors at ${pricePerKwh.toFixed(2)} per kWh.</p>
      {peak ? <DemandChart demand={data.demand} long={data.hours > 24} peak={peak} />
        : <p className="panel mt-4 p-4 text-muted">Demand readings unavailable for this period.</p>}
      <EnergyFlow sites={data.sites} format={mwh} />
      <h2 className="mt-6 text-lg font-semibold">By site</h2>
      <TableViewport className="panel mt-3 overflow-hidden">
        <table className="table" aria-label="Energy by site">
          <thead><tr>
            <SortHeading {...bySite.heading} field="site">Site</SortHeading>
            <SortHeading {...bySite.heading} field="motors" numeric>Motors</SortHeading>
            <SortHeading {...bySite.heading} field="energy" numeric>Energy (kWh)</SortHeading>
            <SortHeading {...bySite.heading} field="losses" numeric>Avoidable (kWh)</SortHeading>
            <SortHeading {...bySite.heading} field="share" numeric>Avoidable share</SortHeading>
          </tr></thead>
          <tbody>{bySite.sorted.map((s) => (
            <tr key={s.name}>
              <td className="whitespace-nowrap"><Link className="font-medium hover:underline" to={`/?site=${encodeURIComponent(s.name)}`}>{s.name}</Link><small>{s.industry}</small></td>
              <td className="num">{s.motors}</td><td className="num"><MeasureBar value={s.kwh} max={peakUse}>{whole(s.kwh)}</MeasureBar></td>
              <td className="num">{whole(s.avoidableKwh)}</td><td className="num">{s.kwh ? ((s.avoidableKwh / s.kwh) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
          ))}</tbody>
        </table>
      </TableViewport>
      <h2 className="mt-6 text-lg font-semibold">Motors worth replacing first</h2>
      <p className="mt-1 text-sm text-muted">
        Yearly estimate if this period's load continues and the motor is replaced with an IE3 model. Assumes {co2KgPerKwh} kg CO₂ and ${pricePerKwh.toFixed(2)} per kWh.
      </p>
      {data.opportunities.length === 0 ? <p className="panel mt-3 p-6 text-sm text-muted">Every motor here already meets IE3.</p> : (
        <TableViewport className="panel mt-3 overflow-hidden">
          <table className="table savings" aria-label="Annual motor savings">
            <thead><tr>
              <SortHeading {...upgrades.heading} field="motor">Motor</SortHeading>
              <SortHeading {...upgrades.heading} field="site">Site</SortHeading>
              <SortHeading {...upgrades.heading} field="rated" numeric>Rated (kW)</SortHeading>
              <th>Class</th><th className="num">Energy (kWh/year)</th><th className="num">CO₂ (t/year)</th>
              <SortHeading {...upgrades.heading} field="savings" numeric>Savings ($/year)</SortHeading>
            </tr></thead>
            <tbody>{upgrades.sorted.map((o) => (
              <tr key={o.equipmentId}>
                <td className="whitespace-nowrap"><Link className="font-medium hover:underline" to={`/equipment/${o.equipmentId}?metrics=power,current,powerFactor&range=24h`}>{o.equipmentName}</Link></td>
                <td className="whitespace-nowrap text-muted">{o.site}</td><td className="num">{o.ratedKw}</td><td>{o.efficiencyClass}</td>
                <td className="num">{whole(o.avoidableKwhPerYear)}</td><td className="num">{((o.avoidableKwhPerYear * co2KgPerKwh) / 1000).toFixed(1)}</td><td className="num"><MeasureBar value={o.avoidableKwhPerYear} max={peakSavings}>${whole(o.avoidableKwhPerYear * pricePerKwh)}</MeasureBar></td>
              </tr>
            ))}</tbody>
          </table>
        </TableViewport>
      )}
    </div>
  )
}

function DemandChart({ demand, long, peak }: {
  demand: Energy['demand']; long: boolean; peak: Energy['demand'][number]
}) {
  const [showAverage, setShowAverage] = useState(true)
  const [showPeak, setShowPeak] = useState(true)
  // The simulator samples at equal intervals for each time range.
  const average = demand.reduce((sum, d) => sum + d.kw, 0) / demand.length
  const values = demand.map((d) => d.kw)
  const ticks = axisTicks(Math.min(...values), Math.max(...values))
  const label = (ts: number) => new Date(ts).toLocaleString('en-GB', long ? { day: '2-digit', month: 'short' } : { hour: '2-digit', minute: '2-digit' })
  return (
    <figure className="panel mt-4 p-4" aria-label="Total power demand over time. Totals per site are in the table below.">
      <figcaption className="flex flex-wrap items-center gap-3 text-sm font-medium">
        Power demand (kW)
        <ExpandChart />
      </figcaption>
      <div className="demand-legend" role="group" aria-label="Demand chart markers">
        <button aria-pressed={showPeak} onClick={() => setShowPeak(!showPeak)}>
          <span className="peak-key" aria-hidden />Peak {whole(peak.kw)} kW · {formatDateTime(peak.ts)}
        </button>
        <button aria-pressed={showAverage} onClick={() => setShowAverage(!showAverage)}>
          <span className="mean-key" aria-hidden />Average {whole(average)} kW
        </button>
      </div>
      <div className="chart-space mt-2 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={demand} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="demandFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="ts" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={label} tick={tick} stroke="var(--line)" minTickGap={60} />
            <YAxis width={56} ticks={ticks} interval={0} domain={[ticks[0]!, ticks.at(-1)!]} tickFormatter={(v: number) => v.toLocaleString('en-US')} tick={tick} axisLine={false} tickLine={false} />
            <Tooltip isAnimationActive={false} labelFormatter={(ts) => formatDateTime(Number(ts))} formatter={(v) => [`${whole(Number(v))} kW`, 'Demand']}
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6, fontSize: 13 }} itemStyle={{ color: 'var(--ink)' }} />
            <Area fill="url(#demandFill)" fillOpacity={1} baseValue="dataMin" dataKey="kw" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" dot={false} isAnimationActive={false} />
            {showAverage && <ReferenceLine className="mean-line" y={average} stroke="var(--good-ink)" strokeWidth={1.6} strokeDasharray="6 4" />}
            {showPeak && <ReferenceLine x={peak.ts} stroke="var(--series-2)" strokeOpacity={.65} strokeDasharray="3 4" />}
            {showPeak && <ReferenceDot className="peak-dot" x={peak.ts} y={peak.kw} r={5.5} stroke="var(--surface)" strokeWidth={2} fill="var(--series-2)" />}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
