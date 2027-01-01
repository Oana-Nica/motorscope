import type { ReactNode } from 'react'
import { useNow } from '../../lib/clock.ts'
import { partCondition } from './condition.ts'
import { METRICS, type Metric } from '../../../shared/metrics.ts'
import { useFilters } from '../../lib/useFilters.ts'
import { useConnection, useLatest } from '../../realtime/RealtimeProvider.tsx'
import { isRotating } from './rotation.ts'
import { formatValue, freshness } from '../../ui/ReadingValue.tsx'

interface Part { kind: 'supply' | 'stator' | 'rotor' | 'load'; name: string; metrics: Metric[]; shape: ReactNode }
const parts = (drives: string): Part[] => [
  { kind: 'supply', name: 'Supply', metrics: ['voltage', 'harmonics'], shape: <><rect x={-34} y={-38} width={68} height={76} rx={6} /><path className="bolt" fill="color-mix(in srgb, currentColor 18%, var(--surface))" d="M6 -24 L-12 4 H2 L-6 24 L14 -6 H0 Z" /></> },
  { kind: 'stator', name: 'Stator', metrics: ['unbalance', 'temperature'], shape: <><rect x={-60} y={-44} width={120} height={88} rx={10} />{[-36, -12, 12, 36].map((x) => <path key={x} className="winding" d={`M${x} -44 V-30 M${x} 44 V30`} />)}<rect x={-44} y={-18} width={88} height={36} rx={4} /></> },
  { kind: 'rotor', name: 'Rotor and bearings', metrics: ['vibration', 'speed'], shape: <><circle r={36} /><circle r={14} /><circle r={7} fill="currentColor" stroke="none" />{[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} r={5} cx={25 * Math.cos((a * Math.PI) / 180)} cy={25 * Math.sin((a * Math.PI) / 180)} />)}</> },
  { kind: 'load', name: drives, metrics: ['power', 'current', 'powerFactor'], shape: <><circle r={40} />{[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0 C 8 -14 22 -18 28 -28" />)}</> },
]
const MARK = {
  critical: { icon: '▲', text: 'Critical', color: 'var(--color-critical)' },
  warning: { icon: '◆', text: 'Warning', color: 'var(--color-warning)' },
  normal: { icon: '●', text: 'Within limits', color: 'var(--color-good)' },
  stale: { icon: '◷', text: 'Stale data', color: 'var(--muted)' },
  missing: { icon: '○', text: 'No data', color: 'var(--muted)' },
  none: { icon: '○', text: 'No limits set', color: 'var(--muted)' },
}

/** The drive train from supply to load. Choosing a part shows its measurements in the charts below. */
export function MotorDiagram({ id, drives }: { id: number; drives: string }) {
  const now = useNow()
  const connection = useConnection()
  const latest = useLatest(id)
  const [filters, setFilters] = useFilters(['metrics'])
  if (!latest) return null
  const moving = isRotating(latest, now, connection.kind === 'live')
  return (
    <section className="panel drive mt-4 p-4" aria-labelledby="diagram">
      <h2 id="diagram" className="text-base font-semibold">Drive train</h2>
      <p className="text-sm text-muted">Select a component to update the charts below.</p>
      <div data-moving={moving} className="drive-chain" role="group" aria-label="Drive train">
        <svg aria-hidden className="drive-link" width="100%" height="4">
          <line y1="2" y2="2" x2="100%" stroke="var(--line)" strokeWidth="3" />
          <line className="drive-flow" y1="2" y2="2" x2="100%" stroke="var(--action)" strokeWidth="2" strokeDasharray="8 16" />
        </svg>
        {parts(drives).map((part) => {
          const state = partCondition(part.metrics, latest.readings, now)
          const mark = MARK[state]
          const selection = filters.metrics?.split(',') ?? []
          const selected = selection.length === part.metrics.length && part.metrics.every((metric) => selection.includes(metric))
          const select = () => setFilters({ metrics: part.metrics.join(',') })
          return (
            <button type="button" key={part.name} className="drive-part" data-part={part.kind} data-condition={state} aria-pressed={selected}
              aria-label={`${part.name}: ${mark.text}`} onClick={select}>
              <svg viewBox="0 0 140 100" aria-hidden fill="var(--surface)" stroke="currentColor" strokeWidth={state === 'critical' || state === 'warning' ? 3.5 : 2.5} strokeLinejoin="round">
                <g transform="translate(70 50)">
                  <g className={part.metrics.includes('speed') ? 'spin' : undefined}>{part.shape}</g>
                </g>
              </svg>
              <strong>{part.name}</strong>
              <span><span style={{ color: mark.color }} aria-hidden>{mark.icon}</span> {mark.text}</span>
              <small>
                {part.metrics.slice(0, 2).map((m) => {
                  const quality = freshness(latest.readings[m], m, now)
                  if (quality === 'stale') return 'Stale'
                  if (quality === 'missing') return 'N/A'
                  return `${formatValue(m, latest.readings[m].value)} ${METRICS[m].unit}`
                }).join(' · ')}
              </small>
            </button>
          )
        })}
      </div>
    </section>
  )
}
