import { useState } from 'react'

export function MotionToggle() {
  const [paused, setPaused] = useState(document.documentElement.dataset.motion === 'off')
  const label = paused ? 'Resume animations' : 'Pause animations'
  return (
    <button type="button" className="btn motion-toggle" aria-label={label} title={label} onClick={() => {
      const next = paused ? 'auto' : 'off'
      document.documentElement.dataset.motion = next
      setPaused(!paused)
      try { localStorage.setItem('motorscope-motion', next) } catch { /* Session only. */ }
    }}>
      <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden>
        <path d={paused ? 'M5 2 18 10 5 18Z' : 'M4 3H8V17H4Z M12 3H16V17H12Z'} />
      </svg>
    </button>
  )
}
