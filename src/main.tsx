import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LoadingScreen, LoadFailure } from './app/LoadingScreen.tsx'
import { SignIn } from './app/SignIn.tsx'
import { AuthProvider } from './auth/auth.tsx'
import { restoreSession } from './auth/session.ts'
import './index.css'
import './motion.css'
import './effects.css'

const root = createRoot(document.getElementById('root')!)

async function start() {
  const session = await restoreSession()
  // Sign-in redirects to a fresh document. Only authenticated visits need the router and data cache.
  const Screen = session.user ? (await import('./app/Dashboard.tsx')).Dashboard : SignIn
  root.render(
    <StrictMode>
      <AuthProvider initial={session}><Screen /></AuthProvider>
    </StrictMode>,
  )
}

// Fast local session reads should finish without flashing a loading screen.
const pending = setTimeout(() => {
  root.render(<LoadingScreen message={location.pathname === '/callback' ? 'Completing sign-in…' : 'Opening dashboard…'} />)
}, 150)
start().catch(() => root.render(<LoadFailure />)).finally(() => clearTimeout(pending))
