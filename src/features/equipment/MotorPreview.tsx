import { Link } from 'react-router'
import type { Equipment } from '../../../shared/contracts.ts'
import { METRICS, breach, type Metric } from '../../../shared/metrics.ts'
import { useNow } from '../../lib/clock.ts'
import { useConnection, useLatest } from '../../realtime/RealtimeProvider.tsx'
import { Icon } from '../../ui/Icon.tsx'
import { partCondition } from './condition.ts'
import { isRotating } from './rotation.ts'
import { formatValue, freshness } from '../../ui/ReadingValue.tsx'
import { StatusLabel } from '../../ui/StatusLabel.tsx'
import { MotorDrawing } from './MotorDrawing.tsx'
import { Trace, useRecentReadings } from './RecentTrace.tsx'

const metrics: Metric[] = ['unbalance', 'temperature', 'vibration']

export function MotorPreview({ motor, onClose, index, count, busy, onSelect }: {
  motor: Equipment; onClose: () => void; index: number; count: number
  busy: boolean; onSelect: (index: number) => void
}) {
  const latest = useLatest(motor.id)
  const now = useNow()
  const connection = useConnection()
  const { rows, error, end } = useRecentReadings(motor.id, metrics, now)
  if (!latest) return null
  const fault = (...sources: Metric[]) => {
    const condition = partCondition(sources, latest.readings, now)
    return condition === 'critical' || condition === 'warning' ? condition : undefined
  }
  const step = (offset: number) => {
    if (!busy && count > 1) onSelect((index + offset + count) % count)
  }
  return (
    <section className="preview" tabIndex={-1} aria-label={`Motor preview for ${motor.name}`} onKeyDown={e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        if (!e.repeat) step(e.key === 'ArrowRight' ? 1 : -1)
      }
    }}>
      <span className="sr-only" aria-live="polite">{motor.name}, {index + 1} of {count} on this page</span>
      <div key={motor.id} className="preview-info">
        <div className="flex items-center gap-3">
          <h2>{motor.name}</h2><StatusLabel status={latest.status} />
        </div>
        <p>{motor.drives} · {motor.ratedKw} kW</p>
        <span className="flex items-center gap-1.5"><Icon name="pin" size={14} />{motor.site}</span>
      </div>
      <div className="preview-actions">
        <Link to={`/equipment/${motor.id}`}>Inspect motor <Icon name="right" size={14} /></Link>
        {count > 1 && <div role="group" aria-label="Preview motors on this page">
          <button disabled={busy} onClick={() => step(-1)} aria-keyshortcuts="ArrowLeft" aria-label="Previous motor" title="Previous motor (←)"><Icon name="left" size={16} /></button>
          <span aria-hidden>{index + 1} / {count}</span>
          <button disabled={busy} onClick={() => step(1)} aria-keyshortcuts="ArrowRight" aria-label="Next motor" title="Next motor (→)"><Icon name="right" size={16} /></button>
        </div>}
      </div>
      <MotorDrawing key={`art-${motor.id}`} moving={isRotating(latest, now, connection.kind === 'live')}
        heat={fault('temperature')} shake={fault('vibration')} spark={fault('unbalance', 'voltage', 'harmonics')} />
      <div className="preview-signals">
        <h3>Sensor trends <span>Last 60 s</span></h3>
        {metrics.map(metric => {
          const reading = latest.readings[metric]
          const quality = freshness(reading, metric, now)
          const severity = quality === 'fresh' ? breach(metric, reading.value) : undefined
          const value = quality === 'fresh' ? `${formatValue(metric, reading.value)} ${METRICS[metric].unit}` : quality === 'stale' ? 'Stale' : 'N/A'
          return (
            <Link key={metric} data-level={severity} to={`/equipment/${motor.id}?metrics=${metric}&range=15m`}>
              <span>{METRICS[metric].label}</span>
              <Trace rows={rows} metric={metric} now={end} />
              <strong>{severity && <span className="sr-only">{severity} </span>}{value}</strong>
            </Link>
          )
        })}
        {error && <p role="status">History unavailable</p>}
      </div>
      <button className="preview-close" aria-label="Close motor preview" onClick={onClose}><Icon name="close" /></button>
    </section>
  )
}
