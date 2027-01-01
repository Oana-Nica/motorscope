import { createHash, randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { roleSchema, type Role } from '../shared/contracts.ts'
import { rolePage } from './rolePage.ts'
import { SITES as SITE_LIST } from './simulator.ts'

const SITES = SITE_LIST.map((s) => s.name)

/**
 * A local stand-in for an identity provider: OpenID Connect discovery and the
 * Authorization Code flow with PKCE. There are no passwords, and the ID token is
 * unsigned, so this is for demonstration only.
 */
export interface Principal { role: Role; sites: string[]; outageUntil?: number }
const TOKEN_SECONDS = 30 * 60
const CLIENT_ID = 'equipment-monitor'

const PEOPLE: Record<Role, { name: string; sites: string[] }> = {
  operator: { name: 'Demo operator', sites: ['Eastfield wastewater works'] },
  engineer: { name: 'Demo engineer', sites: SITES },
  administrator: { name: 'Demo administrator', sites: SITES },
}

const codes = new Map<string, { role: Role; challenge: string; nonce?: string; redirectUri: string; expires: number }>()
const tokens = new Map<string, Principal & { expires: number }>()

setInterval(() => {
  const now = Date.now()
  for (const [id, code] of codes) if (code.expires <= now) codes.delete(id)
  for (const [id, token] of tokens) if (token.expires <= now) tokens.delete(id)
}, 60_000).unref()

export function authenticate(token: string | undefined): Principal | undefined {
  const found = token ? tokens.get(token) : undefined
  return found && found.expires > Date.now() ? found : undefined
}
export const revoke = (token: string) => tokens.delete(token)

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

export function handleOidc(req: IncomingMessage, res: ServerResponse, url: URL, body: string) {
  const origin = process.env.RENDER_EXTERNAL_URL ?? `http://${req.headers.host}`
  const json = (status: number, value: unknown) =>
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(value))
  const q = url.searchParams

  if (url.pathname === '/oidc/.well-known/openid-configuration') {
    return json(200, {
      issuer: `${origin}/oidc`,
      authorization_endpoint: `${origin}/oidc/authorize`,
      token_endpoint: `${origin}/oidc/token`,
      response_types_supported: ['code'],
      code_challenge_methods_supported: ['S256'],
    })
  }

  if (url.pathname === '/oidc/authorize') {
    const valid = q.get('client_id') === CLIENT_ID && q.get('redirect_uri') === `${origin}/callback`
      && q.get('response_type') === 'code' && q.get('code_challenge_method') === 'S256' && q.get('code_challenge')
    if (!valid) return json(400, { error: 'invalid_request' })

    const role = roleSchema.safeParse(q.get('role'))
    if (role.success) {
      const code = randomUUID()
      codes.set(code, {
        role: role.data, challenge: q.get('code_challenge')!, nonce: q.get('nonce') ?? undefined,
        redirectUri: q.get('redirect_uri')!, expires: Date.now() + 60_000,
      })
      const back = new URL(q.get('redirect_uri')!)
      back.searchParams.set('code', code)
      back.searchParams.set('state', q.get('state') ?? '')
      return res.writeHead(302, { location: back.href }).end()
    }
    const links = roleSchema.options.map((r) => {
      const next = new URLSearchParams(q)
      next.set('role', r)
      return `<a href="/oidc/authorize?${next.toString().replaceAll('&', '&amp;')}"><b>${PEOPLE[r].name}</b><small>${PEOPLE[r].sites.length === SITES.length ? 'All sites' : PEOPLE[r].sites.join(', ')}</small></a>`
    })
    return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(rolePage(links))
  }

  if (url.pathname === '/oidc/token' && req.method === 'POST') {
    const form = new URLSearchParams(body)
    const code = form.get('code') ?? ''
    const grant = codes.get(code)
    codes.delete(code) // single use, even when the check below fails
    const challenge = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url')
    if (!grant || grant.expires < Date.now() || grant.challenge !== challenge || grant.redirectUri !== form.get('redirect_uri')) {
      return json(400, { error: 'invalid_grant' })
    }
    const token = randomUUID()
    const person = PEOPLE[grant.role]
    const now = Math.floor(Date.now() / 1000)
    tokens.set(token, { role: grant.role, sites: person.sites, expires: (now + TOKEN_SECONDS) * 1000 })
    const claims = {
      iss: `${origin}/oidc`, aud: CLIENT_ID, sub: grant.role, iat: now, exp: now + TOKEN_SECONDS,
      nonce: grant.nonce, name: person.name, role: grant.role, sites: person.sites,
    }
    return json(200, {
      access_token: token, token_type: 'Bearer', expires_in: TOKEN_SECONDS, scope: 'openid profile',
      id_token: `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url(claims)}.`,
    })
  }
  json(404, { error: 'not_found' })
}
