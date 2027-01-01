import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useDiagnostics } from '../lib/diagnostics.ts'
import { useApi } from '../realtime/RealtimeProvider.tsx'

export function DemoMenu() {
  const api = useApi()
  const [open, setOpen] = useState(false)
  const run = useMutation({ mutationFn: api.demo })
  return (
    <details className="demo-menu relative" onToggle={e => setOpen(e.currentTarget.open)}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false }}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.currentTarget.open = false
          e.currentTarget.querySelector('summary')?.focus()
        }
      }}>
      <summary className="btn list-none">Demo</summary>
      <div className="panel text-ink absolute right-0 z-20 mt-2 grid w-64 gap-2 p-3 text-sm shadow-lg">
        {open && <Diagnostics />}
        <button className="btn" onClick={() => run.mutate('/demo/outage')}>Drop connection for 8 s</button>
        <button className="btn" onClick={() => run.mutate('/demo/expire-session')}>Expire my session</button>
        {run.isError && <p role="alert">Could not run simulation. Try again.</p>}
      </div>
    </details>
  )
}

function Diagnostics() {
  const d = useDiagnostics()
  const peak = Math.max(1, ...d.recentMs)
  return (
    <section className="diagnostics" aria-label="Stream diagnostics">
      <h2>Stream diagnostics</h2>
      <dl>
        <dt>Batch delay, P95</dt><dd>{d.p95LatencyMs === undefined ? '–' : `${d.p95LatencyMs} ms`}</dd>
        <dt>Connection losses</dt><dd>{d.connection}</dd>
        <dt>API errors</dt><dd>{d.api}</dd>
        <dt>Rejected payloads</dt><dd>{d.validation}</dd>
      </dl>
      {d.sampleCount ? (
        <>
          <div className="latency-bars" aria-hidden>
            {d.recentMs.map((ms, i) => <i key={i} style={{ transform: `scaleY(${ms / peak})` }} />)}
          </div>
          <p>Last {d.recentMs.length} {d.recentMs.length === 1 ? 'batch' : 'batches'} · Max {Math.round(peak)} ms</p>
          <p>P95 uses {d.sampleCount} {d.sampleCount === 1 ? 'batch' : 'batches'}, from message arrival to the next frame after the cache update.</p>
        </>
      ) : <p>Waiting for the first batch of readings.</p>}
    </section>
  )
}
