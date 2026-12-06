/* ── Sitemap crawl (pure logic) ────────────────────────────────────────────
 * Behind GET /api/sitemap-crawl: robots.txt (RFC 9309), URL normalizing, HTML readers
 * and a polite BFS crawl loop. No network and no clock of its own: the route hands in the
 * real safeFetch, the tests hand in fake pages and a fake clock. Raw facts only.
 * Imports only TYPES from fetch-guard (that file is server-only).
 * ─────────────────────────────────────────────────────────────────────── */

import type { FetchResult } from './fetch-guard'

export type SkipReason =
  | 'robots'
  | 'noindex'
  | 'canonical'
  | 'redirect'
  | 'offsite-redirect'
  | 'status'
  | 'not-html'
  | 'error'

export interface SitemapCrawlResult {
  startUrl: string
  origin: string
  checkedAt: string
  pagesRead: number
  stoppedBy: 'done' | 'page-limit' | 'time-limit'
  included: { url: string; title: string | null }[]
  skipped: { url: string; reason: SkipReason; detail?: string }[]
  skippedTotal: number
  filesSkipped: number
  robots: { status: number | null; crawlDelay: number | null; sitemaps: string[] }
}

export const UA_TOKEN = 'sitecheck'
export const MAX_PAGE_READS = 200
export const TIME_BUDGET_MS = 85_000
export const MAX_SKIPPED_LISTED = 500
export const PAGE_MAX_BYTES = 1_500_000
export const ROBOTS_MAX_BYTES = 500_000
export const DEFAULT_CONCURRENCY = 2
/** At least this long between two page starts (at most 4 a second). Bot shields such as Vercel's
 * DDoS Mitigation challenge fast bursts from one address and then challenge the site's real
 * visitors too, so the crawl stays slower than a person clicking around (2026-12-05). */
export const MIN_GAP_MS = 250

/* ── URLs ───────────────────────────────────────────────────────────────── */

/** What a visitor typed as a full URL (https:// added when missing). Null = not a web address. */
export function normalizeSiteUrl(input: string): string | null {
  let s = (input ?? '').trim()
  if (!s) return null
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname.includes('.')) return null
    return u.toString()
  } catch {
    return null
  }
}

const TRACKING = /^(utm_[^=]*|gclid|fbclid|msclkid|mc_cid|mc_eid|_ga)$/i

const FILE_EXT = new Set(
  (
    'pdf jpg jpeg png gif webp avif svg ico css js mjs json xml txt zip gz mp4 mov webm mp3 wav ' +
    'woff woff2 ttf eot doc docx xls xlsx ppt pptx csv'
  ).split(' '),
)

/** True when the URL's path ends in a file extension that is not a page. */
export function isFileUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname
    const m = /\.([a-z0-9]+)$/i.exec(path.split('/').pop() ?? '')
    return !!m && FILE_EXT.has(m[1].toLowerCase())
  } catch {
    return false
  }
}

/**
 * One URL in its crawl form: no #hash, lowercase scheme + host, no default port, path case and
 * query kept, tracking params removed. Null for non-http(s) (mailto:, tel:, javascript:, data: ...).
 */
export function normalizeUrl(href: string, base?: string): string | null {
  const raw = (href ?? '').trim()
  if (!raw) return null
  let u: URL
  try {
    u = new URL(raw, base)
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  u.hash = ''
  if (u.search) {
    const kept = u.search
      .slice(1)
      .split('&')
      .filter((p) => p && !TRACKING.test(decodeSafe(p.split('=')[0])))
    u.search = kept.length ? `?${kept.join('&')}` : ''
  }
  return u.toString()
}

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

const pathAndQuery = (url: string): string => {
  const u = new URL(url)
  return u.pathname + u.search
}

/* ── robots.txt (RFC 9309) ──────────────────────────────────────────────── */

export interface RobotsRule {
  allow: boolean
  pattern: string
}
export interface RobotsGroup {
  agents: string[]
  rules: RobotsRule[]
  crawlDelay: number | null
}
export interface ParsedRobots {
  groups: RobotsGroup[]
  sitemaps: string[]
}
export interface RobotsPolicy {
  rules: RobotsRule[]
  crawlDelay: number | null
  sitemaps: string[]
}

export function parseRobots(text: string): ParsedRobots {
  const groups: RobotsGroup[] = []
  const sitemaps: string[] = []
  let current: RobotsGroup | null = null
  let lastWasAgent = false
  for (const rawLine of text.replace(/^﻿/, '').split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) continue
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const key = line.slice(0, idx).trim().toLowerCase()
    const value = line.slice(idx + 1).trim()
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelay: null }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
      continue
    }
    if (key === 'sitemap') {
      if (value) sitemaps.push(value)
      continue
    }
    lastWasAgent = false
    if (!current) continue
    if (key === 'allow' || key === 'disallow') {
      current.rules.push({ allow: key === 'allow', pattern: value })
    } else if (key === 'crawl-delay') {
      const n = Number(value)
      if (Number.isFinite(n) && n >= 0 && current.crawlDelay === null) current.crawlDelay = n
    }
  }
  return { groups, sitemaps }
}

/** Our group (the one naming SiteCheck, else `*`, else nothing). Groups with the same agent are merged. */
export function policyFor(parsed: ParsedRobots, token: string = UA_TOKEN): RobotsPolicy {
  const named = parsed.groups.filter((g) => g.agents.some((a) => a !== '*' && a.split('/')[0] === token))
  const star = parsed.groups.filter((g) => g.agents.includes('*'))
  const chosen = named.length ? named : star
  return {
    rules: chosen.flatMap((g) => g.rules),
    crawlDelay: chosen.map((g) => g.crawlDelay).find((d) => d !== null) ?? null,
    sitemaps: parsed.sitemaps,
  }
}

function patternRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith('$')
  const body = anchored ? pattern.slice(0, -1) : pattern
  const src = body
    .split('*')
    .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${src}${anchored ? '$' : ''}`)
}

/** Longest matching pattern wins; Allow wins a tie; an empty pattern matches nothing; no match = allowed. */
export function isAllowed(rules: RobotsRule[], pathWithQuery: string): boolean {
  let best: { len: number; allow: boolean } | null = null
  for (const r of rules) {
    if (!r.pattern) continue
    if (!patternRegex(r.pattern).test(pathWithQuery)) continue
    const len = r.pattern.length
    if (!best || len > best.len || (len === best.len && r.allow && !best.allow)) {
      best = { len, allow: r.allow }
    }
  }
  return best ? best.allow : true
}

/* ── HTML readers ───────────────────────────────────────────────────────── */

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
}

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      try {
        return String.fromCodePoint(code)
      } catch {
        return m
      }
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

/** HTML with comments, scripts and styles blanked so their text can't pose as tags. */
function clean(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, ' ')
}

function parseAttrs(inner: string): Record<string, string> {
  const out: Record<string, string> = {}
  const re = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g
  let m: RegExpExecArray | null
  while ((m = re.exec(inner))) {
    const name = m[1].toLowerCase()
    if (name in out) continue
    out[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '')
  }
  return out
}

function tagsOf(html: string, tag: string): Record<string, string>[] {
  const re = new RegExp(`<${tag}\\b([^>]*)>`, 'gi')
  const out: Record<string, string>[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) out.push(parseAttrs(m[1]))
  return out
}

/** The page's own address for resolving links: <base href> against the final URL, else the final URL. */
export function readBase(html: string, pageUrl: string): string {
  const href = tagsOf(clean(html), 'base').find((a) => a.href)?.href
  if (!href) return pageUrl
  try {
    return new URL(href, pageUrl).toString()
  } catch {
    return pageUrl
  }
}

export interface MetaRobots {
  noindex: boolean
  nofollow: boolean
}

function directives(content: string): MetaRobots {
  const words = content.toLowerCase().split(/[\s,]+/).filter(Boolean)
  const none = words.includes('none')
  return { noindex: none || words.includes('noindex'), nofollow: none || words.includes('nofollow') }
}

/** <meta name="robots|googlebot" content="..."> (all of them combined). */
export function readMetaRobots(html: string): MetaRobots {
  const out: MetaRobots = { noindex: false, nofollow: false }
  for (const a of tagsOf(clean(html), 'meta')) {
    const name = (a.name ?? '').toLowerCase()
    if (name !== 'robots' && name !== 'googlebot') continue
    const d = directives(a.content ?? '')
    out.noindex ||= d.noindex
    out.nofollow ||= d.nofollow
  }
  return out
}

/** X-Robots-Tag value(s): `noindex`, `none`, or prefixed with a bot name (`googlebot: noindex`). */
export function readXRobots(value: string | null): MetaRobots {
  const out: MetaRobots = { noindex: false, nofollow: false }
  if (!value) return out
  for (const piece of value.split(',')) {
    // "googlebot: noindex" -> drop the bot name; "unavailable_after: <date>" carries no directive we use.
    const m = /^\s*([a-z0-9_-]+)\s*:\s*(.*)$/i.exec(piece)
    const text = m && m[1].toLowerCase() !== 'unavailable_after' ? m[2] : piece
    const d = directives(text)
    out.noindex ||= d.noindex
    out.nofollow ||= d.nofollow
  }
  return out
}

/** First <link rel="canonical" href>, resolved against the base; else an HTTP Link header canonical. */
export function readCanonical(html: string, base: string, linkHeader?: string | null): string | null {
  for (const a of tagsOf(clean(html), 'link')) {
    const rel = (a.rel ?? '').toLowerCase().split(/\s+/)
    if (rel.includes('canonical') && a.href) return normalizeUrl(a.href, base)
  }
  if (linkHeader) {
    const re = /<([^>]*)>\s*((?:;\s*[^;,<]+)*)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(linkHeader))) {
      if (/;\s*rel\s*=\s*"?[^";,]*\bcanonical\b/i.test(m[2])) return normalizeUrl(m[1], base)
    }
  }
  return null
}

export function readTitle(html: string): string | null {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(clean(html))
  if (!m) return null
  const t = decodeEntities(m[1]).replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, 120) : null
}

/** Every <a href> as written (entities decoded), in page order. */
export function readLinks(html: string): string[] {
  return tagsOf(clean(html), 'a')
    .map((a) => a.href)
    .filter((h): h is string => !!h)
}

/* ── The crawl ──────────────────────────────────────────────────────────── */

export interface CrawlOptions {
  maxReads?: number
  timeBudgetMs?: number
  concurrency?: number
  /** Least time between two page starts. Default MIN_GAP_MS. */
  minGapMs?: number
  /** When the whole request began (the budget counts from here). Default: now() at crawl start. */
  startedAt?: number
  /** Extra check, e.g. the client hung up. */
  shouldAbort?: () => boolean
}

export interface CrawlDeps {
  fetchPage(url: string, maxBytes?: number): Promise<FetchResult | null>
  now(): number
  sleep(ms: number): Promise<void>
}

export interface CrawlStart {
  /** Normalized final URL of the start page (the page we already read). */
  startUrl: string
  origin: string
  /** The start page's result, so it is not fetched twice. */
  startPage: FetchResult
  robots: { status: number | null; crawlDelay: number | null; sitemaps: string[]; rules: RobotsRule[] }
}

export type Prepared = { ok: true; crawl: CrawlStart } | { ok: false; error: string }

export interface PrepareDeps {
  fetchPage(url: string, maxBytes?: number): Promise<FetchResult | null>
  /** True when the host is private/internal (checked before the first request). */
  isBlockedHost(hostname: string): Promise<boolean>
  /** pageErrorMessage from fetch-guard. */
  pageError(result: FetchResult | null, hostname: string): string | null
}

/** Read the start page, fix the crawl origin, read robots.txt. Anything that stops the crawl returns plain words. */
export async function prepareCrawl(input: string, deps: PrepareDeps): Promise<Prepared> {
  const normalized = normalizeSiteUrl(input)
  if (!normalized) return { ok: false, error: 'That doesn’t look like a web address. Try yoursite.com.' }
  const host = new URL(normalized).hostname
  if (await deps.isBlockedHost(host)) {
    return { ok: false, error: 'We can’t read internal or private addresses.' }
  }
  const page = await deps.fetchPage(normalized, PAGE_MAX_BYTES)
  const pageError = deps.pageError(page, host)
  if (!page || pageError) return { ok: false, error: pageError ?? `We couldn’t reach ${host}.` }

  const startUrl = normalizeUrl(page.finalUrl) ?? page.finalUrl
  const origin = new URL(startUrl).origin
  const originHost = new URL(origin).host

  const robotsRes = await deps.fetchPage(`${origin}/robots.txt`, ROBOTS_MAX_BYTES)
  if (!robotsRes || robotsRes.status >= 500) {
    return {
      ok: false,
      error:
        `robots.txt on ${originHost} didn’t answer${robotsRes ? ` (it returned ${robotsRes.status})` : ''}, ` +
        `so the crawl stopped. Search engines treat a robots.txt that fails like this as “don’t crawl”. ` +
        `Fix robots.txt and try again.`,
    }
  }
  let rules: RobotsRule[] = []
  let crawlDelay: number | null = null
  let sitemaps: string[] = []
  if (robotsRes.status >= 200 && robotsRes.status < 300) {
    const policy = policyFor(parseRobots(robotsRes.body))
    rules = policy.rules
    crawlDelay = policy.crawlDelay
    sitemaps = policy.sitemaps
  }
  if (!isAllowed(rules, pathAndQuery(startUrl))) {
    return { ok: false, error: `robots.txt on ${originHost} doesn’t let crawlers read ${new URL(startUrl).pathname}, so there is nothing to crawl.` }
  }
  return { ok: true, crawl: { startUrl, origin, startPage: page, robots: { status: robotsRes.status, crawlDelay, sitemaps, rules } } }
}

function sortIncluded(items: { url: string; title: string | null }[]) {
  const key = (url: string) => {
    const u = new URL(url)
    const home = u.pathname === '/' && !u.search
    const depth = u.pathname.split('/').filter(Boolean).length
    return { home, depth }
  }
  return items.sort((a, b) => {
    const ka = key(a.url)
    const kb = key(b.url)
    if (ka.home !== kb.home) return ka.home ? -1 : 1
    if (ka.depth !== kb.depth) return ka.depth - kb.depth
    return a.url < b.url ? -1 : a.url > b.url ? 1 : 0
  })
}

export async function crawlSite(
  prep: CrawlStart,
  deps: CrawlDeps,
  options: CrawlOptions = {},
  onProgress: (read: number, queued: number) => void = () => {},
): Promise<SitemapCrawlResult> {
  const maxReads = options.maxReads ?? MAX_PAGE_READS
  const budget = options.timeBudgetMs ?? TIME_BUDGET_MS
  const t0 = options.startedAt ?? deps.now()
  const { origin, robots } = prep
  const delayMs = Math.max(
    robots.crawlDelay !== null && robots.crawlDelay > 0 ? robots.crawlDelay * 1000 : 0,
    options.minGapMs ?? MIN_GAP_MS,
  )
  const concurrency = robots.crawlDelay !== null ? 1 : (options.concurrency ?? DEFAULT_CONCURRENCY)

  const included: { url: string; title: string | null }[] = []
  const skipped: SitemapCrawlResult['skipped'] = []
  let skippedTotal = 0
  let filesSkipped = 0
  let reads = 0
  let started = 0

  const seen = new Set<string>()
  const queue: string[] = []
  const skip = (url: string, reason: SkipReason, detail?: string) => {
    skippedTotal++
    if (skipped.length < MAX_SKIPPED_LISTED) skipped.push({ url, reason, ...(detail ? { detail } : {}) })
  }

  /** Put a normalized, same-origin URL in line (or skip it unread). */
  const enqueue = (url: string) => {
    if (seen.has(url)) return
    seen.add(url)
    if (isFileUrl(url)) {
      filesSkipped++
      return
    }
    if (!isAllowed(robots.rules, pathAndQuery(url))) {
      skip(url, 'robots')
      return
    }
    queue.push(url)
  }

  const sameOrigin = (url: string) => {
    try {
      return new URL(url).origin === origin
    } catch {
      return false
    }
  }

  seen.add(prep.startUrl)
  queue.push(prep.startUrl)

  const readOne = async (url: string) => {
    const res = url === prep.startUrl ? prep.startPage : await deps.fetchPage(url, PAGE_MAX_BYTES)
    reads++
    try {
      if (!res) {
        skip(url, 'error')
        return
      }
      let pageUrl = url
      const finalNorm = normalizeUrl(res.finalUrl) ?? res.finalUrl
      if (!sameOrigin(finalNorm)) {
        skip(url, 'offsite-redirect', res.finalUrl)
        return
      }
      if (finalNorm !== url) {
        skip(url, 'redirect', finalNorm)
        if (seen.has(finalNorm)) return
        seen.add(finalNorm)
        if (!isAllowed(robots.rules, pathAndQuery(finalNorm))) {
          skip(finalNorm, 'robots')
          return
        }
        pageUrl = finalNorm
      }
      if (res.status !== 200) {
        skip(pageUrl, 'status', String(res.status))
        return
      }
      const type = (res.headers.get('content-type') ?? '').toLowerCase()
      if (!/^\s*(text\/html|application\/xhtml\+xml)\b/.test(type)) {
        skip(pageUrl, 'not-html', type.split(';')[0].trim() || undefined)
        return
      }
      const html = res.body
      const base = readBase(html, res.finalUrl)
      const meta = readMetaRobots(html)
      const header = readXRobots(res.headers.get('x-robots-tag'))
      const noindex = meta.noindex || header.noindex
      const nofollow = meta.nofollow || header.nofollow

      const follow = () => {
        if (nofollow) return
        for (const href of readLinks(html)) {
          const next = normalizeUrl(href, base)
          if (next && sameOrigin(next)) enqueue(next)
        }
      }

      if (noindex) {
        skip(pageUrl, 'noindex')
        follow()
        return
      }
      const canonical = readCanonical(html, base, res.headers.get('link'))
      if (canonical && canonical !== pageUrl) {
        skip(pageUrl, 'canonical', canonical)
        if (sameOrigin(canonical)) enqueue(canonical)
        return
      }
      included.push({ url: pageUrl, title: readTitle(html) })
      follow()
    } finally {
      onProgress(reads, queue.length)
    }
  }

  let stoppedBy: SitemapCrawlResult['stoppedBy'] = 'done'
  const inFlight = new Set<Promise<void>>()
  let lastStart = -Infinity

  for (;;) {
    while (queue.length && inFlight.size < concurrency) {
      if (delayMs) {
        const wait = lastStart + delayMs - deps.now()
        if (wait > 0) await deps.sleep(wait)
      }
      if (started >= maxReads) stoppedBy = 'page-limit'
      else if (deps.now() - t0 >= budget || options.shouldAbort?.()) stoppedBy = 'time-limit'
      if (stoppedBy !== 'done') break
      const url = queue.shift()!
      lastStart = deps.now()
      started++
      const job: Promise<void> = readOne(url)
        .catch(() => skip(url, 'error'))
        .finally(() => inFlight.delete(job))
      inFlight.add(job)
    }
    if (stoppedBy !== 'done') {
      await Promise.allSettled([...inFlight])
      break
    }
    if (!inFlight.size) break
    await Promise.race(inFlight)
  }

  return {
    startUrl: prep.startUrl,
    origin,
    checkedAt: new Date().toISOString(),
    pagesRead: started,
    stoppedBy,
    included: sortIncluded(included),
    skipped,
    skippedTotal,
    filesSkipped,
    robots: { status: robots.status, crawlDelay: robots.crawlDelay, sitemaps: robots.sitemaps },
  }
}
