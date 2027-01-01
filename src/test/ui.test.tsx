import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ApiError, createApi } from '../api/client.ts'
import { Allowed, AuthContext } from '../auth/auth.tsx'
import { safeReturnPath } from '../auth/session.ts'
import { PredictionDetails } from '../features/maintenance/PredictionPanel.tsx'
import { QueryState } from '../ui/QueryState.tsx'
import { ReadingValue } from '../ui/ReadingValue.tsx'
import type { Role } from '../../shared/contracts.ts'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const reading = (value: number | null, timestamp = 100_000) => ({ value, timestamp, sequence: 1 })

test('AT-05 zero, missing and stale look different', () => {
  const { rerender } = render(<ReadingValue metric="speed" reading={reading(0)} now={100_000} />)
  expect(screen.getByText('0 RPM')).toBeInTheDocument()
  rerender(<ReadingValue metric="vibration" reading={reading(null)} now={100_000} />)
  expect(screen.getByText('N/A')).toBeInTheDocument()
  rerender(<ReadingValue metric="power" reading={reading(4.2)} now={121_000} />)
  expect(screen.getByText(/4\.2 kW/)).toBeInTheDocument()
  expect(screen.getByText(/Stale since/)).toBeInTheDocument()
})
test('freshness limits differ by metric', () => {
  render(<ReadingValue metric="power" reading={reading(4.2)} now={115_000} />)
  expect(screen.queryByText(/Stale/)).not.toBeInTheDocument()
})

const allowed = (role: Role) => render(
  <AuthContext value={{ user: { token: 't', name: 'n', role, sites: [] }, signIn() {}, signOut() {}, expire() {} }}>
    <Allowed to="predictions:view" fallback="no access">insights</Allowed>
  </AuthContext>,
)
test('AT-08 maintenance insights need the right role', () => {
  allowed('operator')
  expect(screen.getByText('no access')).toBeInTheDocument()
  allowed('engineer')
  expect(screen.getByText('insights')).toBeInTheDocument()
})
test('AT-08 a 403 shows the forbidden state without a retry', () => {
  render(<QueryState error={new ApiError(403, 'Your account does not cover this site')} onRetry={() => {}} loading="" />)
  expect(screen.getByText('You do not have access')).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
test('AT-10 a server failure can be retried', async () => {
  const retry = vi.fn()
  render(<QueryState error={new ApiError(503, 'The service is unavailable')} onRetry={retry} loading="" />)
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(retry).toHaveBeenCalledOnce()
})
test('AT-09 a missing prediction is shown as unavailable', () => {
  render(<PredictionDetails prediction={null} />)
  expect(screen.getByText(/Unavailable/)).toBeInTheDocument()
})
test('AT-01 an invalid REST payload is a handled error, and 401 ends the session', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const expire = vi.fn()
  const api = createApi('t', expire)
  vi.stubGlobal('fetch', async () => new Response('{"items":"wrong"}'))
  await expect(api.listEquipment({})).rejects.toThrow('unexpected format')
  expect(expire).not.toHaveBeenCalled()
  vi.stubGlobal('fetch', async () => new Response('{"error":"Sign in required"}', { status: 401 }))
  await expect(api.listEquipment({})).rejects.toThrow('Sign in required')
  expect(expire).toHaveBeenCalledOnce()
})
test('sign-in only returns to a path on this site', () => {
  expect(safeReturnPath('/equipment/5?range=6h')).toBe('/equipment/5?range=6h')
  for (const bad of ['https://evil.test', '//evil.test', '/\\evil.test', undefined]) expect(safeReturnPath(bad)).toBe('/')
})

test('compact readings flag threshold crossings only while fresh', () => {
  const cell = (value: number, now = 100_000) =>
    <ReadingValue compact metric="vibration" reading={reading(value)} now={now} />
  const { rerender } = render(cell(7))
  expect(screen.getByTitle('Warning')).toHaveTextContent('7.0')
  rerender(cell(11))
  expect(screen.getByTitle('Critical')).toHaveTextContent('11.0')
  rerender(cell(11, 111_000))
  expect(screen.queryByTitle('Critical')).toBeNull()
  expect(screen.getByRole('img', { name: /Stale since/ })).toBeInTheDocument()
})

test('sorting a numeric column defaults to descending and supports keyboard reversal', async () => {
  const { SortHeading, useTableOrder } = await import('../ui/TableTools.tsx')
  function Grid() {
    const { sorted, heading } = useTableOrder([4, 10, 2], { sort: 'name', dir: 'asc' }, {
      name: n => String(n), value: n => n,
    })
    return (
      <table>
        <thead><tr><SortHeading field="value" numeric {...heading}>Temperature</SortHeading></tr></thead>
        <tbody>{sorted.map(v => <tr key={v}><td>{v}</td></tr>)}</tbody>
      </table>
    )
  }
  const user = userEvent.setup()
  render(<Grid />)
  await user.click(screen.getByRole('button', { name: 'Temperature' }))
  expect(screen.getByRole('columnheader')).toHaveAttribute('aria-sort', 'descending')
  expect(screen.getAllByRole('cell').map(c => c.textContent)).toEqual(['10', '4', '2'])
  await user.keyboard('{Enter}')
  expect(screen.getByRole('columnheader')).toHaveAttribute('aria-sort', 'ascending')
  expect(screen.getAllByRole('cell').map(c => c.textContent)).toEqual(['2', '4', '10'])
})
