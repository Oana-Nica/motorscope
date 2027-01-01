import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import type { Alert } from '../../../shared/contracts.ts'
import { METRICS } from '../../../shared/metrics.ts'
import { Icon } from '../../ui/Icon.tsx'
import { formatValue } from '../../ui/ReadingValue.tsx'
import { alertKey, useAlerts } from './useAlerts.ts'

const VISIBLE_MS = 8000

/** Open alerts on the navigation link. A new count is a new element, so it can announce itself once. */
export function AlertBadge() {
  const { data } = useAlerts()
  const count = data?.filter(a => a.status === 'active').length
  if (!count) return null
  return <span key={count} className="alert-badge">{count > 99 ? '99+' : count}<span className="sr-only"> active</span></span>
}

/** Announces critical alerts raised after the page loaded. Several at once share one message. */
export function AlertWatch() {
  const { data } = useAlerts()
  const { pathname } = useLocation()
  const known = useRef<Set<string>>(undefined)
  const [arrival, setArrival] = useState<{ alert: Alert; others: number }>()

  useEffect(() => {
    if (!data) return
    const previous = known.current
    known.current = new Set(data.map(alertKey))
    if (!previous) return
    const fresh = data.filter(a => a.status === 'active' && a.severity === 'critical' && !previous.has(alertKey(a)))
    if (fresh[0]) setArrival({ alert: fresh[0], others: fresh.length - 1 })
  }, [data])

  useEffect(() => {
    if (!arrival) return
    const timeout = setTimeout(() => setArrival(undefined), VISIBLE_MS)
    return () => clearTimeout(timeout)
  }, [arrival])

  // The log itself already shows the new row.
  if (!arrival || pathname === '/alerts') return null
  const { alert, others } = arrival
  return (
    <div key={alertKey(alert)} className="arrival" role="status">
      <span aria-hidden className="arrival-icon"><Icon name="critical" /></span>
      <div>
        <strong>{alert.equipmentName}</strong>
        <p>{METRICS[alert.metric].label} {formatValue(alert.metric, alert.value)} {METRICS[alert.metric].unit}{others > 0 && ` · ${others} more critical`}</p>
        <Link to={`/equipment/${alert.equipmentId}?metrics=${alert.metric}&range=15m`} onClick={() => setArrival(undefined)}>Inspect</Link>
      </div>
      <button aria-label="Dismiss" onClick={() => setArrival(undefined)}><Icon name="close" size={16} /></button>
      <i aria-hidden style={{ animationDuration: `${VISIBLE_MS}ms` }} />
    </div>
  )
}
