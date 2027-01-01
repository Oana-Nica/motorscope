import type { Alert, Status } from '../../shared/contracts.ts'

const STATUS: Record<Status, { text: string; icon: string; color: string }> = {
  critical: { text: 'Critical', icon: '▲', color: 'text-critical' },
  warning: { text: 'Warning', icon: '◆', color: 'text-warning' },
  running: { text: 'Running', icon: '●', color: 'text-good' },
  stopped: { text: 'Stopped', icon: '■', color: 'text-muted' },
  offline: { text: 'Offline', icon: '○', color: 'text-muted' },
}

/** Shape and text carry the meaning too, never color alone. */
export function StatusLabel({ status }: { status: Status | Alert['severity'] }) {
  const s = STATUS[status]
  return <span data-state={status} className="status-chip inline-flex items-center gap-1.5 whitespace-nowrap"><span aria-hidden className={s.color}>{s.icon}</span>{s.text}</span>
}
