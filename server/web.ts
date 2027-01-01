import { readFileSync, readdirSync } from 'node:fs'
import type { ServerResponse } from 'node:http'

/** Only expose Vite's built entry point and hashed client assets. */
export function loadWeb() {
  const root = new URL('../dist/', import.meta.url)
  const index = readFileSync(new URL('index.html', root))
  const assets = new Map<string, { body: Buffer; type: string }>()
  for (const name of readdirSync(new URL('assets/', root))) {
    if (!/^[a-zA-Z0-9_-]+\.(js|css)$/.test(name)) continue
    const type = name.endsWith('.js') ? 'text/javascript' : 'text/css'
    assets.set('/assets/' + name, { body: readFileSync(new URL('assets/' + name, root)), type })
  }
  return (path: string, res: ServerResponse) => {
    const file = assets.get(path)
    if (file) return res.writeHead(200, {
      'content-type': file.type, 'cache-control': 'public, max-age=31536000, immutable',
    }).end(file.body)
    if (path.startsWith('/assets/') || path.includes('.')) return res.writeHead(404).end()
    return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }).end(index)
  }
}
