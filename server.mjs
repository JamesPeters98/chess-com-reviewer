import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.txt': 'text/plain' }

const cache = new Map()
let busy = false
export async function archives(req, res) {
  const path = req.url.slice(4)
  if (!/^\/player\/[a-zA-Z0-9_-]{2,32}\/games\/(archives|\d{4}\/(0[1-9]|1[0-2]))$/.test(path) || req.method !== 'GET') {
    return res.writeHead(404).end()
  }
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'private, max-age=120')
  const hit = cache.get(path)
  if (hit && hit.expires > Date.now()) return res.end(hit.data)
  // Chess.com requests serial access. Restrict this endpoint to two public archive routes.
  if (busy) return res.writeHead(429, { 'Retry-After': 2 }).end('{}')
  busy = true
  try {
    const response = await fetch('https://api.chess.com/pub' + path, {
      headers: { 'User-Agent': 'Aftermove/1.0 (+https://github.com/JamesPeters98/chess-com-reviewer)', Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
      redirect: 'error',
    })
    if (!response.ok) return res.writeHead(response.status).end('{}')
    const json = await response.json()
    const data = JSON.stringify(json.archives ? { archives: json.archives } : {
      games: json.games.filter(g => g.rules === 'chess' && g.pgn).map(({ pgn, end_time, white, black, time_control }) =>
        ({ pgn, end_time, white, black, time_control, rules: 'chess' })),
    })
    if (cache.size >= 12) cache.delete(cache.keys().next().value)
    if (data.length < 3000000) cache.set(path, { expires: Date.now() + 120000, data })
    res.end(data)
  } catch {
    res.writeHead(502).end('{}')
  } finally {
    busy = false
  }
}

async function handle(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.chess.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
  if (req.url === '/health') return res.end('OK')
  if (req.url.startsWith('/api/')) return archives(req, res)
  const path = new URL(req.url, 'http://localhost').pathname
  const file = resolve('dist', '.' + (path === '/' ? '/index.html' : path))
  if (!file.startsWith(resolve('dist') + '/') || !['HEAD', 'GET'].includes(req.method)) return res.writeHead(404).end()
  const info = await stat(file).catch(() => null)
  // A versioned asset can be briefly unavailable while a new build rolls out.
  if (!info?.isFile()) return res.writeHead(404, { 'Cache-Control': 'no-store' }).end()
  res.writeHead(200, {
    'Content-Type': types[extname(file)] || 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).on('error', () => res.destroy()).pipe(res)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer((req, res) => handle(req, res).catch(() => res.destroy())).listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0')
}
