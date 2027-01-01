import { useState, type ReactNode } from 'react'
import { Icon } from './Icon.tsx'

export type Order = { sort: string; dir: 'asc' | 'desc' }

export function SortHeading({ field, order, onOrder, numeric, children }: {
  field: string; order: Order; onOrder: (next: Order) => void; numeric?: boolean; children: ReactNode
}) {
  const active = order.sort === field
  const dir = active ? order.dir === 'desc' ? 'asc' : 'desc' : numeric ? 'desc' : 'asc'
  return (
    <th scope="col" className={numeric ? 'num' : ''} aria-sort={active ? order.dir === 'asc' ? 'ascending' : 'descending' : undefined}>
      <button className="sort-heading" onClick={() => onOrder({ sort: field, dir })}>
        {children}<Icon size={15} name={active ? 'asc' : 'sort'} />
      </button>
    </th>
  )
}

/** Only for tables where the API returns the entire result. */
export function useTableOrder<T>(rows: T[], initial: Order, fields: Record<string, (row: T) => number | string>) {
  const [order, onOrder] = useState(initial)
  const value = fields[order.sort]!
  const sorted = [...rows].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    return (order.dir === 'desc' ? -1 : 1) * (x < y ? -1 : x > y ? 1 : 0)
  })
  return { sorted, heading: { order, onOrder } }
}

export function MeasureBar({ value, max, children }: { value: number; max: number; children: ReactNode }) {
  return (
    <span className="measure-bar">
      <span aria-hidden><i style={{ width: `${max > 0 ? Math.min(100, value / max * 100) : 0}%` }} /></span>
      <strong>{children}</strong>
    </span>
  )
}
