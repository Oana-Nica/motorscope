import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from './Icon.tsx'

/** Each completed action gets its own lifetime, including repeated actions with the same text. */
export function Notice({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const timeout = setTimeout(() => setVisible(false), 4000)
    return () => clearTimeout(timeout)
  }, [])
  if (!visible) return null
  return <span className="notice" role="status"><Icon name="check" />{children}</span>
}
