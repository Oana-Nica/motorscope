import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { NavLink, Outlet, useLocation, useNavigation } from 'react-router'
import { motionAllowed, trackPointer } from '../lib/motion.ts'
import { MotionToggle } from '../ui/MotionToggle.tsx'
import { Brand, Icon } from '../ui/Icon.tsx'
import { AlertBadge, AlertWatch } from '../features/alerts/AlertWatch.tsx'
import { Allowed, useAuth, useUser } from '../auth/auth.tsx'
import { RealtimeProvider, useConnection } from '../realtime/RealtimeProvider.tsx'
import { DemoMenu } from './DemoMenu.tsx'
import { SignIn } from './SignIn.tsx'

export function Shell() {
  const { user } = useAuth()
  const client = useQueryClient()
  useEffect(() => {
    if (!user) client.clear()
  }, [client, user])
  const { pathname } = useLocation()
  const next = useNavigation().location
  const loading = !!next && next.pathname !== pathname
  const content = useRef<HTMLElement>(null)
  const previous = useRef(pathname)

  // Keep focus in filters and zoom controls while the URL search parameters change.
  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    window.scrollTo(0, 0)
    content.current?.focus({ preventScroll: true })
  }, [pathname])
  if (!user) return <SignIn />
  return (
    <RealtimeProvider key={user.token}>
      <a href="#workspace" className="skip-link">Skip to dashboard</a>
      <Header />
      {loading && <div className="route-progress" role="progressbar" aria-label="Loading page" />}
      <ConnectionBanner />
      <main key={pathname} ref={content} id="workspace" tabIndex={-1} aria-busy={loading} onPointerMove={trackPointer}
        className="route-view mx-auto max-w-7xl px-4 py-5">
        <Outlet />
      </main>
      <AlertWatch />
    </RealtimeProvider>
  )
}

function Header() {
  const { pathname } = useLocation()
  const user = useUser()
  const { signOut } = useAuth()
  const nav = useNavMarker(pathname)
  const link = ({ isActive }: { isActive: boolean }) => isActive ? 'nav-active' : ''
  return (
    <header className="topbar">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
        <Brand />
        <nav ref={nav} aria-label="Main" className="flex gap-4">
          <i aria-hidden className="nav-marker" />
          <NavLink end to="/" className={pathname.startsWith('/equipment/') || pathname.startsWith('/compare/') ? 'nav-active' : link}><Icon name="motors" />Motors</NavLink>
          <NavLink to="/energy" className={link}><Icon name="energy" />Energy</NavLink>
          <NavLink to="/alerts" className={link}><Icon name="alerts" />Alerts<AlertBadge /></NavLink>
          <Allowed to="predictions:view"><NavLink to="/maintenance" className={link}><Icon name="maintenance" />Maintenance</NavLink></Allowed>
        </nav>
        <div className="session ml-auto flex flex-wrap items-center gap-3">
          <ConnectionStatus />
          <MotionToggle />
        </div>
        <div className="session session-actions flex flex-wrap items-center gap-3">
          <ThemePicker />
          <DemoMenu />
          <button className="btn" title={user.name} onClick={signOut}>Sign out ({user.role})</button>
        </div>
      </div>
    </header>
  )
}

/** Measures the active link, so one marker can slide between links and follow the wrapped phone layout. */
function useNavMarker(pathname: string) {
  const nav = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const host = nav.current
    if (!host) return
    const place = () => {
      const active = host.querySelector<HTMLElement>('.nav-active')
      if (!active) return
      host.style.setProperty('--nav-x', `${active.offsetLeft}px`)
      host.style.setProperty('--nav-y', `${active.offsetTop}px`)
      host.style.setProperty('--nav-w', `${active.offsetWidth}px`)
      host.style.setProperty('--nav-h', `${active.offsetHeight}px`)
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(host)
    return () => observer.disconnect()
  }, [pathname])
  return nav
}

function ConnectionStatus() {
  const state = useConnection()
  const [color, text] =
    state.kind === 'live' ? ['bg-good', 'Live']
    : state.kind === 'degraded' ? ['bg-warning', 'Degraded']
    : state.kind === 'syncing' ? ['bg-warning', 'Restoring data']
    : state.kind === 'reconnecting' ? ['bg-warning', 'Reconnecting']
    : ['bg-muted', 'Connecting']
  return <span role="status" data-connection={state.kind} className="live-status flex items-center gap-2 text-sm"><span aria-hidden className={`size-2.5 rounded-full ${color}`} />{text}</span>
}

function ConnectionBanner() {
  const state = useConnection()
  if (state.kind !== 'degraded' && state.kind !== 'reconnecting' && state.kind !== 'syncing') return null
  return (
    <div className="connection-banner" data-connection={state.kind} role={state.kind === 'degraded' ? 'alert' : 'status'}>
      <Icon name={state.kind === 'degraded' ? 'warning' : state.kind === 'syncing' ? 'pulse' : 'offline'} />
      {state.kind === 'reconnecting' ? (
        <>
          <span>Showing the last readings received. Reconnecting automatically (attempt {state.attempt}).</span>
          <i key={state.attempt} aria-hidden style={{ animationDuration: `${state.delayMs}ms` }} />
        </>
      ) : state.kind === 'degraded' ? (
        <span>Stream connected. Some data could not be restored. Retrying automatically.</span>
      ) : (
        <span>Stream connected. Refreshing readings and history.</span>
      )}
    </div>
  )
}

function ThemePicker() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? 'system')
  return (
    <select aria-label="Color theme" className="theme-picker" value={theme} onChange={event => {
      const next = event.target.value
      setTheme(next)
      try { localStorage.setItem('motorscope-theme', next) } catch { /* Storage is optional. */ }
      const root = document.documentElement
      const apply = () => { root.dataset.theme = next }
      const dark = next === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : next === 'dark'
      const unchanged = getComputedStyle(root).colorScheme === (dark ? 'dark' : 'light')
      if (unchanged || !document.startViewTransition || !motionAllowed()) {
        apply()
        return
      }
      const rect = event.currentTarget.getBoundingClientRect()
      root.style.setProperty('--theme-origin', `${rect.left + rect.width / 2}px ${rect.top + rect.height / 2}px`)
      document.startViewTransition(apply)
    }}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  )
}
