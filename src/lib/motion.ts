/** The viewer's own pause button and the system preference both stop scripted motion. */
export const motionAllowed = () =>
  document.documentElement.dataset.motion !== 'off'
  && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)

const TRACKED = '.fleet-grid button, .sensor, .energy-tile, .preview, .welcome, .btn'

/** One listener per page gives every card its pointer position. CSS decides what to do with it. */
export function trackPointer(event: { target: EventTarget; clientX: number; clientY: number; pointerType: string }) {
  if (event.pointerType !== 'mouse' || !motionAllowed()) return
  const card = (event.target as Element).closest<HTMLElement>(TRACKED)
  if (!card) return
  const box = card.getBoundingClientRect()
  const x = event.clientX - box.left
  const y = event.clientY - box.top
  card.style.setProperty('--mx', `${x.toFixed()}px`)
  card.style.setProperty('--my', `${y.toFixed()}px`)
  card.style.setProperty('--tilt-x', (x / box.width - .5).toFixed(3))
  card.style.setProperty('--tilt-y', (y / box.height - .5).toFixed(3))
}
