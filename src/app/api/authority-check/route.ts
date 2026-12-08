/* ── GET /api/authority-check?site=&r=  ·  ?site=&add= ────────────────────
 * The Authority Check's one server call. For your site and 0–3 rivals
 * (or, with add=, only the 1–3 new rivals for a check already on screen):
 * Ahrefs Domain Rating (free endpoint, one call per site), one Open PageRank
 * bulk call (the backup), and one homepage read per site, all in parallel.
 * Expertise and most of Trust use the Findability Check's own rules
 * (proof-signals.ts); the review proofs use review-signals.ts, which may read
 * one more page per site (its reviews page, when the homepage shows no
 * reviews) and follow up to 2 Google short links; Experience uses
 * experience-signals.ts. All free: page reads, redirect reads and free APIs.
 * Logs domains + Open PageRank scores + check counts only (no IP, never DR).
 * ─────────────────────────────────────────────────────────────────────── */

import { NextRequest, NextResponse, after } from 'next/server'
import {
  checkHost,
  clientIp,
  createRateLimiter,
  fetchPageWithRetry,
  hasCheckKey,
  PHONE_USER_AGENT,
  rivalPageError,
  safeFetch,
  type FetchResult,
} from '@/lib/fetch-guard'
import { lookupOpenPageRank } from '@/lib/open-pagerank'
import { lookupDomainRating } from '@/lib/ahrefs'
import { MAX_HTML, liveReader, looksBroken, readSite } from '@/lib/authority-read'
import { domainRegisteredOn, wikidataItem } from '@/lib/public-records'
import { extractText } from '@/lib/proof-signals'
import {
  MAX_RIVALS,
  linksScore,
  parseSite,
  scoredCount,
  scoresOf,
  type AuthorityResult,
  type LinksStatus,
  type SiteInput,
  type SiteResult,
} from '@/lib/authority-check'
import { addLateReads, readB2bSignals, type B2bSignals, type LateReads, type RenderedRead } from '@/lib/b2b-signals'
import { TimeLimitError, withinTime } from '@/lib/time-limit'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
export const maxDuration = 25

// Each check reads up to ~14 pages per site plus one Ahrefs call per site, so 5 a minute per IP.
// (Per server instance: a shared limit and a daily Ahrefs cap need a shared store; audit 2026-10-05.)
const isRateLimited = createRateLimiter(5, 60_000)
// No new page read starts after this long from the start of the request: reads are 3–5 s each,
// so everything ends inside maxDuration (25 s) with room for the response (audit 2026-10-05).
const READ_BUDGET_MS = 17_000

/** The homepage read itself failed (no answer, or an error status), as opposed to a page we could not parse. */
const pageFailed = (page: FetchResult | null) => !page || page.status === 0 || page.status >= 400

/** Why your own homepage couldn't be read, in an owner's words (the long technical text is the Findability Check's). */
function yourPageError(page: FetchResult | null, host: string): string {
  if (!page) return `We couldn’t reach ${host}. Check the spelling, and that the site loads in your browser.`
  if (page.status === 401 || page.status === 403)
    return 'Your site blocks automated checks, so we can’t read it. Ask your web host or developer to allow our checker, then try again.'
  if (page.status === 404) return `${host} has no homepage at that address. Check the address and try again.`
  if (page.status >= 500) return `${host} had a server error. Try again in a minute.`
  return `${host} answered with an error (${page.status}). Try again in a minute.`
}

/* ── Log (domains + scores only) ────────────────────────────────────────── */

function logRun(row: {
  domain: string
  rival_domains: string[]
  links: (number | null)[]
  linking_sites: (number | null)[]
  proof: (number | null)[]
  links_status: LinksStatus
  status: 'completed' | 'error'
}) {
  after(async () => {
    const sb = getSupabase()
    if (!sb) return
    const { error } = await sb.from('authority_checks').insert({ ...row, rival_count: row.rival_domains.length })
    // A failed insert used to vanish (e.g. a check limit the code outgrew); now it shows in the logs.
    if (error) console.error('authority_checks insert failed:', error.message)
  })
}

/* ── Handler ────────────────────────────────────────────────────────────── */

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status })
}

export async function GET(request: NextRequest) {
  const started = Date.now()
  // A keyed caller (SGM's server) has its own limits and keeps its own log.
  const keyed = hasCheckKey(request.headers)
  const logCheck = keyed ? () => {} : logRun
  if (!keyed && isRateLimited(clientIp(request.headers))) {
    return bad('Too many checks. Please wait a minute and try again.', 429)
  }

  const params = request.nextUrl.searchParams
  const rawSite = params.get('site')?.trim()
  if (!rawSite) return bad('Type your site to check.')
  const you = parseSite(rawSite)
  if (!you) return bad('That doesn’t look like a web address. Try yoursite.com.')

  const rawRivals = (params.get('r') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (rawRivals.length > MAX_RIVALS) return bad(`Compare up to ${MAX_RIVALS} rivals at a time.`)
  const rivals: SiteInput[] = []
  for (const raw of rawRivals) {
    const p = parseSite(raw)
    if (!p) return bad(`“${raw.slice(0, 60)}” doesn’t look like a web address.`)
    rivals.push(p)
  }
  // ?add=a.com,b.com: 1–3 rivals added to a check already on screen. Only the new sites are
  // read (one Ahrefs call each); the page keeps your result and joins them (Grill Me, 2026-10-05).
  const rawAdds = (params.get('add') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (rawAdds.length > MAX_RIVALS) return bad(`Add up to ${MAX_RIVALS} rivals at a time.`)
  const added: SiteInput[] = []
  for (const raw of rawAdds) {
    const p = parseSite(raw)
    if (!p) return bad(`“${raw.slice(0, 60)}” doesn’t look like a web address.`)
    added.push(p)
  }
  if (added.length && rivals.length) return bad('Send the new rivals as add= only.')

  const bares = [you.bare, ...rivals.map((r) => r.bare), ...added.map((a) => a.bare)]
  if (new Set(bares).size !== bares.length) return bad('Each site needs to be different.')

  // SSRF + typos: every host we will read, before any request. A domain that doesn't exist
  // stops here, before it costs an Ahrefs call (audit 2026-10-05).
  const sites = added.length ? added : [you, ...rivals]
  const hosts = await Promise.all(sites.map((s) => checkHost(s.host)))
  if (hosts.includes('blocked')) return bad('Cannot fetch internal or private addresses')
  const missing = sites.filter((_, i) => hosts[i] === 'nxdomain').map((s) => s.bare)
  if (missing.length) return bad(`We couldn’t find ${missing.join(' or ')}. Check the spelling and try again.`)

  // profile=b2b (SGM's check) adds the B2B signals beside each result; the scores don't change.
  const b2b = params.get('profile') === 'b2b'
  // SGM's own check (keyed + b2b) also gets the late reads of your homepage: phone page, Tag Manager, a browser.
  const late = keyed && b2b && !added.length ? request.nextUrl.origin : null
  const read = await readSites(sites, started + READ_BUDGET_MS, !added.length, b2b, late)

  if (added.length) {
    // Log row: you + the new rivals; your scores stay empty (they're in the first check's row).
    logCheck({
      domain: you.bare,
      rival_domains: added.map((a) => a.bare),
      links: [null, ...read.results.map((s) => s.links)],
      linking_sites: [null, ...read.results.map((s) => s.linkingSites ?? null)],
      proof: [null, ...read.results.map((s) => scoredCount(s.proof))],
      links_status: read.linksStatus,
      status: 'completed',
    })
    const addedResult = { checkedAt: read.checkedAt, asOf: read.asOf, linksStatus: read.linksStatus, drStatus: read.drStatus, rivals: read.results }
    return NextResponse.json(
      keyed ? { ...addedResult, scores: read.results.map((s) => scoresOf(s, { ...addedResult, you: s })) } : addedResult,
      { status: 200 },
    )
  }

  const mine = read.results[0]
  const logRow = {
    domain: you.bare,
    rival_domains: rivals.map((r) => r.bare),
    links: read.results.map((s) => s.links),
    linking_sites: read.results.map((s) => s.linkingSites ?? null),
    // Scored checks only (0–12, the column's limit since migration 0009): "good to know" rows aren't counted.
    proof: read.results.map((s) => scoredCount(s.proof)),
    links_status: read.linksStatus,
  }

  // Your homepage couldn't be read: still answer when there's a link score to show (a 403 site
  // has a Domain Rating); with no score at all, say why it failed, as before.
  if (!mine.proof) {
    logCheck({ ...logRow, status: 'error' })
    const hasAuthority = typeof mine.dr === 'number' || typeof mine.opr === 'number'
    if (!hasAuthority) return bad(read.yourError ?? 'We couldn’t read your homepage.', 502)
  } else {
    logCheck({ ...logRow, status: 'completed' })
  }

  const result: AuthorityResult = {
    checkedAt: read.checkedAt,
    asOf: read.asOf,
    linksStatus: read.linksStatus,
    drStatus: read.drStatus,
    you: mine,
    rivals: read.results.slice(1),
  }
  // A keyed caller (SGM's server) has no browser to score in, so it also gets the four E-E-A-T
  // parts per site, in the same order as [you, ...rivals]. No key = the same answer as before.
  if (keyed) {
    // The same parts with the nonprofit proof added (impact, funders, Candid, grants), for SGM's
    // "Nonprofit or public group" type: the engine's read or the visitor's pick (2026-11-19).
    const np = mine.b2b?.nonprofit
    if (np && mine.proof) {
      const proof = [...new Set([...mine.proof, ...np.proof])]
      const s = {
        ...mine,
        proof,
        trackLevel: Math.max(mine.trackLevel ?? 0, mine.proof.includes('track') ? 0 : np.trackLevel) as 0 | 1 | 2,
        reviewSiteCount: (mine.reviewSiteCount ?? (mine.proof.includes('reviewSites') ? 1 : 0)) + np.ratingSites.length,
      }
      np.scores = scoresOf(s, result)
    }
    return NextResponse.json({ ...result, scores: [mine, ...result.rivals].map((s) => scoresOf(s, result)) }, { status: 200 })
  }
  return NextResponse.json(result, { status: 200 })
}

/* ── Read sites: Ahrefs + Open PageRank + each homepage, in parallel ─────── */

/** The B2B read, or nothing when a page built to be slow runs past its time (time-limit.ts, code audit 2026-11-19). */
function b2bOf(body: string, url: string): { b2b?: ReturnType<typeof readB2bSignals> } {
  try {
    return { b2b: withinTime(B2B_READ_MS, () => readB2bSignals(body, url)) }
  } catch (e) {
    if (!(e instanceof TimeLimitError)) throw e
    console.error(`authority-check b2b read stopped for ${url}: ${e.message}`)
    return {}
  }
}
/** A real 1–2 MB page takes ~20 ms. */
const B2B_READ_MS = 2000

/* ── Late reads of your homepage (2026-11-20, sdecpas.com's "Let's talk" box scored 0/20) ──
 * Started with the homepage read, so they cost no extra wall time: the phone page (one more GET
 * of the same address), each Tag Manager container (from Google, not the site) and the browser
 * read (/api/page-render, the same deployment). Each has its own time limit and may fail alone. */
const PHONE_MS = 6_000
const GTM_MS = 4_000
const GTM_MAX = 3_000_000
const RENDER_MS = 16_000

async function renderRead(origin: string, url: string, deadline: number): Promise<RenderedRead | null> {
  const wait = Math.min(RENDER_MS, deadline + 4_000 - Date.now())
  if (wait < 5_000) return null
  try {
    const res = await fetch(`${origin}/api/page-render?url=${encodeURIComponent(url)}`, {
      headers: { 'x-check-key': process.env.CHECK_API_KEY ?? '' },
      signal: AbortSignal.timeout(wait),
      cache: 'no-store',
    })
    const j = (await res.json()) as Partial<RenderedRead> & { error?: string }
    return res.ok && Array.isArray(j.clicks) && Array.isArray(j.urls) ? { clicks: j.clicks, urls: j.urls } : null
  } catch (e) {
    console.error('authority-check render read failed:', e instanceof Error ? e.message : e)
    return null
  }
}

async function gtmCode(ids: string[]): Promise<string[]> {
  const got = await Promise.all(
    ids.map((id) => safeFetch(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`, GTM_MAX, GTM_MS)),
  )
  return got.flatMap((r) => (r && r.status < 400 && r.body ? [r.body] : []))
}

async function withLateReads(
  b: B2bSignals,
  home: FetchResult,
  phone: Promise<FetchResult | null>,
  rendered: Promise<RenderedRead | null>,
): Promise<B2bSignals> {
  const [p, gtm, r] = await Promise.all([phone, b.gtm.length ? gtmCode(b.gtm) : Promise.resolve([] as string[]), rendered])
  const late: LateReads = { gtmCode: gtm, rendered: r, html: home.body }
  if (p && p.status < 400 && p.body) {
    // The same code as the desktop read adds nothing; a different one is read on its own.
    late.phone = p.body === home.body ? b : b2bOf(p.body, p.finalUrl).b2b ?? null
  } else late.phone = null
  if (!b.gtm.length) late.gtmCode = undefined
  return addLateReads(b, late, home.finalUrl)
}

async function readSites(sites: SiteInput[], deadline: number, firstIsYou: boolean, b2b = false, lateOrigin: string | null = null) {
  const bares = sites.map((s) => s.bare)

  // The public records for the "good to know" rows start first and run alongside everything else.
  const records = Promise.all(bares.map((b) => Promise.all([domainRegisteredOn(b), wikidataItem(b)])))
  // Your homepage's late reads start now too (SGM's check only).
  const lateYou = lateOrigin && firstIsYou
    ? {
        phone: safeFetch(sites[0].homepage, MAX_HTML, PHONE_MS, PHONE_USER_AGENT),
        rendered: renderRead(lateOrigin, sites[0].homepage, deadline),
      }
    : null

  // Ahrefs + one Open PageRank call + one homepage read per site, in parallel.
  const [drs, opr, ...pages] = await Promise.all([
    lookupDomainRating(bares),
    lookupOpenPageRank(bares),
    ...sites.map((s) => fetchPageWithRetry(s.homepage, MAX_HTML)),
  ])

  const scores = opr.status === 'ok' ? opr.scores : null
  const linksOf = (bare: string) => linksScore(scores?.get(bare)?.score)
  const linkingOf = (bare: string) => {
    const n = scores?.get(bare)?.linking
    return typeof n === 'number' ? Math.round(n) : null
  }

  // Each homepage's checks (with Reputation's extra reads), for every homepage that was read, in parallel.
  // One site's unexpected error (a malformed sitemap, say) can't fail the others (audit 2026-10-05).
  const errors = sites.map((s, i) =>
    rivalPageError(pages[i], s.bare) ??
    (pages[i] && looksBroken(pages[i]!.body) ? `${s.bare}’s page code is broken, so we couldn’t read it.` : null),
  )
  const reads = await Promise.all(
    pages.map((page, i) =>
      page && !errors[i]
        ? readSite(page, liveReader, Date.now(), deadline).catch((e: unknown) => {
            console.error(`authority-check read failed for ${sites[i].bare}:`, e instanceof Error ? e.message : e)
            errors[i] = `We couldn’t finish reading ${sites[i].bare}.`
            return null
          })
        : null,
    ),
  )
  const recs = await records
  // Registration day + the site's own start year, for SGM's "is this a new business?" read (2026-12-08).
  const age: ({ registered: string; founded?: number } | null)[] = sites.map(() => null)
  reads.forEach((read, i) => {
    if (!read) return
    const [on, item] = recs[i]
    const year = on ? Number(on.slice(0, 4)) : null
    if (on && year) {
      // The site's own start year, when it gives one ("since 1998", "established 2004").
      const said = extractText(pages[i]!.body).match(/\b(?:since|established|est\.?|founded)(?: in)? ((?:19|20)\d\d)\b/i)?.[1]
      age[i] = { registered: on, ...(said ? { founded: Number(said) } : {}) }
      read.proof.push('age')
      read.evidence.age = `First registered in ${year}${said ? `; the site says ${said}${Number(said) < year ? ', older than the domain, which is common' : ''}` : ''}`
    }
    if (item) {
      read.proof.push('wikidata')
      read.evidence.wikidata = `Wikidata item ${item.id}: “${item.label}”`
    }
  })

  // Your homepage's B2B read with the late reads added (they ran alongside everything above).
  const desk = b2b && reads[0] ? b2bOf(pages[0]!.body, pages[0]!.finalUrl).b2b : undefined
  const youB2b = desk && lateYou ? await withLateReads(desk, pages[0]!, lateYou.phone, lateYou.rendered) : desk

  const results: SiteResult[] = sites.map((s, i) => {
    const err = errors[i]
    const read = reads[i]
    return {
      domain: s.bare,
      links: linksOf(s.bare),
      opr: scores?.get(s.bare)?.score ?? null,
      linkingSites: linkingOf(s.bare),
      dr: drs.status === 'ok' ? (drs.dr.get(s.bare) ?? null) : null,
      ...(drs.status === 'ok' && drs.failed.has(s.bare) ? { drFailed: true } : {}),
      proof: read?.proof ?? null,
      ...(read?.unclear.length ? { unclear: read.unclear } : {}),
      ...(read?.trackLevel ? { trackLevel: read.trackLevel } : {}),
      ...(read?.freshLevel ? { freshLevel: read.freshLevel } : {}),
      ...(read?.reviewSiteCount ? { reviewSiteCount: read.reviewSiteCount } : {}),
      ...(read?.seen.length ? { seenCount: read.seen.length } : {}),
      ...(read ? { evidence: read.evidence } : {}),
      ...(read?.updated ? { updated: read.updated } : {}),
      ...(age[i] ? { age: age[i]! } : {}),
      ...(b2b && read ? (i === 0 ? (youB2b ? { b2b: youB2b } : {}) : b2bOf(pages[i]!.body, pages[i]!.finalUrl)) : {}),
      // Your own card gets the owner's wording; a rival's keeps the short one.
      ...(err ? { pageError: i === 0 && firstIsYou && pageFailed(pages[0]) ? yourPageError(pages[0], s.host) : err } : {}),
    }
  })

  return {
    checkedAt: new Date().toISOString(),
    asOf: opr.status === 'ok' ? opr.asOf : null,
    linksStatus: opr.status as LinksStatus,
    drStatus: drs.status as LinksStatus,
    results,
    /** Why the first site's homepage failed, in an owner's words (shown when there's nothing else). */
    yourError: pageFailed(pages[0]) ? yourPageError(pages[0], sites[0].host) : (errors[0] ?? null),
  }
}
