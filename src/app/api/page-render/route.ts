/* ── Page render: what a browser shows, for the next-step read (2026-11-20) ──
 * GET /api/page-render?url=  (keyed callers only: SGM's server and the Authority Check route)
 *
 * The page code misses asks that scripts add: sdecpas.com's "Let's talk" box in the corner
 * scored Decide 0/20. One headless Chrome visit (open source, free; no paid browser service):
 * open the page, let scripts run ~5 s, then list every visible link and button, inside shadow
 * roots and same-site frames too, with "fixed" for boxes that stay on screen. Also the script,
 * frame and request URLs it loaded, for chat and booking boxes. Images, media and fonts are
 * never downloaded. Requests to private addresses are refused (SSRF).
 * Answers { url, clicks, urls, ms } or { error }. No scores: b2b-signals reads the result.
 * ─────────────────────────────────────────────────────────────────────── */

import { NextResponse, after, type NextRequest } from 'next/server'
import { checkHost, hasCheckKey } from '@/lib/fetch-guard'
import type { RenderedRead } from '@/lib/b2b-signals'

export const runtime = 'nodejs'
export const maxDuration = 25

/** Whole visit, launch to answer. The Authority Check waits at most this long. */
const VISIT_MS = 15_000
const GOTO_MS = 9_000
/** Time for scripts and Tag Manager to add their boxes after the page loads. */
const SETTLE_MS = 5_000
/** Part of SETTLE_MS spent after the one mouse move + scroll, for scripts that load on the first move. */
const WAKE_WAIT_MS = 3_000
const MAX_CLICKS = 300
const MAX_URLS = 400
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36 (compatible; SiteCheck/1.0; +https://chrishornak.com/audit)'
const PRIVATE_HOST_RE = /^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|\[?f[cd])/i
const PRIVATE_URL_PATTERNS = ['localhost', '127.', '10.', '192.168.', '169.254.', '0.0.0.0', '[::1]', ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.`)]
  .flatMap((h) => [`http://${h}*`, `https://${h}*`])
const HEAVY_URL_PATTERNS = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg', 'ico', 'woff', 'woff2', 'ttf', 'otf', 'mp4', 'webm', 'mp3'].flatMap((x) => [`*.${x}`, `*.${x}?*`])
// Local testing of fixture pages only (never on Vercel).
const allowLocal = () => !process.env.VERCEL && process.env.ALLOW_LOCAL_RENDER === '1'

export async function GET(request: NextRequest) {
  if (!hasCheckKey(request.headers)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const raw = request.nextUrl.searchParams.get('url') ?? ''
  let url: URL
  try {
    url = new URL(raw)
    if (!/^https?:$/.test(url.protocol)) throw new Error('protocol')
  } catch {
    return NextResponse.json({ error: 'Send a full web address.' }, { status: 400 })
  }
  if (!allowLocal() && (PRIVATE_HOST_RE.test(url.hostname) || (await checkHost(url.hostname)) !== 'ok')) {
    return NextResponse.json({ error: 'Cannot open that address.' }, { status: 400 })
  }
  try {
    return NextResponse.json(await render(url.toString()))
  } catch (e) {
    console.error('page-render failed:', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'The browser could not open this page.' }, { status: 502 })
  }
}

async function launch() {
  const puppeteer = (await import('puppeteer-core')).default
  if (process.env.VERCEL) {
    const chromium = (await import('@sparticuz/chromium')).default
    return puppeteer.launch({ args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }), executablePath: await chromium.executablePath(), headless: 'shell' })
  }
  const local = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  return puppeteer.launch({ executablePath: local, headless: true })
}

async function render(target: string): Promise<RenderedRead & { url: string; ms: number }> {
  const started = Date.now()
  const browser = await launch()
  const stop = setTimeout(() => browser.close().catch(() => {}), VISIT_MS)
  try {
    const page = await browser.newPage()
    await page.setUserAgent(UA)
    await page.setViewport({ width: 1366, height: 900 })
    const urls = new Set<string>()
    // Chrome's own block list, not request interception: interception made swiftgrowth.marketing
    // load in 12.5 s instead of 3 s (2026-11-20). Private addresses and heavy files never load.
    const cdp = await page.createCDPSession()
    await cdp.send('Network.enable')
    await cdp.send('Network.setBlockedURLs', { urls: [...(allowLocal() ? [] : PRIVATE_URL_PATTERNS), ...HEAVY_URL_PATTERNS] })
    page.on('request', (req) => {
      const u = req.url()
      if (urls.size < MAX_URLS && /^https?:/.test(u)) urls.add(u.slice(0, 300))
    })
    await page.goto(target, { waitUntil: 'domcontentloaded', timeout: GOTO_MS })
    const wait = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, Math.min(ms, VISIT_MS - (Date.now() - started) - 1_500))))
    await wait(SETTLE_MS - WAKE_WAIT_MS)
    // Many sites load analytics, ad pixels and chat on the visitor's first move (Speranza: GA4 + Clarity on the first
    // scroll / mouse move / tap / key, 2026-12-09), so a still browser saw "no analytics". Act like a visitor: move the
    // mouse and scroll a little (never a click or key), twice in case the page's listeners were not ready the first
    // time, then back to the top so the links and boxes are read from the same spot as before. Same total wait as before.
    const nudge = async (x: number, y: number, down: number) => {
      await page.mouse.move(x, y, { steps: 4 }).catch(() => {})
      await page.evaluate((d) => window.scrollBy(0, d), down).catch(() => {})
    }
    await nudge(683, 450, 600)
    await wait(WAKE_WAIT_MS / 2)
    await nudge(500, 300, 400)
    await wait(WAKE_WAIT_MS / 2)
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {})
    await wait(300)
    const seen = await page.evaluate(collect, MAX_CLICKS)
    for (const u of seen.frames) if (urls.size < MAX_URLS) urls.add(u.slice(0, 300))
    return { url: page.url(), clicks: seen.clicks, urls: [...urls], ms: Date.now() - started }
  } finally {
    clearTimeout(stop)
    // Closing can take seconds (8–10 s on Windows): answer first, close after the response.
    after(() => browser.close().catch(() => {}))
  }
}

/** Runs inside the page: visible links and buttons (shadow roots and same-site frames too), and frame URLs. */
function collect(max: number): { clicks: RenderedRead['clicks']; frames: string[] } {
  const clicks: RenderedRead['clicks'] = []
  const frames: string[] = []
  const SEL = 'a[href], button, [role="button"], input[type="submit"], input[type="button"], [onclick]'
  const fixedUp = (el: Element | null): boolean => {
    for (let e = el; e; e = e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null)) {
      const p = getComputedStyle(e).position
      if (p === 'fixed' || p === 'sticky') return true
    }
    return false
  }
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return false
    const s = getComputedStyle(el)
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05
  }
  // How a click is painted (2026-11-30, button-first CTA): 'fill' = a colored box that differs from what is
  // behind it, 'line' = an outlined box, 'text' = plain words. The box can be the link, its only child
  // (<a><span class="btn">) or its parent (<div class="btn"><a>), when they cover the same area.
  const alpha = (c: string) => {
    const m = c.match(/rgba?\(([^)]+)\)/)
    if (!m) return c === 'transparent' ? 0 : 1
    const p = m[1].split(/[,\s/]+/).filter(Boolean)
    return p.length >= 4 ? Number(p[3]) : 1
  }
  const behind = (el: Element): string => {
    for (let e = el.parentElement; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor
      if (alpha(c) > 0.5) return c
    }
    return 'rgb(255, 255, 255)'
  }
  const paint = (el: Element): 'fill' | 'line' | null => {
    const s = getComputedStyle(el)
    if (/gradient/.test(s.backgroundImage)) return 'fill'
    if (alpha(s.backgroundColor) > 0.5 && s.backgroundColor !== behind(el)) return 'fill'
    const sides = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat)
    if (sides.every((x) => x >= 1) && alpha(s.borderTopColor) > 0.3 && s.borderTopStyle !== 'none') return 'line'
    return null
  }
  const same = (a: Element, b: Element) => {
    const x = a.getBoundingClientRect()
    const y = b.getBoundingClientRect()
    return x.width * x.height > 0 && Math.min(x.width * x.height, y.width * y.height) / Math.max(x.width * x.height, y.width * y.height) > 0.8
  }
  const lookOf = (el: Element): 'fill' | 'line' | 'text' => {
    const near = [el, ...(el.children.length === 1 ? [el.children[0]] : []), ...(el.parentElement && el.parentElement.children.length === 1 ? [el.parentElement] : [])]
    let best: 'fill' | 'line' | null = null
    for (const e of near) {
      if (e !== el && !same(e, el)) continue
      const p = paint(e)
      if (p === 'fill') return 'fill'
      best ??= p
    }
    return best ?? 'text'
  }
  const walk = (root: Document | ShadowRoot, depth: number) => {
    if (depth > 4) return
    for (const el of Array.from(root.querySelectorAll(SEL))) {
      if (clicks.length >= max) return
      if (!visible(el)) continue
      const h = el as HTMLElement & { value?: string; href?: string }
      const text = (h.innerText || h.getAttribute('aria-label') || h.value || h.title || '').replace(/\s+/g, ' ').trim().slice(0, 80)
      const href = el.tagName === 'A' ? el.getAttribute('href') : null
      if (!text && !href) continue
      const r = el.getBoundingClientRect()
      clicks.push({
        text,
        href: href ? new URL(href, location.href).toString().slice(0, 300) : null,
        fixed: fixedUp(el),
        y: Math.round(r.top + scrollY),
        w: Math.round(r.width),
        h: Math.round(r.height),
        look: lookOf(el),
      })
    }
    for (const el of Array.from(root.querySelectorAll('*'))) if (el.shadowRoot) walk(el.shadowRoot, depth + 1)
    for (const f of Array.from(root.querySelectorAll('iframe'))) {
      if (f.src) frames.push(f.src)
      try { if (f.contentDocument) walk(f.contentDocument, depth + 1) } catch { /* another site's frame */ }
    }
  }
  walk(document, 0)
  return { clicks, frames }
}
