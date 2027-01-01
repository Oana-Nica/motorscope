export function SeriesKey({ index, label, side, highlight, onHighlight }: {
  index: number; label: string; side?: string
  highlight?: number; onHighlight: (index?: number) => void
}) {
  const active = highlight === index
  return (
    <button type="button" className="series-key" data-axis={side} aria-pressed={active}
      aria-label={`Highlight ${label}${side ? ', ' + side + ' axis' : ''}`} title="Toggle line emphasis"
      onClick={() => onHighlight(active ? undefined : index)}>
      <span aria-hidden className="w-6 shrink-0 border-t-2"
        style={{ borderColor: `var(--series-${index + 1})`, borderStyle: index ? 'dashed' : 'solid' }} />
      {label}
      {side && <span className="ml-auto text-xs text-muted">{side}</span>}
    </button>
  )
}
