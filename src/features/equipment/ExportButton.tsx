import { Notice } from '../../ui/Notice.tsx'
import { useMutation } from '@tanstack/react-query'
import type { EquipmentItem } from '../../../shared/contracts.ts'
import { METRICS, METRIC_KEYS } from '../../../shared/metrics.ts'
import { serverNow } from '../../lib/clock.ts'
import { useApi } from '../../realtime/RealtimeProvider.tsx'
import { freshness } from '../../ui/ReadingValue.tsx'

function cell(value: string | number | null) {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value
  return '"' + text.replaceAll('"', '""') + '"'
}

export function fleetCsv(items: EquipmentItem[], now: number) {
  const header = ['Motor', 'Drive', 'Site', 'Rated kW', 'Status', ...METRIC_KEYS.flatMap(m => [
    `${METRICS[m].label} (${METRICS[m].unit})`, m + ' quality', m + ' UTC',
  ])]
  const rows = items.map(item => [
    item.name, item.drives, item.site, item.ratedKw, item.latest.status,
    ...METRIC_KEYS.flatMap(m => {
      const reading = item.latest.readings[m]
      return [reading.value, freshness(reading, m, now), new Date(reading.timestamp).toISOString()]
    }),
  ])
  return '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n')
}

export function ExportButton({ filters, disabled }: { filters: Record<string, string>; disabled: boolean }) {
  const api = useApi()
  const download = useMutation({
    mutationFn: async () => {
      const snapshot = await api.exportEquipment(filters)
      const csv = fleetCsv(snapshot, serverNow())
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      link.download = 'motor-fleet.csv'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      return snapshot.length
    },
  })
  return (
    <>
      <button className="btn" disabled={disabled || download.isPending} title="All filtered motors and all sensors" onClick={() => download.mutate()}>
        {download.isPending ? <span className="working">Exporting…</span> : 'Export CSV'}
      </button>
      {download.isSuccess && <Notice key={download.submittedAt}>{download.data} {download.data === 1 ? 'motor' : 'motors'} exported</Notice>}
      {download.isError && <span role="alert" className="text-sm">Export failed. Try again.</span>}
    </>
  )
}
