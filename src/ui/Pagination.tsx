import { Icon } from './Icon.tsx'

/** Both API-backed and in-memory tables use one-based pages. */
export function Pagination({ page, total, pageSize, busy, onChange }: {
  page: number; total: number; pageSize: number; busy?: boolean; onChange: (page: number) => void
}) {
  const pages = Math.ceil(total / pageSize)
  if (pages < 2) return null

  return (
    <nav className="pagination" aria-label="Pages">
      <span className="page-count" aria-live="polite">
        {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
      </span>
      <button className="btn" aria-label="Previous" disabled={busy || page <= 1} onClick={() => onChange(page - 1)}>
        <Icon name="left" size={16} /><span>Previous</span>
      </button>
      <label className="page-picker">
        <span aria-hidden>Page {page} of {pages}</span>
        <Icon name="right" size={14} />
        <select aria-label="Go to page" disabled={busy} value={page} onChange={e => onChange(Number(e.target.value))}>
          {Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>Page {i + 1}</option>)}
        </select>
      </label>
      <button className="btn" aria-label="Next" disabled={busy || page >= pages} onClick={() => onChange(page + 1)}>
        <span>Next</span><Icon name="right" size={16} />
      </button>
    </nav>
  )
}
