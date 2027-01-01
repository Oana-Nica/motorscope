import { useLayoutEffect, useRef, type ReactElement } from 'react'
import { Icon } from './Icon.tsx'

/** Native scrolling still works with touch and a trackpad. The controls only appear on overflow. */
export function TableViewport({ children, className, busy }: {
  children: ReactElement; className: string; busy?: boolean
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const navigation = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLButtonElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const step = useRef(0)

  useLayoutEffect(() => {
    const box = viewport.current!
    const table = box.querySelector('table')!
    const first = table.querySelector('th')!
    const bar = navigation.current!
    const left = previous.current!
    const right = next.current!
    const indicator = thumb.current!
    let range = 0
    const updatePosition = () => {
      if (!range) return
      const x = Math.min(range, Math.max(0, box.scrollLeft))
      left.disabled = x <= 1
      right.disabled = range - x <= 1
      indicator.style.transform = `translateX(${100 * x / step.current}%)`
    }
    const measure = () => {
      const pinned = getComputedStyle(first).position === 'sticky' ? first.offsetWidth : 0
      box.style.scrollPaddingLeft = pinned + 'px'
      step.current = Math.max(1, box.clientWidth - pinned)
      range = box.scrollWidth - box.clientWidth
      bar.hidden = range < 2
      indicator.style.width = 100 * step.current / (step.current + range) + '%'
      updatePosition()
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const node of [box, table, first]) observer.observe(node)
    box.addEventListener('scroll', updatePosition, { passive: true })
    return () => {
      observer.disconnect()
      box.removeEventListener('scroll', updatePosition)
    }
  }, [])

  // Align button navigation to whole columns. Touch and wheel scrolling remain free.
  const move = (direction: number) => {
    const box = viewport.current!
    const edge = box.getBoundingClientRect().right - step.current
    const cells = Array.from(box.querySelectorAll('thead th'))
    if (step.current < box.clientWidth) cells.shift()
    const distances = cells.map(cell =>
      (cell.getBoundingClientRect().left - edge) * direction)
    const stops = distances.filter(d => d > 1 && d <= step.current + 1)
    const distance = stops.length ? Math.max(...stops) : step.current * .85
    box.scrollBy({ left: direction * distance })
  }
  return (
    <div className={className}>
      <div className="table-nav" ref={navigation} hidden>
        <span>Scroll columns</span>
        <div aria-hidden><span ref={thumb} /></div>
        <button type="button" ref={previous} aria-label="Scroll columns left" onClick={() => move(-1)}><Icon name="left" /></button>
        <button type="button" ref={next} aria-label="Scroll columns right" onClick={() => move(1)}><Icon name="right" /></button>
      </div>
      <div ref={viewport} inert={busy} aria-busy={busy} className="table-scroll">
        {children}
      </div>
    </div>
  )
}
