import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { can, type Permission } from '../../shared/permissions.ts'
import { manager, type Session, type User } from './session.ts'

interface AuthValue extends Session {
  signIn: () => void
  signOut: () => void
  expire: () => void
}
export const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ initial, children }: { initial: Session; children: ReactNode }) {
  const [session, setSession] = useState(initial)
  const end = useCallback((notice?: string) => {
    void manager.removeUser()
    setSession({ user: null, notice })
  }, [])
  const expire = useCallback(() => end('Your session has expired. Sign in to continue where you were.'), [end])

  useEffect(() => {
    manager.events.addAccessTokenExpired(expire)
    return () => manager.events.removeAccessTokenExpired(expire)
  }, [expire])

  const value = useMemo(() => ({
    ...session,
    signIn: () => {
      manager.signinRedirect({ state: location.pathname + location.search })
        .catch(() => setSession({ user: null, notice: 'The sign-in service is unavailable. Please try again.' }))
    },
    signOut: () => end(),
    expire,
  }), [session, end, expire])
  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth needs an AuthProvider')
  return value
}
export function useUser(): User {
  const { user } = useAuth()
  if (!user) throw new Error('useUser needs a signed-in user')
  return user
}
/** Hides what the user cannot do. The server enforces the same matrix. */
export function Allowed({ to, children, fallback = null }: { to: Permission; children: ReactNode; fallback?: ReactNode }) {
  return can(useUser().role, to) ? children : fallback
}
