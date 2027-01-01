import type { Energy } from '../../../shared/contracts.ts'

const ROW = 40
const WIDTH = 600
const MAX_BUNDLE = 130
const MAX_BRANCH = 28

/** Branch width is proportional to each site's energy, on one scale. The table below has the exact values. */
export function EnergyFlow({ sites, format }: { sites: Energy['sites']; format: (kwh: number) => string }) {
  const ordered = [...sites].sort((a, b) => b.kwh - a.kwh)
  const total = ordered.reduce((sum, s) => sum + s.kwh, 0)
  if (!total) return null
  const height = ordered.length * ROW
  const scale = Math.min(MAX_BUNDLE / total, MAX_BRANCH / ordered[0]!.kwh, height / total)
  const top = (height - total * scale) / 2
  const branches = ordered.map((site, i) => {
    const size = site.kwh * scale
    const from = top + ordered.slice(0, i).reduce((sum, s) => sum + s.kwh, 0) * scale
    const to = i * ROW + (ROW - size) / 2
    const bend = WIDTH / 2
    return {
      name: site.name,
      d: `M0 ${from}C${bend} ${from} ${bend} ${to} ${WIDTH} ${to}V${to + size}C${bend} ${to + size} ${bend} ${from + size} 0 ${from + size}Z`,
    }
  })
  const shapes = branches.map(b => <path key={b.name} d={b.d} />)
  return (
    <section className="panel energy-flow mt-4 p-4" aria-labelledby="energy-flow">
      <h2 id="energy-flow" className="text-sm font-medium">Where the energy goes</h2>
      <div className="flow-body">
        <p className="flow-source"><strong>{format(total)}</strong><span>Grid supply</span></p>
        <div className="flow-lines" style={{ height }} aria-hidden="true">
          <svg viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none">{shapes}</svg>
          <svg className="flow-wave" viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none">{shapes}</svg>
        </div>
        <ul>{ordered.map(s => (
          <li key={s.name} style={{ height: ROW }}><span>{s.name}</span><strong>{format(s.kwh)} · {(s.kwh / total * 100).toFixed(0)}%</strong></li>
        ))}</ul>
      </div>
    </section>
  )
}
