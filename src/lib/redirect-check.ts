/* ── Redirect check (pure logic) ───────────────────────────────────────────
 * Behind GET /api/redirect-check: the input (a domain, or any page address) is normalized,
 * the four start URLs (http/https x bare/www, each with the same path) are walked hop by hop,
 * and every hop is recorded.
 * No network here: the route hands in the real fetch + DNS check, the tests fake them.
 * Raw facts only; SGM writes the words.
 * ─────────────────────────────────────────────────────────────────────── */

export type RedirectError =
  | 'dns'
  | 'tls'
  | 'timeout'
  | 'refused'
  | 'reset'
  | 'blocked'
  | 'loop'
  | 'too-many'
  | 'bad-location'
  | 'other'

export interface RedirectHop {
  url: string
  status: number | null
  location: string | null
  ms: number
  error?: RedirectError
}

export interface RedirectStart {
  start: string
  hops: RedirectHop[]
  finalUrl: string | null
  finalStatus: number | null
  redirects: number
  error: RedirectError | null
  errorDetail?: string
}

export interface RedirectCheckResult {
  input: string
  bare: string
  www: string
  /** Path + query from the input, '/' for a bare domain. The same on all four starts. */
  path: string
  checkedAt: string
  starts: RedirectStart[]
}

export const MAX_HOPS = 10
export const MAX_HOST_LENGTH = 253
export const MAX_PATH_LENGTH = 1000

/**
 * The host and path out of whatever was typed: host lowercase, no scheme/port/trailing dot;
 * path = pathname + query ('/' for a bare domain), no #fragment. Null = not usable.
 */
export function normalizeDomainInput(input: string): { bare: string; www: string; path: string } | null {
  let s = (input ?? '').trim()
  if (!s) return null
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
  let host: string
  let path: string
  try {
    const u = new URL(`http://${s}`)
    host = u.hostname
    path = `${u.pathname || '/'}${u.search}`
  } catch {
    return null
  }
  if (path.length > MAX_PATH_LENGTH) return null
  host = host.toLowerCase().replace(/\.+$/, '')
  if (!host.includes('.') || host.length > MAX_HOST_LENGTH) return null
  if (!/^[a-z0-9._-]+$/.test(host)) return null
  const bare = host.replace(/^www\./, '')
  if (!bare.includes('.')) return null
  return { bare, www: `www.${bare}`, path }
}

/** The four starting URLs, always in this order. path starts with '/'. */
export function startUrls(bare: string, www: string, path = '/'): string[] {
  return [`http://${bare}${path}`, `http://${www}${path}`, `https://${bare}${path}`, `https://${www}${path}`]
}

/* ── Error mapping ──────────────────────────────────────────────────────── */

interface ErrLike {
  code?: unknown
  name?: unknown
  message?: unknown
  cause?: unknown
}

/** Walk err, err.cause, err.cause.cause ... collecting every code and name. */
function chain(err: unknown): ErrLike[] {
  const out: ErrLike[] = []
  let cur: unknown = err
  for (let i = 0; i < 6 && cur && typeof cur === 'object'; i++) {
    out.push(cur as ErrLike)
    cur = (cur as ErrLike).cause
  }
  return out
}

function mapCode(code: string): RedirectError | null {
  if (['ENOTFOUND', 'EAI_AGAIN', 'ENODATA'].includes(code)) return 'dns'
  if (
    /^(CERT_|ERR_TLS_|ERR_SSL|UNABLE_TO_VERIFY|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN)/.test(code)
  )
    return 'tls'
  if (code === 'ECONNREFUSED') return 'refused'
  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET') return 'reset'
  if (['UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'ETIMEDOUT'].includes(code)) return 'timeout'
  return null
}

/** A thrown fetch error as the enum plus the raw code (or name/message when there is no code). */
export function mapFetchError(err: unknown): { error: RedirectError; detail?: string } {
  const links = chain(err)
  for (const l of links) {
    if (typeof l.code === 'string') {
      const m = mapCode(l.code)
      if (m) return { error: m, detail: l.code }
    }
  }
  for (const l of links) {
    if (l.name === 'AbortError' || l.name === 'TimeoutError') return { error: 'timeout', detail: String(l.name) }
  }
  const code = links.map((l) => l.code).find((c): c is string => typeof c === 'string')
  const first = links[0]
  const detail = code ?? (typeof first?.message === 'string' ? first.message : undefined)
  return { error: 'other', detail }
}

/* ── The hop loop ───────────────────────────────────────────────────────── */

export interface HopDeps {
  /** One GET with redirect: 'manual', body cancelled. Throws on network errors. */
  fetchHop(url: string): Promise<{ status: number; location: string | null }>
  checkHost(hostname: string): Promise<'ok' | 'blocked' | 'nxdomain'>
  now(): number
}

/**
 * Walk one start URL. Every request made is a hop, in order. A hop that fails carries its
 * error; for 'loop' and 'blocked' the offending URL is added as a last hop that was never
 * requested (status null, ms 0). 'too-many' and 'bad-location' sit on the last real hop.
 */
export async function followStart(start: string, deps: HopDeps): Promise<RedirectStart> {
  const hops: RedirectHop[] = []
  const seen = new Set<string>()
  let redirects = 0
  let current = start

  const fail = (error: RedirectError, errorDetail?: string): RedirectStart => ({
    start,
    hops,
    finalUrl: null,
    finalStatus: null,
    redirects,
    error,
    ...(errorDetail ? { errorDetail } : {}),
  })
  const unrequested = (url: string, error: RedirectError) =>
    hops.push({ url, status: null, location: null, ms: 0, error })

  for (;;) {
    if (seen.has(current)) {
      unrequested(current, 'loop')
      return fail('loop')
    }
    seen.add(current)

    const host = new URL(current).hostname
    const verdict = await deps.checkHost(host)
    if (verdict === 'blocked') {
      unrequested(current, 'blocked')
      return fail('blocked')
    }
    if (verdict === 'nxdomain') {
      unrequested(current, 'dns')
      return fail('dns', 'ENOTFOUND')
    }

    const t0 = deps.now()
    let res: { status: number; location: string | null }
    try {
      res = await deps.fetchHop(current)
    } catch (err) {
      const { error, detail } = mapFetchError(err)
      hops.push({ url: current, status: null, location: null, ms: deps.now() - t0, error })
      return fail(error, detail)
    }
    const hop: RedirectHop = { url: current, status: res.status, location: res.location, ms: deps.now() - t0 }
    hops.push(hop)

    const isRedirect = res.status >= 300 && res.status < 400 && !!res.location
    if (!isRedirect) {
      return { start, hops, finalUrl: current, finalStatus: res.status, redirects, error: null }
    }

    let next: URL
    try {
      next = new URL(res.location!, current)
    } catch {
      hop.error = 'bad-location'
      return fail('bad-location', res.location!)
    }
    if (next.protocol !== 'http:' && next.protocol !== 'https:') {
      hop.error = 'bad-location'
      return fail('bad-location', res.location!)
    }
    if (hops.length >= MAX_HOPS) {
      hop.error = 'too-many'
      return fail('too-many')
    }
    redirects++
    current = next.toString()
  }
}

export async function checkRedirects(
  input: string,
  norm: { bare: string; www: string; path?: string },
  deps: HopDeps,
): Promise<RedirectCheckResult> {
  const path = norm.path || '/'
  const starts = await Promise.all(startUrls(norm.bare, norm.www, path).map((u) => followStart(u, deps)))
  return { input, bare: norm.bare, www: norm.www, path, checkedAt: new Date().toISOString(), starts }
}
