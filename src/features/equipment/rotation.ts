import type { Latest } from '../../../shared/contracts.ts'
import { freshness } from '../../ui/ReadingValue.tsx'

// Rotation is a qualitative cue only. Never suggest motion from an old sample.
export function isRotating(latest: Latest, now: number, live: boolean) {
  const speed = latest.readings.speed
  return live && latest.status !== 'offline' && latest.status !== 'stopped'
    && freshness(speed, 'speed', now) === 'fresh' && (speed.value ?? 0) > 0
}
