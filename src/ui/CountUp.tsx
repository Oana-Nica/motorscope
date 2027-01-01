import { useLayoutEffect, useRef } from 'react'
import { motionAllowed } from '../lib/motion.ts'

const DURATION = 750
const whole = (n: number) => Math.round(n).toLocaleString('en-US')

/**
 * Counts from the previous value to the new one. Frames write to the DOM directly,
 * so an animated total never re-renders the page around it.
 */
export function CountUp({ value, format = whole }: { value: number; format?: (value: number) => string }) {
  const node = useRef<HTMLSpanElement>(null)
  const shown = useRef(0)
  const text = useRef(format)
  useLayoutEffect(() => {
    text.current = format
  })
  useLayoutEffect(() => {
    const from = shown.current
    const write = (next: number) => {
      shown.current = next
      if (node.current) node.current.textContent = text.current(next)
    }
    if (from === value || !motionAllowed()) return write(value)
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, now - start) / DURATION)
      write(progress === 1 ? value : from + (value - from) * (1 - (1 - progress) ** 3))
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    write(from)
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span ref={node}>{format(value)}</span>
}
