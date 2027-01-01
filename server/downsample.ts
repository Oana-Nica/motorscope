type Sample = number | null

/** Two points are drawn per bucket, so 100,000 samples at 800 points gives 250 per bucket. */
export const bucketSize = (samples: number, maxPoints: number) =>
  samples <= maxPoints ? 1 : Math.ceil(samples / (maxPoints / 2))

/**
 * Keeps the lowest and highest sample of every bucket, in the order they
 * happened, so a one-second spike survives. An average would hide it.
 * A bucket without any value becomes a gap.
 */
export function minMax(values: Sample[], size: number): Sample[] {
  if (size === 1) return values
  const out: Sample[] = []
  for (let start = 0; start < values.length; start += size) {
    let low = -1
    let high = -1
    for (let i = start; i < Math.min(start + size, values.length); i++) {
      const v = values[i]
      if (v == null) continue
      if (low < 0 || v < values[low]!) low = i
      if (high < 0 || v > values[high]!) high = i
    }
    if (low < 0) out.push(null, null)
    else out.push(values[Math.min(low, high)]!, values[Math.max(low, high)]!)
  }
  return out
}

/** Sample offsets matching `minMax`: the start and the middle of each bucket. */
export function bucketOffsets(samples: number, size: number): number[] {
  if (size === 1) return Array.from({ length: samples }, (_, i) => i)
  const out: number[] = []
  for (let start = 0; start < samples; start += size) {
    out.push(start, Math.min(start + Math.floor(size / 2), samples - 1))
  }
  return out
}
