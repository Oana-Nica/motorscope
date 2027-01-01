import type { ReactNode } from 'react'
import { ApiError } from '../api/client.ts'

export function Forbidden({ message }: { message: string }) {
  return (
    <div role="alert" className="panel p-6">
      <h1 className="text-lg font-semibold">You do not have access</h1>
      <p className="mt-1 text-sm text-muted">{message}. Ask an administrator if you need it.</p>
    </div>
  )
}

/** The same loading, forbidden and failed states everywhere, with a retry where it can help. */
export function QueryState({ error, onRetry, loading }: { error: Error | null; onRetry: () => void; loading: ReactNode }) {
  if (!error) return (
    <div role="status" className="skeleton">
      <span className="sr-only">{loading}</span>
      <div aria-hidden><i /><i /><i /></div>
    </div>
  )
  if (error instanceof ApiError && error.status === 403) return <Forbidden message={error.message} />
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 py-4 text-sm">
      <span>{error instanceof TypeError ? 'The service cannot be reached.' : `${error.message}.`}</span>
      {!(error instanceof ApiError && error.status < 500) && <button className="btn" onClick={onRetry}>Try again</button>}
    </div>
  )
}
