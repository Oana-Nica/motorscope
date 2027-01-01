import { useEffect, useState } from 'react'

export function ExpandChart() {
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    const sync = () => setExpanded(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  if (!document.fullscreenEnabled) return null
  return (
    <button className="btn ml-auto text-xs" onClick={async event => {
      try {
        setError(false)
        if (document.fullscreenElement) await document.exitFullscreen()
        else await event.currentTarget.closest('figure')?.requestFullscreen()
      } catch { setError(true) }
    }}>{error ? 'Fullscreen unavailable' : expanded ? 'Exit fullscreen' : 'Fullscreen'}</button>
  )
}
