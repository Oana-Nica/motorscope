import { UserManager, WebStorageStateStore, type User as OidcUser } from 'oidc-client-ts'
import { z } from 'zod'
import { roleSchema } from '../../shared/contracts.ts'

/** Authorization Code flow with PKCE. A real provider needs only these two settings. */
export const manager = new UserManager({
  authority: import.meta.env.VITE_OIDC_AUTHORITY ?? `${location.origin}/oidc`,
  client_id: import.meta.env.VITE_OIDC_CLIENT_ID ?? 'equipment-monitor',
  redirect_uri: `${location.origin}/callback`,
  scope: 'openid profile',
  automaticSilentRenew: false,
  // Per tab, and gone when the tab closes.
  userStore: new WebStorageStateStore({ store: sessionStorage }),
})

const profileSchema = z.object({ name: z.string(), role: roleSchema, sites: z.array(z.string()) })
export type User = z.infer<typeof profileSchema> & { token: string }
export interface Session { user: User | null; notice?: string }

function toUser(user: OidcUser | null): User | null {
  if (!user || user.expired) return null
  const profile = profileSchema.safeParse(user.profile)
  return profile.success ? { ...profile.data, token: user.access_token } : null
}

/** Only a path on this site: never follow a full URL carried through sign-in. */
export const safeReturnPath = (value: unknown) =>
  typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : '/'

/** Runs once before React renders, because an authorization code works only once. */
export async function restoreSession(): Promise<Session> {
  if (location.pathname !== '/callback') return { user: toUser(await manager.getUser()) }
  try {
    const user = await manager.signinCallback()
    history.replaceState(null, '', safeReturnPath(user?.state))
    return { user: toUser(user ?? null) }
  } catch {
    history.replaceState(null, '', '/')
    return { user: null, notice: 'Sign-in did not complete. Please try again.' }
  }
}
