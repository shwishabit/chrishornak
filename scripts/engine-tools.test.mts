/* ── Engine tools: redirect check + sitemap crawl ───────────────────────────
 *   npx tsx --test scripts/engine-tools.test.mts
 * No network. Fake fetch, fake pages, fake clock.
 * ─────────────────────────────────────────────────────────────────────── */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  checkRedirects,
  followStart,
  mapFetchError,
  normalizeDomainInput,
  startUrls,
  type HopDeps,
} from '../src/lib/redirect-check'
import {
  crawlSite,
  isAllowed,
  isFileUrl,
  normalizeUrl,
  parseRobots,
  policyFor,
  prepareCrawl,
  readBase,
  readCanonical,
  readLinks,
  readMetaRobots,
  readTitle,
  readXRobots,
  type CrawlStart,
} from '../src/lib/sitemap-crawl'

/* ── Redirect check ─────────────────────────────────────────────────────── */

test('redirect: input is normalized to bare + www', () => {
  for (const [input, bare] of [
    ['example.com', 'example.com'],
    ['https://www.example.com/about', 'example.com'],
    ['Example.com:443', 'example.com'],
    ['HTTP://WWW.Example.COM./x?y=1#z', 'example.com'],
    ['  sub.example.co.uk  ', 'sub.example.co.uk'],
  ]) {
    const n = normalizeDomainInput(input)
    assert.equal(n?.bare, bare, input)
    assert.equal(n?.www, `www.${bare}`, input)
  }
  assert.equal(normalizeDomainInput('localhost'), null)
  assert.equal(normalizeDomainInput(''), null)
  assert.equal(normalizeDomainInput(`${'a'.repeat(250)}.com`), null)
  assert.equal(normalizeDomainInput('www.'), null)
})

test('redirect: a page address keeps its path and query on all four starts', () => {
  for (const [input, path] of [
    ['example.com', '/'],
    ['example.com/', '/'],
    ['https://www.example.com/about', '/about'],
    ['HTTP://WWW.Example.COM./x?y=1#z', '/x?y=1'],
    ['example.com/old-page/', '/old-page/'],
  ]) {
    assert.equal(normalizeDomainInput(input)?.path, path, input)
  }
  assert.equal(normalizeDomainInput(`example.com/${'a'.repeat(1000)}`), null)
  assert.deepEqual(startUrls('example.com', 'www.example.com', '/old-page?x=1'), [
    'http://example.com/old-page?x=1',
    'http://www.example.com/old-page?x=1',
    'https://example.com/old-page?x=1',
    'https://www.example.com/old-page?x=1',
  ])
})

test('redirect: four starts in the fixed order', () => {
  assert.deepEqual(startUrls('example.com', 'www.example.com'), [
    'http://example.com/',
    'http://www.example.com/',
    'https://example.com/',
    'https://www.example.com/',
  ])
})

type Step = { status: number; location?: string | null } | Error
function fakeDeps(map: Record<string, Step | Step[]>, hosts: Record<string, 'ok' | 'blocked' | 'nxdomain'> = {}): HopDeps & { calls: string[] } {
  const calls: string[] = []
  let t = 0
  return {
    calls,
    now: () => (t += 5),
    checkHost: async (h) => hosts[h] ?? 'ok',
    fetchHop: async (url) => {
      calls.push(url)
      const s = map[url]
      if (!s) throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } })
      const step = Array.isArray(s) ? s.shift()! : s
      if (step instanceof Error) throw step
      return { status: step.status, location: step.location ?? null }
    },
  }
}
const withCause = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('x'), { code }) })

test('redirect: no redirect is one hop', async () => {
  const r = await followStart('https://example.com/', fakeDeps({ 'https://example.com/': { status: 200 } }))
  assert.equal(r.hops.length, 1)
  assert.equal(r.finalUrl, 'https://example.com/')
  assert.equal(r.finalStatus, 200)
  assert.equal(r.redirects, 0)
  assert.equal(r.error, null)
})

test('redirect: two hops with a relative Location', async () => {
  const r = await followStart(
    'http://example.com/',
    fakeDeps({
      'http://example.com/': { status: 301, location: 'https://example.com/' },
      'https://example.com/': { status: 302, location: '/home' },
      'https://example.com/home': { status: 200 },
    }),
  )
  assert.equal(r.hops.length, 3)
  assert.equal(r.redirects, 2)
  assert.equal(r.finalUrl, 'https://example.com/home')
  assert.equal(r.hops[0].location, 'https://example.com/')
  assert.equal(r.hops[1].location, '/home')
})

test('redirect: a loop is caught', async () => {
  const r = await followStart(
    'http://a.com/',
    fakeDeps({
      'http://a.com/': { status: 301, location: 'http://a.com/x' },
      'http://a.com/x': { status: 301, location: 'http://a.com/' },
    }),
  )
  assert.equal(r.error, 'loop')
  assert.equal(r.finalUrl, null)
  assert.equal(r.hops.at(-1)?.error, 'loop')
  assert.equal(r.hops.at(-1)?.status, null)
})

test('redirect: more than 10 hops is too-many', async () => {
  const map: Record<string, Step> = {}
  for (let i = 0; i < 30; i++) map[`http://a.com/${i}`] = { status: 302, location: `/${i + 1}` }
  const deps = fakeDeps(map)
  const r = await followStart('http://a.com/0', deps)
  assert.equal(r.error, 'too-many')
  assert.equal(r.hops.length, 10)
  assert.equal(deps.calls.length, 10)
  assert.equal(r.hops.at(-1)?.error, 'too-many')
})

test('redirect: a 3xx without Location is a final answer', async () => {
  const r = await followStart('http://a.com/', fakeDeps({ 'http://a.com/': { status: 301 } }))
  assert.equal(r.finalStatus, 301)
  assert.equal(r.finalUrl, 'http://a.com/')
  assert.equal(r.error, null)
  assert.equal(r.redirects, 0)
})

test('redirect: a non-http Location is bad-location', async () => {
  const r = await followStart('http://a.com/', fakeDeps({ 'http://a.com/': { status: 302, location: 'ftp://a.com/' } }))
  assert.equal(r.error, 'bad-location')
  assert.equal(r.hops.at(-1)?.error, 'bad-location')
})

test('redirect: blocked and nxdomain hosts are not fetched', async () => {
  const deps = fakeDeps({ 'http://a.com/': { status: 301, location: 'http://internal.test/' } }, { 'internal.test': 'blocked' })
  const r = await followStart('http://a.com/', deps)
  assert.equal(r.error, 'blocked')
  assert.deepEqual(deps.calls, ['http://a.com/'])
  const d2 = fakeDeps({}, { 'gone.com': 'nxdomain' })
  const r2 = await followStart('http://gone.com/', d2)
  assert.equal(r2.error, 'dns')
  assert.equal(d2.calls.length, 0)
})

test('redirect: fetch errors map to the enum', () => {
  const cases: [unknown, string, string?][] = [
    [withCause('ENOTFOUND'), 'dns', 'ENOTFOUND'],
    [withCause('EAI_AGAIN'), 'dns'],
    [withCause('ENODATA'), 'dns'],
    [withCause('CERT_HAS_EXPIRED'), 'tls', 'CERT_HAS_EXPIRED'],
    [withCause('ERR_TLS_CERT_ALTNAME_INVALID'), 'tls'],
    [withCause('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), 'tls'],
    [withCause('DEPTH_ZERO_SELF_SIGNED_CERT'), 'tls'],
    [withCause('SELF_SIGNED_CERT_IN_CHAIN'), 'tls'],
    [withCause('ERR_SSL_WRONG_VERSION_NUMBER'), 'tls'],
    [withCause('ECONNREFUSED'), 'refused'],
    [withCause('ECONNRESET'), 'reset'],
    [withCause('UND_ERR_SOCKET'), 'reset'],
    [withCause('UND_ERR_CONNECT_TIMEOUT'), 'timeout'],
    [Object.assign(new Error('aborted'), { name: 'AbortError' }), 'timeout', 'AbortError'],
    [Object.assign(new Error('t'), { name: 'TimeoutError' }), 'timeout'],
    [Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('x'), { cause: { code: 'CERT_HAS_EXPIRED' } }) }), 'tls', 'CERT_HAS_EXPIRED'],
    [new Error('weird'), 'other', 'weird'],
  ]
  for (const [err, want, detail] of cases) {
    const got = mapFetchError(err)
    assert.equal(got.error, want)
    if (detail) assert.equal(got.detail, detail)
  }
})

test('redirect: a thrown error lands on the hop and the start', async () => {
  const r = await followStart('https://a.com/', fakeDeps({ 'https://a.com/': withCause('CERT_HAS_EXPIRED') }))
  assert.equal(r.error, 'tls')
  assert.equal(r.errorDetail, 'CERT_HAS_EXPIRED')
  assert.equal(r.hops[0].error, 'tls')
  assert.equal(r.hops[0].status, null)
})

test('redirect: checkRedirects returns four starts in order', async () => {
  const map: Record<string, Step> = {
    'http://example.com/': { status: 301, location: 'https://www.example.com/' },
    'http://www.example.com/': { status: 301, location: 'https://www.example.com/' },
    'https://example.com/': { status: 301, location: 'https://www.example.com/' },
    'https://www.example.com/': { status: 200 },
  }
  const out = await checkRedirects('Example.com', { bare: 'example.com', www: 'www.example.com' }, fakeDeps(map))
  assert.deepEqual(
    out.starts.map((s) => s.start),
    startUrls('example.com', 'www.example.com'),
  )
  assert.ok(out.starts.every((s) => s.finalUrl === 'https://www.example.com/'))
  assert.equal(out.input, 'Example.com')
})

/* ── robots.txt ─────────────────────────────────────────────────────────── */

test('robots: group by UA, SiteCheck beats *', () => {
  const p = parseRobots(`User-agent: *\nDisallow: /\n\nUser-agent: SiteCheck\nDisallow: /private/\nCrawl-delay: 2\n`)
  const pol = policyFor(p)
  assert.equal(pol.crawlDelay, 2)
  assert.equal(isAllowed(pol.rules, '/'), true)
  assert.equal(isAllowed(pol.rules, '/private/x'), false)
})

test('robots: falls back to * and to no rules', () => {
  const star = policyFor(parseRobots(`User-agent: googlebot\nDisallow: /g\n\nUser-agent: *\nDisallow: /s\n`))
  assert.equal(isAllowed(star.rules, '/s'), false)
  assert.equal(isAllowed(star.rules, '/g'), true)
  const none = policyFor(parseRobots(`User-agent: googlebot\nDisallow: /\n`))
  assert.equal(isAllowed(none.rules, '/anything'), true)
})

test('robots: stacked user-agent lines share one group', () => {
  const pol = policyFor(parseRobots(`User-agent: bingbot\nUser-agent: sitecheck\nDisallow: /x\n`))
  assert.equal(isAllowed(pol.rules, '/x'), false)
})

test('robots: longest match wins, Allow wins a tie', () => {
  const r = policyFor(parseRobots(`User-agent: *\nDisallow: /a/\nAllow: /a/open/\nDisallow: /t\nAllow: /t\n`)).rules
  assert.equal(isAllowed(r, '/a/x'), false)
  assert.equal(isAllowed(r, '/a/open/x'), true)
  assert.equal(isAllowed(r, '/t'), true)
})

test('robots: * and $ wildcards, query included', () => {
  const r = policyFor(parseRobots(`User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?session=\nDisallow: /tmp*\n`)).rules
  assert.equal(isAllowed(r, '/docs/a.pdf'), false)
  assert.equal(isAllowed(r, '/docs/a.pdf?x=1'), true)
  assert.equal(isAllowed(r, '/p?session=9'), false)
  assert.equal(isAllowed(r, '/tmpfile'), false)
  assert.equal(isAllowed(r, '/page'), true)
})

test('robots: empty Disallow allows everything', () => {
  const r = policyFor(parseRobots(`User-agent: *\nDisallow:\n`)).rules
  assert.equal(isAllowed(r, '/anything'), true)
})

test('robots: Sitemap lines from any group, comments and CRLF handled', () => {
  const p = parseRobots(`# hi\r\nSitemap: https://a.com/s1.xml\r\nUser-agent: *\r\nDisallow: /x # no\r\nSitemap: https://a.com/s2.xml\r\n`)
  const pol = policyFor(p)
  assert.deepEqual(pol.sitemaps, ['https://a.com/s1.xml', 'https://a.com/s2.xml'])
  assert.equal(isAllowed(pol.rules, '/x'), false)
})

/* ── URL + HTML readers ─────────────────────────────────────────────────── */

test('normalizeUrl: hash, case, port, tracking params, schemes', () => {
  assert.equal(normalizeUrl('HTTPS://Example.COM:443/About#team'), 'https://example.com/About')
  assert.equal(normalizeUrl('/p?utm_source=x&id=2&gclid=1&fbclid=2&_ga=3&mc_eid=4', 'https://a.com/'), 'https://a.com/p?id=2')
  assert.equal(normalizeUrl('/p?utm_medium=x', 'https://a.com/'), 'https://a.com/p')
  assert.equal(normalizeUrl('mailto:a@b.com'), null)
  assert.equal(normalizeUrl('tel:123', 'https://a.com/'), null)
  assert.equal(normalizeUrl('javascript:void(0)', 'https://a.com/'), null)
  assert.equal(normalizeUrl('data:text/html,hi', 'https://a.com/'), null)
})

test('isFileUrl: extensions', () => {
  assert.equal(isFileUrl('https://a.com/x.PDF'), true)
  assert.equal(isFileUrl('https://a.com/a/b.woff2?v=1'), true)
  assert.equal(isFileUrl('https://a.com/about'), false)
  assert.equal(isFileUrl('https://a.com/page.html'), false)
})

test('html readers', () => {
  const html = `<!-- <a href="/ghost"> --><html><head>
    <title> Hello &amp; welcome &#8211; Home </title>
    <base href="/docs/">
    <link href="/canon" REL="canonical nofollow">
    <meta content="NoIndex, follow" name="robots">
    </head><body><a class="x" href="a.html">A</a> <a href='/b?x=1&amp;y=2'>B</a><script>"<a href='/no'>"</script></body></html>`
  assert.equal(readTitle(html), 'Hello & welcome – Home')
  assert.equal(readBase(html, 'https://a.com/start'), 'https://a.com/docs/')
  assert.equal(readCanonical(html, 'https://a.com/docs/'), 'https://a.com/canon')
  assert.deepEqual(readMetaRobots(html), { noindex: true, nofollow: false })
  assert.deepEqual(readLinks(html), ['a.html', '/b?x=1&y=2'])
  assert.equal(readTitle('<title>' + 'x'.repeat(300) + '</title>')?.length, 120)
  assert.deepEqual(readMetaRobots('<meta name="googlebot" content="none">'), { noindex: true, nofollow: true })
  assert.deepEqual(readMetaRobots('<meta name="robots" content="nofollow">'), { noindex: false, nofollow: true })
  assert.equal(readCanonical('', 'https://a.com/x', '<https://a.com/c>; rel="canonical"'), 'https://a.com/c')
  assert.equal(readCanonical('', 'https://a.com/x', '<https://a.com/n>; rel="next"'), null)
})

test('x-robots-tag: plain and prefixed', () => {
  assert.equal(readXRobots('noindex').noindex, true)
  assert.equal(readXRobots('none').nofollow, true)
  assert.equal(readXRobots('googlebot: noindex, nofollow').noindex, true)
  assert.equal(readXRobots('unavailable_after: 25 Jun 2030 15:00:00 PST').noindex, false)
  assert.equal(readXRobots('nosnippet').noindex, false)
  assert.equal(readXRobots(null).noindex, false)
})

/* ── The crawl ──────────────────────────────────────────────────────────── */

const ORIGIN = 'https://www.example.com'

interface FakePage {
  status?: number
  type?: string
  headers?: Record<string, string>
  body?: string
  finalUrl?: string
  fail?: boolean
}
const page = (title: string, extra = '', links: string[] = []) =>
  `<html><head><title>${title}</title>${extra}</head><body>${links.map((l) => `<a href="${l}">l</a>`).join('')}</body></html>`

function result(url: string, p: FakePage) {
  return {
    body: p.body ?? '',
    status: p.status ?? 200,
    finalUrl: p.finalUrl ?? url,
    headers: new Headers({ 'content-type': p.type ?? 'text/html; charset=utf-8', ...(p.headers ?? {}) }),
    responseTimeMs: 1,
  }
}

function fakeSite(pages: Record<string, FakePage>) {
  const fetched: string[] = []
  let clock = 0
  const deps = {
    fetched,
    tick: (ms: number) => (clock += ms),
    now: () => clock,
    sleep: async (ms: number) => void (clock += ms),
    fetchPage: async (url: string) => {
      fetched.push(url)
      const p = pages[url]
      if (!p || p.fail) return null
      return result(url, p)
    },
  }
  return deps
}

function startOf(site: ReturnType<typeof fakeSite>, rules = '', crawlDelay: number | null = null): CrawlStart {
  const policy = policyFor(parseRobots(`User-agent: *\n${rules}${crawlDelay !== null ? `Crawl-delay: ${crawlDelay}\n` : ''}`))
  return {
    startUrl: `${ORIGIN}/`,
    origin: ORIGIN,
    startPage: result(`${ORIGIN}/`, site.pagesRef[`${ORIGIN}/`]),
    robots: { status: 200, crawlDelay: policy.crawlDelay, sitemaps: [], rules: policy.rules },
  }
}

// Attach the page table so startOf can read the homepage.
function build(pages: Record<string, FakePage>) {
  const site = fakeSite(pages) as ReturnType<typeof fakeSite> & { pagesRef: Record<string, FakePage> }
  site.pagesRef = pages
  return site
}

function bigSite() {
  const home = page('Home', '', [
    '/about',
    '/blog/',
    '/blog/post-1?utm_source=x&gclid=1',
    '/old',
    '/offsite-redir',
    '/private/x',
    '/hidden',
    '/dupe',
    '/gone',
    '/missing',
    '/files/guide.pdf',
    '/img/logo.PNG',
    '/feed.xml',
    '/data.json',
    '/pdf-page',
    'mailto:a@b.com',
    'tel:555',
    'javascript:void(0)',
    '/about#team',
    'https://other.com/x',
    'http://www.example.com/insecure',
    '/nofollow-meta',
    '/err',
    '/about',
  ])
  return build({
    [`${ORIGIN}/`]: { body: home },
    [`${ORIGIN}/about`]: { body: page('About &amp; Us', '', ['/about/team']) },
    [`${ORIGIN}/about/team`]: { body: page('Team') },
    [`${ORIGIN}/blog/`]: { body: page('Blog', '', ['/blog/post-1', '/blog/post-2']) },
    [`${ORIGIN}/blog/post-1`]: { body: page('Post 1') },
    [`${ORIGIN}/blog/post-2`]: { body: page('Post 2') },
    [`${ORIGIN}/old`]: { finalUrl: `${ORIGIN}/new`, body: page('New') },
    [`${ORIGIN}/new`]: { body: page('New') },
    [`${ORIGIN}/offsite-redir`]: { finalUrl: 'https://other.com/landing', body: page('Other') },
    [`${ORIGIN}/hidden`]: { body: page('Hidden', '<meta name="robots" content="noindex">', ['/after-hidden']) },
    [`${ORIGIN}/after-hidden`]: { body: page('After hidden') },
    [`${ORIGIN}/dupe`]: { body: page('Dupe', '<link rel="canonical" href="/canonical-target?utm_campaign=z#x">') },
    [`${ORIGIN}/canonical-target`]: { body: page('Canonical target') },
    [`${ORIGIN}/gone`]: { status: 404, body: 'nope' },
    [`${ORIGIN}/missing`]: { status: 500, body: 'oops' },
    [`${ORIGIN}/pdf-page`]: { type: 'application/pdf', body: '%PDF' },
    [`${ORIGIN}/nofollow-meta`]: { body: page('No follow', '<meta name="robots" content="nofollow">', ['/never-seen']) },
    [`${ORIGIN}/never-seen`]: { body: page('Never') },
    [`${ORIGIN}/err`]: { fail: true },
  })
}

test('crawl: every skip reason, links, ordering', async () => {
  const site = bigSite()
  const r = await crawlSite(startOf(site, 'Disallow: /private/\n'), site)
  assert.equal(r.stoppedBy, 'done')
  assert.equal(r.origin, ORIGIN)

  // Included: homepage first, then depth, then alphabetical.
  assert.deepEqual(
    r.included.map((p) => p.url.replace(ORIGIN, '')),
    ['/', '/about', '/after-hidden', '/blog/', '/canonical-target', '/new', '/nofollow-meta', '/about/team', '/blog/post-1', '/blog/post-2'],
  )
  assert.equal(r.included[1].title, 'About & Us')

  const by = (reason: string) => r.skipped.filter((s) => s.reason === reason).map((s) => [s.url.replace(ORIGIN, ''), s.detail?.replace(ORIGIN, '')])
  assert.deepEqual(by('robots'), [['/private/x', undefined]])
  assert.deepEqual(by('noindex'), [['/hidden', undefined]])
  assert.deepEqual(by('canonical'), [['/dupe', `/canonical-target`]])
  assert.deepEqual(by('redirect'), [['/old', '/new']])
  assert.deepEqual(by('offsite-redirect'), [['/offsite-redir', 'https://other.com/landing']])
  assert.deepEqual(by('status').sort(), [['/gone', '404'], ['/missing', '500']])
  assert.deepEqual(by('not-html'), [['/pdf-page', 'application/pdf']])
  assert.deepEqual(by('error'), [['/err', undefined]])
  assert.equal(r.skippedTotal, r.skipped.length)

  // noindex page's links are still followed; nofollow page's are not; canonical target was queued.
  assert.ok(r.included.some((p) => p.url.endsWith('/canonical-target')))
  assert.ok(site.fetched.includes(`${ORIGIN}/after-hidden`))
  assert.ok(!site.fetched.includes(`${ORIGIN}/never-seen`))
  // The robots-blocked page, files, other hosts, other scheme and odd schemes were never read.
  for (const u of ['/private/x', '/files/guide.pdf', '/img/logo.PNG', '/feed.xml', '/data.json']) {
    assert.ok(!site.fetched.includes(`${ORIGIN}${u}`), u)
  }
  assert.ok(!site.fetched.some((u) => u.includes('other.com/x') || u.startsWith('http://')))
  assert.equal(r.filesSkipped, 4)
  // Tracking params stripped: post-1 read once, without them; /about once.
  assert.ok(site.fetched.includes(`${ORIGIN}/blog/post-1`))
  assert.ok(!site.fetched.some((u) => /utm_|gclid/.test(u)))
  assert.equal(site.fetched.filter((u) => u === `${ORIGIN}/about`).length, 1)
  assert.equal(r.pagesRead, site.fetched.length + 1) // the start page was read before the crawl
})

test('crawl: X-Robots-Tag noindex and canonical via Link header', async () => {
  const site = build({
    [`${ORIGIN}/`]: { body: page('Home', '', ['/a', '/b', '/c']) },
    [`${ORIGIN}/a`]: { body: page('A'), headers: { 'x-robots-tag': 'googlebot: noindex' } },
    [`${ORIGIN}/b`]: { body: page('B'), headers: { link: `<${ORIGIN}/c>; rel="canonical"` } },
    [`${ORIGIN}/c`]: { body: page('C') },
  })
  const r = await crawlSite(startOf(site), site)
  assert.deepEqual(r.included.map((p) => p.url.replace(ORIGIN, '')), ['/', '/c'])
  assert.deepEqual(r.skipped.map((s) => s.reason).sort(), ['canonical', 'noindex'])
})

test('crawl: <base href> is respected for links', async () => {
  const site = build({
    [`${ORIGIN}/`]: { body: page('Home', '<base href="/docs/">', ['guide']) },
    [`${ORIGIN}/docs/guide`]: { body: page('Guide') },
  })
  const r = await crawlSite(startOf(site), site)
  assert.deepEqual(r.included.map((p) => p.url.replace(ORIGIN, '')), ['/', '/docs/guide'])
})

test('crawl: page limit via option', async () => {
  const site = bigSite()
  const r = await crawlSite(startOf(site), site, { maxReads: 3 })
  assert.equal(r.stoppedBy, 'page-limit')
  assert.equal(r.pagesRead, 3)
})

test('crawl: time limit with a fake clock', async () => {
  const pages: Record<string, FakePage> = { [`${ORIGIN}/`]: { body: page('Home', '', ['/1', '/2', '/3', '/4', '/5', '/6']) } }
  for (let i = 1; i <= 6; i++) pages[`${ORIGIN}/${i}`] = { body: page(`P${i}`) }
  const site = build(pages)
  const slow = { ...site, fetchPage: async (u: string) => { site.tick(10_000); return site.fetchPage(u) } }
  const r = await crawlSite(startOf(site), slow, { concurrency: 1, timeBudgetMs: 25_000 })
  assert.equal(r.stoppedBy, 'time-limit')
  assert.ok(r.pagesRead < 7 && r.pagesRead >= 3, `read ${r.pagesRead}`)
})

test('crawl: Crawl-delay means one at a time with the gap', async () => {
  const site = build({
    [`${ORIGIN}/`]: { body: page('Home', '', ['/1', '/2']) },
    [`${ORIGIN}/1`]: { body: page('One') },
    [`${ORIGIN}/2`]: { body: page('Two') },
  })
  const starts: number[] = []
  let active = 0
  let maxActive = 0
  const deps = {
    ...site,
    fetchPage: async (u: string) => {
      starts.push(site.now())
      active++
      maxActive = Math.max(maxActive, active)
      await Promise.resolve()
      active--
      return site.fetchPage(u)
    },
  }
  const r = await crawlSite(startOf(site, '', 3), deps)
  assert.equal(r.included.length, 3)
  assert.equal(r.robots.crawlDelay, 3)
  assert.equal(maxActive, 1)
  assert.ok(starts[1] - starts[0] >= 3000 || starts.length === 1)
})

test('crawl: without a crawl-delay, up to 2 reads overlap', async () => {
  const links = ['/1', '/2', '/3', '/4', '/5', '/6']
  const pages: Record<string, FakePage> = { [`${ORIGIN}/`]: { body: page('Home', '', links) } }
  for (const l of links) pages[`${ORIGIN}${l}`] = { body: page(l) }
  const site = build(pages)
  let active = 0
  let maxActive = 0
  const deps = {
    ...site,
    fetchPage: async (u: string) => {
      active++
      maxActive = Math.max(maxActive, active)
      await new Promise((r) => setTimeout(r, 5))
      active--
      return site.fetchPage(u)
    },
  }
  await crawlSite(startOf(site), deps, { minGapMs: 0 })
  assert.equal(maxActive, 2)
})

test('crawl: page starts are at least 250 ms apart by default', async () => {
  const links = ['/1', '/2', '/3', '/4']
  const pages: Record<string, FakePage> = { [`${ORIGIN}/`]: { body: page('Home', '', links) } }
  for (const l of links) pages[`${ORIGIN}${l}`] = { body: page(l) }
  const site = build(pages)
  const starts: number[] = []
  const deps = { ...site, fetchPage: async (u: string) => (starts.push(site.now()), site.fetchPage(u)) }
  await crawlSite(startOf(site), deps)
  assert.equal(starts.length, 4)
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 250, `gap ${starts[i] - starts[i - 1]}`)
})

test('crawl: skipped list is capped, total is not', async () => {
  const links = Array.from({ length: 600 }, (_, i) => `/p${i}`)
  const pages: Record<string, FakePage> = { [`${ORIGIN}/`]: { body: page('Home', '', links) } }
  const site = build(pages) // every link is a 404-less miss: fetch returns null -> 'error'
  const r = await crawlSite(startOf(site), site, { maxReads: 1000, minGapMs: 0 })
  assert.equal(r.skipped.length, 500)
  assert.equal(r.skippedTotal, 600)
})

test('prepare: start redirect fixes the origin; robots 5xx stops; robots 4xx crawls all; disallowed start stops', async () => {
  const ok = (url: string, body = '', status = 200, finalUrl = url) => ({ ...result(url, { body, status, finalUrl }) })
  const make = (robots: ReturnType<typeof ok> | null) => ({
    isBlockedHost: async () => false,
    pageError: (r: { status: number } | null) => (r && r.status < 400 ? null : 'bad start'),
    fetchPage: async (url: string) => {
      if (url.endsWith('/robots.txt')) return robots
      return ok(url, page('Home'), 200, 'https://www.example.com/')
    },
  })
  const good = await prepareCrawl('example.com', make(ok('x', 'Sitemap: https://www.example.com/s.xml\nUser-agent: *\nDisallow: /nope\n')))
  assert.ok(good.ok && good.crawl.origin === 'https://www.example.com' && good.crawl.robots.sitemaps.length === 1)

  const five = await prepareCrawl('example.com', make(ok('x', '', 503)))
  assert.ok(!five.ok && /robots\.txt/.test(five.error))
  const dead = await prepareCrawl('example.com', make(null))
  assert.ok(!dead.ok && /robots\.txt/.test(dead.error))
  const four = await prepareCrawl('example.com', make(ok('x', '', 404)))
  assert.ok(four.ok && four.crawl.robots.status === 404 && four.crawl.robots.rules.length === 0)
  const blockedStart = await prepareCrawl('example.com', make(ok('x', 'User-agent: *\nDisallow: /\n')))
  assert.ok(!blockedStart.ok)
  const badUrl = await prepareCrawl('not a url', { ...make(null) })
  assert.ok(!badUrl.ok)
  const priv = await prepareCrawl('example.com', { ...make(null), isBlockedHost: async () => true })
  assert.ok(!priv.ok)
  const failStart = await prepareCrawl('example.com', { ...make(null), fetchPage: async () => null })
  assert.ok(!failStart.ok && failStart.error === 'bad start')
})
