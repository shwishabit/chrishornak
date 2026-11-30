/* ── Authority Check: labelled fixture test ────────────────────────────────
 * Scores saved homepages with the live check code (src/lib/authority-read.ts)
 * and prints every check that disagrees with the hand label.
 *
 *   npx tsx scripts/ac-fixtures.mts record a.com b.com …   read each homepage ONCE (plus the extra reads
 *                                                          the check makes) and save it; skips saved sites
 *   npx tsx scripts/ac-fixtures.mts score [--out run.json] [--group holdout] [--save-baseline] [--gate] [--show-heldout]
 *                                                          score every labelled site (or one group) from the saved pages.
 *                                                          Groups: agency, pittsburgh (rules were tuned on these), holdout
 *                                                          (fresh sites when added; all groups have been tuned on since).
 *                                                          Per check: accuracy, precision, recall, on DEV and HELD-OUT
 *                                                          (split.json), and what moved since baseline.json.
 *                                                          --gate exits 1 when any check has more wrong cells than the
 *                                                          baseline; --save-baseline stores this run as the new baseline.
 *   npx tsx scripts/ac-fixtures.mts split                  pick the held-out set once (frozen after)
 *   npx tsx --test scripts/engine-pins.test.mts            pinned tests for known misses (no network)
 *   npx tsx scripts/ac-fixtures.mts refresh                 fetch ONLY the extra reads new code asks for that aren't saved
 *                                                          yet (e.g. About pages), once each; homepages are never re-read
 *   npx tsx scripts/ac-fixtures.mts findability [--out f.json] [--base g.json]
 *                                                          the same pages through the Findability Check; --base shows what moved
 *   npx tsx scripts/ac-fixtures.mts digest a.com            the page as a labeller reads it: text, links, images, schema
 *   npx tsx scripts/ac-fixtures.mts buttons a.com           every link, button and form in page order (zone, place, button
 *                                                          marks, inline-CSS fill, repeats): for the main-CTA labels
 *
 * Saved pages: scripts/ac-fixtures/pages/ (git-ignored: other people's HTML).
 * Labels: scripts/ac-fixtures/labels.json, rubric in scripts/ac-fixtures/RUBRIC.md.
 * No Ahrefs or Open PageRank calls, ever (Chris, 2026-10-02: keep Ahrefs use low);
 * authority scores are not part of this test.
 * Score never touches the network: a read the saved set doesn't have counts as
 * no answer and is printed as MISSING, so record it on purpose if it matters.
 * ─────────────────────────────────────────────────────────────────────── */

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import Module from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { FetchResult } from '../src/lib/fetch-guard'
import type { Reader } from '../src/lib/authority-read'
import type { ProofId } from '../src/lib/authority-check'

// fetch-guard.ts imports 'server-only' (a Next.js build guard, not an installed package): an empty module here.
const M = Module as unknown as { _load: (req: string, ...rest: unknown[]) => unknown }
const nodeLoad = M._load
M._load = function (req: string, ...rest: unknown[]) {
  return req === 'server-only' ? {} : nodeLoad.call(this, req, ...rest)
}
const { fetchPageWithRetry, pageErrorMessage } = await import('../src/lib/fetch-guard')
const { liveReader, MAX_HTML, readSite } = await import('../src/lib/authority-read')
const { PROOF_CHECKS, SHOWN_CHECKS, parseSite } = await import('../src/lib/authority-check')
const { extractText, findAboutPage, findJsonLdBlocks } = await import('../src/lib/proof-signals')
const { readB2bSignals } = await import('../src/lib/b2b-signals')
type SiteType = import('../src/lib/b2b-signals').SiteType
type CtaGoes = 'form' | 'booking' | 'checkout' | 'shop' | 'signup' | 'locations' | 'call' | 'contact' | 'info' | 'other'

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'ac-fixtures')
const PAGES = join(DIR, 'pages')

interface SavedPage {
  status: number
  finalUrl: string
  body: string
}
interface Fixture {
  domain: string
  fetchedAt: string
  home: SavedPage | null
  pages: Record<string, SavedPage | null>
  redirects: Record<string, string | null>
}
interface Label {
  group: string
  /** true = the site shows it · false = it doesn't · null = can't tell, not scored.
   *  `ask` and `siteType` (2026-11-19) are b2b-signals reads, scored beside the Authority Check. */
  expect: Partial<Record<ProofId, boolean | null>> & {
    ask?: boolean | null
    siteType?: SiteType | null
    /** Main CTA (2026-11-30, RUBRIC.md "Main CTA"): the button's words, where it leads, whether the words say what happens. */
    cta?: string | null
    ctaGoes?: CtaGoes | null
    ctaClear?: boolean | null
  }
  why?: Partial<Record<ProofId | B2bId | 'cta', string>>
}

const fileOf = (domain: string) => join(PAGES, `${domain}.json`)
const asResult = (p: SavedPage): FetchResult => ({ ...p, headers: new Headers(), responseTimeMs: 0 })
const load = (domain: string): Fixture => JSON.parse(readFileSync(fileOf(domain), 'utf8'))

/* ── record ─────────────────────────────────────────────────────────────── */

async function record(domains: string[]) {
  mkdirSync(PAGES, { recursive: true })
  for (const d of domains) {
    const site = parseSite(d)
    if (!site) {
      console.log(`${d}: not a web address`)
      continue
    }
    if (existsSync(fileOf(site.bare))) {
      console.log(`${site.bare}: already saved, skipped`)
      continue
    }
    const fx: Fixture = { domain: site.bare, fetchedAt: new Date().toISOString(), home: null, pages: {}, redirects: {} }
    const home = await fetchPageWithRetry(site.homepage, MAX_HTML)
    if (home) fx.home = { status: home.status, finalUrl: home.finalUrl, body: home.body }
    if (home && !pageErrorMessage(home, site.host)) {
      const recorder: Reader = {
        async page(url) {
          const r = await liveReader.page(url)
          fx.pages[url] = r ? { status: r.status, finalUrl: r.finalUrl, body: r.body } : null
          return r
        },
        async redirect(url) {
          return (fx.redirects[url] = await liveReader.redirect(url))
        },
      }
      await readSite(home, recorder)
    }
    writeFileSync(fileOf(site.bare), JSON.stringify(fx))
    const extra = Object.keys(fx.pages).length + Object.keys(fx.redirects).length
    console.log(`${site.bare}: ${home ? home.status : 'no answer'}, ${Math.round((home?.body.length ?? 0) / 1024)} KB, ${extra} extra read(s)`)
    await new Promise((r) => setTimeout(r, 500)) // one site at a time
  }
}

/* ── refresh: save the extra reads new code asks for ────────────────────────
 * When the check learns a new extra read (the About page, 2026-10-02), the
 * saved sites lack it. This replays every saved site and fetches ONLY the
 * reads that aren't saved yet, once each, then saves them. Homepages are
 * never fetched again.
 * ─────────────────────────────────────────────────────────────────────── */

async function refresh() {
  let fetched = 0
  for (const f of readdirSync(PAGES)) {
    const fx: Fixture = JSON.parse(readFileSync(join(PAGES, f), 'utf8'))
    if (!fx.home || pageErrorMessage(asResult(fx.home), fx.domain)) continue
    const added: string[] = []
    const reader: Reader = {
      async page(url) {
        if (url in fx.pages) return fx.pages[url] ? asResult(fx.pages[url]!) : null
        const r = await liveReader.page(url)
        fx.pages[url] = r ? { status: r.status, finalUrl: r.finalUrl, body: r.body } : null
        added.push(`${url} → ${r?.status ?? 'no answer'}`)
        return r
      },
      async redirect(url) {
        if (url in fx.redirects) return fx.redirects[url]
        const to = (fx.redirects[url] = await liveReader.redirect(url))
        added.push(`${url} → ${to ?? 'no answer'}`)
        return to
      },
    }
    await readSite(asResult(fx.home), reader, Date.parse(fx.fetchedAt) || Date.now(), Number.POSITIVE_INFINITY)
    if (!added.length) continue
    fetched += added.length
    writeFileSync(join(PAGES, f), JSON.stringify(fx))
    console.log(`${fx.domain}: ${added.join(' · ')}`)
    await new Promise((r) => setTimeout(r, 500)) // one site at a time
  }
  console.log(`\n${fetched} new read(s) saved`)
}

/* ── score ──────────────────────────────────────────────────────────────── */

function replayReader(fx: Fixture, missing: string[], skip?: string | null): Reader {
  return {
    async page(url) {
      if (url === skip) return null
      if (!(url in fx.pages)) {
        missing.push(`page ${url}`)
        return null
      }
      const p = fx.pages[url]
      return p ? asResult(p) : null
    },
    async redirect(url) {
      if (!(url in fx.redirects)) {
        missing.push(`redirect ${url}`)
        return null
      }
      return fx.redirects[url]
    },
  }
}

/* ── Dev and held-out (2026-11-18, research #7) ────────────────────────────
 * split.json freezes ~1 in 4 labelled sites per group as HELD-OUT: never read
 * while tuning. Score shows their numbers but hides their wrong cells and moved
 * words unless --show-heldout, so a fix is tuned on dev only and held-out is
 * the tripwire. Picked once by a hash of the domain (not by hand), then frozen;
 * sites used in the pinned tests (engine-pins.test.mts) stay in dev. New
 * labels go to dev unless added to the list on purpose.
 * ─────────────────────────────────────────────────────────────────────── */

type Split = 'dev' | 'heldout'
const SPLIT_FILE = join(DIR, 'split.json')
const BASELINE_FILE = join(DIR, 'baseline.json')
const PINNED_SITES = ['cts-pgh.com']

function makeSplit() {
  if (existsSync(SPLIT_FILE)) return console.log('split.json already exists: the held-out set is frozen. Delete it on purpose to re-pick.')
  const labels: Record<string, Label> = JSON.parse(readFileSync(join(DIR, 'labels.json'), 'utf8'))
  const byGroup = new Map<string, string[]>()
  for (const [d, l] of Object.entries(labels)) if (!PINNED_SITES.includes(d)) byGroup.set(l.group, [...(byGroup.get(l.group) ?? []), d])
  const hash = (d: string) => createHash('sha1').update(d).digest('hex')
  const heldout = [...byGroup.values()].flatMap((ds) => ds.sort((a, b) => (hash(a) < hash(b) ? -1 : 1)).slice(0, Math.round(ds.length / 4))).sort()
  writeFileSync(SPLIT_FILE, JSON.stringify({ note: 'Held-out sites: never read while tuning. Picked 2026-11-18 by sha1(domain), 1 in 4 per group; frozen.', heldout }, null, 1) + '\n')
  console.log(`${heldout.length} held-out sites written to split.json`)
}

const splitOf = (() => {
  let held: Set<string> | null = null
  return (domain: string): Split => {
    held ??= new Set(existsSync(SPLIT_FILE) ? (JSON.parse(readFileSync(SPLIT_FILE, 'utf8')).heldout as string[]) : [])
    return held.has(domain) ? 'heldout' : 'dev'
  }
})()

/** true positive / false positive / false negative / true negative; "positive" = the site shows it.
 *  uncYes / uncNo: the engine said unclear on a site labelled yes / no (not right, not wrong). */
interface Cells { tp: number; fp: number; fn: number; tn: number; uncYes: number; uncNo: number }
interface Baseline {
  savedAt: string
  note: string
  cells: Record<Split, Record<string, Cells>>
  /** Per site: the checks that passed, the ones unclear, the trade word, the ask words and site type the engine found. */
  sites: Record<string, { yes: string[]; unclear?: string[]; trade: string | null; ask?: string | null; siteType?: string }>
}

/* ── The ask and site type (2026-11-19, engine round 3) ────────────────────
 * Read by b2b-signals.ts on the saved homepage, as SGM's route does. `ask` is
 * judged against the LABELLED site type (a store's shop ask counts, as SGM's
 * directAskOf does), so an ask miss is never a site-type miss in disguise.
 * `siteType` is a yes/no on "store or software": tp = the right non-service
 * type, tn = service read as service, fn = a store/app read as service, fp =
 * a service read as a store/app or the wrong one. Unclear = the engine's own
 * `unclear` list (none until it has one).
 * ─────────────────────────────────────────────────────────────────────── */
type B2bId = 'ask' | 'siteType'
const B2B_IDS: B2bId[] = ['ask', 'siteType']
type B2bRead = ReturnType<typeof readB2bSignals> & { unclear?: string[] }
const askOf = (b: B2bRead, type: SiteType) => (type === 'ecommerce' ? b.shop ?? b.demo : b.demo)
const zero = (): Cells => ({ tp: 0, fp: 0, fn: 0, tn: 0, uncYes: 0, uncNo: 0 })
const wrongOf = (c: Cells) => c.fp + c.fn
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '—').padStart(5)
const tradeWord = (evidence?: string) => evidence?.match(/“([^”]+)”/)?.[1] ?? null

async function score(out?: string, group?: string, noAbout = false, opts: { save?: boolean; gate?: boolean; showHeld?: boolean } = {}) {
  const labels: Record<string, Label> = JSON.parse(readFileSync(join(DIR, 'labels.json'), 'utf8'))
  // The scored checks, then the "good to know" ones (shown on the page, labelled the same way).
  const proofIds = [...PROOF_CHECKS, ...SHOWN_CHECKS].map((c) => c.id)
  const ids: string[] = [...proofIds, ...B2B_IDS]
  const tally = Object.fromEntries(ids.map((id) => [id, { right: 0, falseNo: 0, falseYes: 0 }]))
  const cells: Record<Split, Record<string, Cells>> = {
    dev: Object.fromEntries(ids.map((id) => [id, zero()])),
    heldout: Object.fromEntries(ids.map((id) => [id, zero()])),
  }
  const sites: Baseline['sites'] = {}
  const wrong: string[] = []
  const unclearCells: string[] = []
  let heldWrong = 0
  const runs: Record<string, { proof: ProofId[] | null; evidence?: Record<string, string> }> = {}
  const notes: string[] = []

  for (const [domain, label] of Object.entries(labels)) {
    if (group && label.group !== group) continue
    const split = splitOf(domain)
    if (!existsSync(fileOf(domain))) {
      notes.push(`${domain}: no saved page`)
      continue
    }
    const fx = load(domain)
    if (!fx.home || pageErrorMessage(asResult(fx.home), domain)) {
      notes.push(`${domain}: homepage not readable (${fx.home?.status ?? 'no answer'}), not scored`)
      runs[domain] = { proof: null }
      continue
    }
    const missing: string[] = []
    // --no-about: as if the About page didn't answer, to measure what reading it adds.
    const skip = noAbout ? findAboutPage(fx.home.body, fx.home.finalUrl) : null
    // "Now" is the day the site was saved, so Recently updated doesn't drift as months pass.
    const savedAt = Date.parse(fx.fetchedAt) || Date.now()
    const read = await readSite(asResult(fx.home), replayReader(fx, missing, skip), savedAt, Number.POSITIVE_INFINITY)
    for (const m of missing) notes.push(`${domain}: MISSING ${m}`)
    runs[domain] = { proof: read.proof, evidence: read.evidence }
    const b2b: B2bRead = readB2bSignals(fx.home.body, fx.home.finalUrl)
    const labelType = label.expect.siteType ?? b2b.siteType
    const ask = askOf(b2b, labelType)
    sites[domain] = {
      yes: [...read.proof, ...(ask ? ['ask'] : [])].sort(),
      unclear: [...(read.unclear ?? []), ...(b2b.unclear ?? [])].sort(),
      trade: tradeWord(read.evidence.trade),
      ask: ask ?? null,
      siteType: b2b.siteType,
    }
    // One cell per labelled check: got / want as yes-no, the engine's evidence, and whether it said unclear.
    const verdicts: { id: string; want: boolean; got: boolean; unclear: boolean; evidence: string }[] = []
    for (const id of proofIds) {
      const want = label.expect[id]
      if (want === undefined || want === null) continue
      verdicts.push({ id, want, got: read.proof.includes(id), unclear: !!read.unclear?.includes(id), evidence: read.evidence[id] ?? '' })
    }
    if (typeof label.expect.ask === 'boolean')
      verdicts.push({ id: 'ask', want: label.expect.ask, got: !!ask, unclear: !ask && !!b2b.unclear?.includes('ask'), evidence: ask ? `“${ask}”` : b2b.askGuess ? `guess “${b2b.askGuess}”` : '' })
    const wantType = label.expect.siteType
    if (wantType) {
      const right = b2b.siteType === wantType
      // As yes/no on "store or software": a wrong non-service type is a false yes.
      const want = wantType !== 'service'
      verdicts.push({ id: 'siteType', want, got: right ? want : !want || b2b.siteType !== 'service', unclear: !!b2b.unclear?.includes('siteType'), evidence: `${b2b.siteType}${b2b.typeSignals.length ? ` (${b2b.typeSignals.join('; ')})` : ''}, label ${wantType}` })
    }
    for (const { id, want, got, unclear, evidence } of verdicts) {
      // Unclear is neither right nor wrong: its own column (on a "yes" label it costs half points in SGM).
      if (unclear) {
        cells[split][id][want ? 'uncYes' : 'uncNo']++
        if (split === 'dev' || opts.showHeld) unclearCells.push(`? ${id.padEnd(11)} ${domain.padEnd(28)} label ${want ? 'yes' : 'no'}: ${evidence}`)
        continue
      }
      cells[split][id][got ? (want ? 'tp' : 'fp') : want ? 'fn' : 'tn']++
      if (got === want) tally[id].right++
      else {
        tally[id][got ? 'falseYes' : 'falseNo']++
        if (split === 'heldout' && !opts.showHeld) {
          heldWrong++
          continue
        }
        const said = got ? `said yes: ${evidence || '(no evidence)'}` : `said no${id === 'siteType' ? `: ${evidence}` : ''}`
        const why = label.why?.[id as ProofId | B2bId]
        wrong.push(`${got ? '!' : '✕'} ${id.padEnd(11)} ${domain.padEnd(28)} ${said}${why ? `\n    label: ${why}` : ''}`)
      }
    }
  }

  console.log('\nCheck        right  false-no  false-yes')
  let r = 0, fn = 0, fy = 0
  for (const id of ids) {
    const t = tally[id]
    r += t.right; fn += t.falseNo; fy += t.falseYes
    console.log(`${id.padEnd(12)} ${String(t.right).padStart(5)}  ${String(t.falseNo).padStart(8)}  ${String(t.falseYes).padStart(9)}`)
  }
  console.log(`${'TOTAL'.padEnd(12)} ${String(r).padStart(5)}  ${String(fn).padStart(8)}  ${String(fy).padStart(9)}   (${((100 * r) / (r + fn + fy)).toFixed(1)}% right)`)

  // Per check, per split: accuracy, precision (of the yeses we gave, how many were right) and
  // recall (of the sites that show it, how many we found). n = labelled cells.
  const base: Baseline | null = !group && !noAbout && existsSync(BASELINE_FILE) ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) : null
  const nSites = (s: Split) => Object.keys(sites).filter((d) => splitOf(d) === s).length
  console.log(`\nPer check        DEV (${nSites('dev')} sites)                       HELD-OUT (${nSites('heldout')} sites)`)
  console.log(`  (acc / prec / recall over the cells that got a yes or no; unclear = said "unclear", label yes/no)`)
  console.log(`                 n   acc  prec  recall  wrong     unclear     n   acc  prec  recall  wrong     unclear`)
  const row = (c: Cells, b?: Cells) => {
    const n = c.tp + c.fp + c.fn + c.tn
    const d = b ? wrongOf(c) - wrongOf(b) : 0
    const delta = b && d ? ` (${d > 0 ? '+' : ''}${d})` : ''
    const unc = c.uncYes + c.uncNo ? `${c.uncYes}/${c.uncNo}` : '-'
    return `${String(n).padStart(3)} ${pct(c.tp + c.tn, n)} ${pct(c.tp, c.tp + c.fp)}  ${pct(c.tp, c.tp + c.fn)}  ${(String(wrongOf(c)) + delta).padEnd(9)} ${unc.padEnd(7)}`
  }
  const sum = (list: Cells[]) => list.reduce((t, c) => ({ tp: t.tp + c.tp, fp: t.fp + c.fp, fn: t.fn + c.fn, tn: t.tn + c.tn, uncYes: t.uncYes + (c.uncYes ?? 0), uncNo: t.uncNo + (c.uncNo ?? 0) }), zero())
  const totals = (s: Split) => sum(ids.map((id) => cells[s][id]))
  const baseTotals = (s: Split) => base && sum(ids.map((id) => base.cells[s][id] ?? zero()))
  for (const id of ids) console.log(`${id.padEnd(15)} ${row(cells.dev[id], base?.cells.dev[id])}   ${row(cells.heldout[id], base?.cells.heldout[id])}`)
  console.log(`${'ALL'.padEnd(15)} ${row(totals('dev'), baseTotals('dev') ?? undefined)}   ${row(totals('heldout'), baseTotals('heldout') ?? undefined)}`)

  console.log(`\nWrong cells, dev${opts.showHeld ? ' + held-out' : ''} (✕ = missed, ! = passed but not there):\n${wrong.join('\n')}`)
  if (heldWrong) console.log(`(+ ${heldWrong} held-out wrong cell(s), hidden: held-out is never read while tuning. --show-heldout shows them.)`)
  if (unclearCells.length) console.log(`\nUnclear cells:\n${unclearCells.join('\n')}`)

  // What moved since the stored baseline: yes/no flips and the trade word, site by site.
  let regressed = false
  if (base) {
    const moved: string[] = []
    let heldMoved = 0
    for (const [d, now] of Object.entries(sites)) {
      const was = base.sites[d]
      if (!was) continue
      const lines = [
        ...now.yes.filter((id) => !was.yes.includes(id)).map((id) => `now yes ${id}`),
        ...was.yes.filter((id) => !now.yes.includes(id)).map((id) => (now.unclear?.includes(id) ? `now unclear ${id}` : `now no  ${id}`)),
        ...(now.unclear ?? []).filter((id) => !(was.unclear ?? []).includes(id) && !was.yes.includes(id)).map((id) => `now unclear ${id}`),
        ...(now.trade !== was.trade ? [`trade word “${was.trade ?? '-'}” → “${now.trade ?? '-'}”`] : []),
        ...('ask' in was && now.ask !== was.ask ? [`ask “${was.ask ?? '-'}” → “${now.ask ?? '-'}”`] : []),
        ...(was.siteType && now.siteType !== was.siteType ? [`site type ${was.siteType} → ${now.siteType}`] : []),
      ]
      if (!lines.length) continue
      if (splitOf(d) === 'heldout' && !opts.showHeld) heldMoved++
      else moved.push(`${d}: ${lines.join(' · ')}`)
    }
    console.log(`\nMoved since the baseline (${base.savedAt}):\n${moved.join('\n') || '(nothing on dev)'}`)
    if (heldMoved) console.log(`(+ ${heldMoved} held-out site(s) moved, hidden)`)
    for (const s of ['dev', 'heldout'] as Split[])
      for (const id of ids) {
        const b = base.cells[s][id]
        if (b && wrongOf(cells[s][id]) > wrongOf(b)) {
          regressed = true
          console.log(`GATE: ${id} on ${s} has ${wrongOf(cells[s][id])} wrong cell(s), baseline ${wrongOf(b)}`)
        }
        // A pass that turns "unclear" is a soft miss (half points in SGM): it is not a wrong cell, so
        // without this a change could turn misses into unclears and still pass (audit 2026-11-19).
        if (b && cells[s][id].uncYes > (b.uncYes ?? 0)) {
          regressed = true
          console.log(`GATE: ${id} on ${s} has ${cells[s][id].uncYes} "yes" site(s) marked unclear, baseline ${b.uncYes ?? 0}: check them, then --save-baseline if right`)
        }
      }
    if (!regressed) console.log('\nGATE: no check lost accuracy against the baseline.')
  } else if (opts.gate) {
    console.log('\nGATE: no baseline to compare (or --group / --no-about set). Run score --save-baseline first.')
    regressed = true
  }

  ctaReport(labels, sites, opts.showHeld)

  if (notes.length) console.log(`\nNotes:\n${notes.join('\n')}`)
  if (out) writeFileSync(out, JSON.stringify(runs, null, 1))
  if (opts.save) {
    if (group || noAbout) throw new Error('--save-baseline needs a full run (no --group, no --no-about)')
    const b: Baseline = { savedAt: new Date().toLocaleDateString('en-CA'), note: 'ac-fixtures score baseline: per check per split, plus each site’s yeses and trade word. score --gate fails when a check gets more wrong cells than this.', cells, sites }
    writeFileSync(BASELINE_FILE, JSON.stringify(b, null, 1) + '\n')
    console.log(`\nBaseline saved to ${BASELINE_FILE}`)
  }
  if (opts.gate && regressed) process.exitCode = 1
}

/* ── Main CTA (2026-11-30, button-first CTA) ───────────────────────────────
 * Chris-checked `cta` labels against the engine's pick (today: the ask words
 * b2b-signals finds; later: the button-first pick). Report only, not gated
 * and not in the baseline yet. Labels whose why.cta says "NOT in the saved
 * code" are counted apart: only the browser read can find them.
 *   found  = the engine has a pick when the label has a button, none when not
 *   same   = the pick is the labelled button (words match, either contains the other)
 * ─────────────────────────────────────────────────────────────────────── */

const ctaWords = (s: string) => s.toLowerCase().replace(/&#0?39;|&rsquo;|[’']/g, "'").replace(/[^a-z0-9']+/g, ' ').trim()

function ctaReport(labels: Record<string, Label>, sites: Baseline['sites'], showHeld = false) {
  const t = { Dev: { found: 0, missed: 0, extra: 0, none: 0, same: 0, other: 0 }, 'Held-out': { found: 0, missed: 0, extra: 0, none: 0, same: 0, other: 0 } }
  const lines: string[] = []
  let browserOnly = 0
  let heldHidden = 0
  for (const [d, l] of Object.entries(labels)) {
    if (!('cta' in l.expect) || !sites[d]) continue
    if (/NOT in the saved code/.test(l.why?.cta ?? '')) {
      browserOnly++
      continue
    }
    const split = splitOf(d) === 'dev' ? 'Dev' : 'Held-out'
    const c = t[split]
    const want = l.expect.cta ?? null
    const got = sites[d].ask ?? null
    let line = ''
    if (!want && !got) c.none++
    else if (!want) {
      c.extra++
      line = `! cta  ${d.padEnd(28)} engine “${got}”, label: no button`
    } else if (!got) {
      c.missed++
      line = `✕ cta  ${d.padEnd(28)} engine none, label “${want}” (${l.expect.ctaGoes})`
    } else {
      c.found++
      const [a, b] = [ctaWords(got), ctaWords(want)]
      if (a && b && (a.includes(b) || b.includes(a))) c.same++
      else {
        c.other++
        line = `≠ cta  ${d.padEnd(28)} engine “${got}”, label “${want}” (${l.expect.ctaGoes})`
      }
    }
    if (!line) continue
    if (split === 'Held-out' && !showHeld) heldHidden++
    else lines.push(line)
  }
  console.log('\nMain CTA (label = Chris-checked main button; engine = today’s ask pick)')
  console.log('             has button: found  missed   no button: right  extra   same button   other button')
  for (const [name, c] of Object.entries(t)) {
    const withBtn = c.found + c.missed
    console.log(`${name.padEnd(12)} ${String(withBtn).padStart(10)}: ${String(c.found).padStart(5)}  ${String(c.missed).padStart(6)}  ${String(c.none + c.extra).padStart(10)}: ${String(c.none).padStart(5)}  ${String(c.extra).padStart(5)}   ${String(c.same).padStart(4)} ${pct(c.same, withBtn)}    ${String(c.other).padStart(4)}`)
  }
  console.log(`(+ ${browserOnly} label(s) only the browser can see: button not in the saved code)`)
  console.log(`\nMain CTA misses, dev${showHeld ? ' + held-out' : ''} (✕ = no pick, ≠ = another button, ! = pick on a page with no button):\n${lines.join('\n') || '(none)'}`)
  if (heldHidden) console.log(`(+ ${heldHidden} held-out miss(es), hidden)`)
}

/* ── digest ─────────────────────────────────────────────────────────────── */

/** What a labeller needs, without the page's scripts and styles. */
function digest(domain: string) {
  const fx = load(domain)
  if (!fx.home) return console.log('no homepage saved')
  const html = fx.home.body
  const strip = (s: string) => s.replace(/<!--[\s\S]*?-->/g, ' ')
  const lines: string[] = [`# ${domain} · ${fx.home.status} · ${fx.home.finalUrl} · saved ${fx.fetchedAt}`]
  lines.push('\n## Visible text\n' + extractText(strip(html)))
  // Attribute values with or without quotes (minified pages drop them: smartsites.com, pghdma.com).
  const attr = (tag: string, n: string) =>
    tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'))?.slice(1).find((v) => v !== undefined) ?? ''
  lines.push('\n## Links (href | words)')
  for (const m of html.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi))
    if (attr(m[1], 'href')) lines.push(`${attr(m[1], 'href').slice(0, 140)} | ${extractText(m[2]).slice(0, 80)}`)
  lines.push('\n## Images (src | alt | title)')
  for (const m of html.matchAll(/<img\b[^>]*>/gi))
    lines.push(`${(attr(m[0], 'src') || attr(m[0], 'data-src')).slice(0, 140)} | ${attr(m[0], 'alt')} | ${attr(m[0], 'title')}`)
  lines.push('\n## JSON-LD')
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))
    if (/ld\+json/i.test(attr(`<x ${m[1]}>`, 'type'))) lines.push(m[2].replace(/\s+/g, ' ').slice(0, 4000))
  for (const [url, p] of Object.entries(fx.pages)) lines.push(`\n## Extra page ${url} · ${p?.status ?? 'no answer'}\n${p ? extractText(strip(p.body)).slice(0, 6000) : ''}`)
  for (const [url, to] of Object.entries(fx.redirects)) lines.push(`\n## Short link ${url} → ${to ?? 'no answer'}`)
  console.log(lines.join('\n'))
}

/* ── buttons (2026-11-30, button-first CTA labels) ─────────────────────────
 * Every link, button and form on the saved homepage in PAGE ORDER, not
 * ranked, so a labeller picks the main CTA by look and place, not by what the
 * engine would pick. Per item: where it sits (header / nav / footer / body,
 * from tags, roles and site-wide class names), how far down the visible text
 * it starts, button marks in the code, a fill or border the page's own inline
 * CSS gives it (external CSS is not saved), where it goes, and how often the
 * same words or link repeat. Saved code only: no network.
 * ─────────────────────────────────────────────────────────────────────── */

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line', 'polygon', 'use', 'stop'])
const BTN_CLASS_RE = /btn|button|cta/i
const FILL_DECL_RE = /(?:^|;|\s)(?:background(?:-color)?\s*:\s*(?!\s*(?:transparent|none|inherit|initial|unset)\b)[^;]+|border(?:-width)?\s*:\s*(?!\s*(?:none|0(?:px)?\b))[^;]+)/i

function buttons(domain: string) {
  const fx = load(domain)
  if (!fx.home) return console.log('no homepage saved')
  const html = fx.home.body
  const pageUrl = fx.home.finalUrl
  const host = new URL(pageUrl).hostname.replace(/^www\./, '')
  const attr = (tag: string, n: string) =>
    tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'))?.slice(1).find((v) => v !== undefined) ?? ''

  // Classes the page's own CSS paints (fill or border): the code fallback for "looks like a button".
  const painted = new Set<string>()
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n')
  for (const r of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!FILL_DECL_RE.test(r[2])) continue
    for (const sel of r[1].split(',')) {
      const subject = sel.trim().split(/\s+|>|\+|~/).filter(Boolean).pop() ?? ''
      for (const c of subject.matchAll(/\.([\w-]+)/g)) painted.add(c[1])
    }
  }

  // One pass over the tags: a stack tells the zone; visible text before each item tells how far down it is.
  type Zone = 'header' | 'nav' | 'footer' | null
  const zoneOf = (tag: string, open: string): Zone => {
    // Page-wide wrappers carry theme words ("footer-widgets" on ignitevisibility.com's <body>): never a zone.
    if (tag === 'html' || tag === 'body' || tag === 'main') return null
    const role = attr(open, 'role').toLowerCase()
    const names = `${attr(open, 'class')} ${attr(open, 'id')}`
    // Footer from whole class / id names only ("site-footer", "footer-v2"), never a part:
    // a form's own "gform-footer" box (smartsites.com) is not the page footer.
    const tokens = names.split(/\s+/).filter(Boolean)
    const whole = (word: string) => new RegExp(`^((site|page|global|main|ss)[-_]?)?${word}([-_]?(v\\d+|wrap|wrapper|area|container|main|widgets|section|inner|outer|top|bottom))?$|^elementor-location-${word}$`, 'i')
    if (tag === 'footer' || role === 'contentinfo' || tokens.some((t) => whole('footer').test(t))) return 'footer'
    if (tag === 'nav' || role === 'navigation' || /(^|[\s_-])(nav|navbar|navigation|menu)([\s_-]|$)/i.test(names)) return 'nav'
    // Header stays loose ("header-actions" holds bigriveryoga.com's "Book Now" pill): a header button counts anyway.
    if (tag === 'header' || role === 'banner' || /(^|[\s_-])((site|page|global|main)-?)?header([\s_-]|$)|masthead|location-header/i.test(names)) return 'header'
    return null
  }
  interface Item { kind: 'link' | 'button' | 'form'; at: number; zone: string; open: string; text: string; href: string; marks: string[]; extra: string }
  const items: Item[] = []
  const stack: { tag: string; zone: Zone }[] = []
  let textLen = 0
  let inBody = !/<body\b/i.test(html)
  // A tag ends at the first ">" outside quotes: thriveagency.com's hero button has "<img …>" inside a data- attribute.
  const TOKEN_RE = /<!--[\s\S]*?-->|<(script|style|noscript|template|svg)\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</g
  for (const m of html.matchAll(TOKEN_RE)) {
    const tok = m[0]
    if (m[1]) continue
    if (!m[2]) {
      // Menu text is not counted: a big drop-down menu would push the hero far down the count (singlegrain.com).
      if (inBody && !tok.startsWith('<') && !stack.some((s) => s.zone === 'nav')) textLen += tok.replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').trim().length
      continue
    }
    const tag = m[2].toLowerCase()
    if (tok.startsWith('</')) {
      const i = stack.map((s) => s.tag).lastIndexOf(tag)
      if (i >= 0) stack.length = i
      continue
    }
    if (tag === 'body') inBody = true
    const zoneHere = (): string => {
      const z = [...stack].reverse().find((s) => s.zone)?.zone
      return z ?? 'body'
    }
    const role = attr(tok, 'role').toLowerCase()
    const isButton = tag === 'button' || (tag === 'input' && /^(submit|button)$/i.test(attr(tok, 'type'))) || role === 'button'
    if (inBody && (tag === 'a' || isButton)) {
      const rest = html.slice((m.index ?? 0) + tok.length)
      // The element's inside up to its own close tag (counting nested same-name tags: a role=button <div> holds divs).
      let close = -1
      if (tag !== 'input') {
        let depth = 0
        for (const t of rest.slice(0, 8000).matchAll(new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi'))) {
          if (!t[1]) depth++
          else if (depth-- === 0) {
            close = t.index ?? -1
            break
          }
        }
      }
      const inner = rest.slice(0, close >= 0 ? close : 300)
      const innerImgAlt = inner.match(/<img\b[^>]*>/i)?.[0]
      const text = (
        (tag === 'input' ? attr(tok, 'value') : extractText(inner)) ||
        attr(tok, 'aria-label') ||
        attr(tok, 'title') ||
        (innerImgAlt ? `[img ${attr(innerImgAlt, 'alt') || attr(innerImgAlt, 'src').split('/').pop()}]` : '')
      ).replace(/\s+/g, ' ').trim()
      const cls = attr(tok, 'class')
      const marks: string[] = []
      if (tag === 'button' || tag === 'input') marks.push(tag === 'input' ? 'submit' : 'button-tag')
      if (role === 'button') marks.push('role=button')
      if (BTN_CLASS_RE.test(cls)) marks.push('btn-class')
      if (/\sdata-[\w-]*cta[\w-]*/i.test(tok)) marks.push('data-cta')
      if (cls.split(/\s+/).some((c) => painted.has(c)) || FILL_DECL_RE.test(attr(tok, 'style'))) marks.push('css-fill')
      // Utility classes (Tailwind and kin): a fill or border plus padding is a drawn button.
      else if (/(^|\s)(\w+:)?(bg-(?!transparent|none|opacity|clip|cover|contain|center|no-repeat|fixed|gradient|left|right|top|bottom)[\w-[\]#/.]+|border(-\d)?)(\s|$)/.test(cls) && /(^|\s)(\w+:)?(px|py|p)-[\d[]/.test(cls)) marks.push('utility-fill')
      items.push({ kind: tag === 'a' && !isButton ? 'link' : 'button', at: textLen, zone: zoneHere(), open: tok, text, href: attr(tok, 'href'), marks, extra: cls ? `class: ${cls.slice(0, 80)}` : '' })
    }
    if (inBody && tag === 'form') {
      const end = html.slice(m.index ?? 0).search(/<\/form\s*>/i)
      const body = end > 0 ? html.slice(m.index ?? 0, (m.index ?? 0) + end) : ''
      const fields = [...body.matchAll(/<(input|textarea|select)\b[^>]*>/gi)].filter((f) => !/type\s*=\s*["']?(hidden|submit|button)/i.test(f[0]))
      const kinds = fields.map((f) => (f[1].toLowerCase() === 'input' ? attr(f[0], 'type') || 'text' : f[1].toLowerCase()))
      items.push({ kind: 'form', at: textLen, zone: zoneHere(), open: tok, text: '', href: attr(tok, 'action'), marks: [], extra: `${fields.length} field(s): ${kinds.join(', ')}` })
    }
    if (!VOID_TAGS.has(tag) && !tok.endsWith('/>')) stack.push({ tag, zone: zoneOf(tag, tok) })
  }

  const goes = (raw: string) => {
    const href = raw.replace(/&colon;/gi, ':').replace(/&sol;/gi, '/').replace(/&period;/gi, '.').replace(/&amp;/gi, '&')
    if (!href) return '(no link)'
    if (/^tel:/i.test(href)) return `call ${href.slice(4)}`
    if (/^mailto:/i.test(href)) return `email ${href.slice(7, 60)}`
    if (/^(javascript:|#$)/i.test(href)) return '(script)'
    if (href.startsWith('#')) return `this page ${href}`
    try {
      const u = new URL(href, pageUrl)
      const h = u.hostname.replace(/^www\./, '')
      return h === host || h.endsWith(`.${host}`) ? `${u.pathname}${u.search}`.slice(0, 90) : `${h}${u.pathname}`.slice(0, 90)
    } catch {
      return href.slice(0, 90)
    }
  }
  const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const total = Math.max(textLen, 1)
  console.log(`# ${domain} · ${pageUrl} · ${items.length} items · ${total} visible chars, menu text not counted (first screen ≈ the first 300–600 chars)`)
  console.log(`# marks: button-tag / submit / role=button / btn-class / data-cta = code says button; css-fill = the page's inline CSS paints it; utility-fill = bg-/border + padding classes`)
  items.forEach((it, i) => {
    const where = `@${String(Math.round((100 * it.at) / total)).padStart(2)}% ${String(it.at).padStart(5)}c`
    if (it.kind === 'form') return console.log(`${String(i + 1).padStart(3)} ${where} [${it.zone}] FORM → ${goes(it.href)} · ${it.extra}`)
    const sameText = it.text ? items.filter((x) => x.kind !== 'form' && key(x.text) === key(it.text)).length : 0
    const sameHref = it.href && !it.href.startsWith('#') ? items.filter((x) => x.href === it.href).length : 0
    const rep = [sameText > 1 ? `words×${sameText}` : '', sameHref > 1 ? `link×${sameHref}` : ''].filter(Boolean).join(' ')
    console.log(`${String(i + 1).padStart(3)} ${where} [${it.zone}] ${it.marks.length ? `BTN(${it.marks.join(',')})` : 'link'} “${it.text.slice(0, 70)}” → ${goes(it.href)}${rep ? ` · ${rep}` : ''}${it.marks.length ? ` · ${it.extra}` : ''}`)
  })
}

/* ── findability ────────────────────────────────────────────────────────────
 * The shared rules (proof-signals.ts) also score the Findability Check, so
 * every change there is measured here too: each saved homepage through
 * parseAudit, with robots / sitemap / llms.txt / CSS left empty (the same
 * for every run, so only the change shows). --base compares with a saved run.
 * ─────────────────────────────────────────────────────────────────────── */

async function findability(out?: string, base?: string) {
  const { parseAudit } = await import('../src/lib/audit-parser')
  const { computeOverallScore } = await import('../src/lib/audit-scoring')
  type Run = Record<string, { overall: number; items: Record<string, string> }>
  const run: Run = {}
  for (const f of readdirSync(PAGES)) {
    const fx: Fixture = JSON.parse(readFileSync(join(PAGES, f), 'utf8'))
    if (!fx.home || pageErrorMessage(asResult(fx.home), fx.domain)) continue
    const parsed = parseAudit({
      url: fx.home.finalUrl,
      requestedUrl: `https://${fx.domain}/`,
      html: fx.home.body,
      robotsTxt: '',
      sitemapXml: '',
      llmsTxt: '',
      headers: {},
      statusCode: fx.home.status,
      isHttps: fx.home.finalUrl.startsWith('https'),
      responseTimeMs: 500,
    })
    const cats = parsed.categories.map((c) => ({ name: c.name, items: c.items })) as Parameters<typeof computeOverallScore>[0]
    const items: Record<string, string> = {}
    for (const c of parsed.categories) for (const it of c.items) items[`${c.name} / ${it.label}`] = `${it.status}: ${it.value}`
    run[fx.domain] = { overall: computeOverallScore(cats), items }
  }
  if (out) writeFileSync(out, JSON.stringify(run, null, 1))
  if (!base) {
    for (const [d, r] of Object.entries(run)) console.log(`${String(r.overall).padStart(3)}  ${d}`)
    return
  }
  const before: Run = JSON.parse(readFileSync(base, 'utf8'))
  let moved = 0
  for (const [d, r] of Object.entries(run)) {
    const b = before[d]
    if (!b) continue
    const changed = Object.keys(r.items).filter((k) => r.items[k] !== b.items[k])
    if (!changed.length && r.overall === b.overall) continue
    moved++
    console.log(`${d}: ${b.overall} → ${r.overall}`)
    for (const k of changed) console.log(`    ${k}\n      was ${b.items[k] ?? '-'}\n      now ${r.items[k]}`)
  }
  console.log(`\n${moved} of ${Object.keys(run).length} sites changed on Findability`)
}

/* ── main ───────────────────────────────────────────────────────────────── */

const [cmd, ...args] = process.argv.slice(2)
const flag = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
if (cmd === 'record') await record(args)
else if (cmd === 'score')
  await score(flag('--out'), flag('--group'), args.includes('--no-about'), {
    save: args.includes('--save-baseline'),
    gate: args.includes('--gate'),
    showHeld: args.includes('--show-heldout'),
  })
else if (cmd === 'split') makeSplit()
else if (cmd === 'refresh') await refresh()
else if (cmd === 'findability') await findability(flag('--out'), flag('--base'))
else if (cmd === 'digest') for (const d of args) digest(d)
else if (cmd === 'buttons') for (const d of args) buttons(d)
else if (cmd === 'list') console.log(readdirSync(PAGES).map((f) => f.replace(/\.json$/, '')).join('\n'))
else console.log('Use: record <domains…> | score [--out file] | findability [--out file] [--base file] | digest <domain> | list')
