/* ── Page buttons (2026-11-30, button-first CTA) ───────────────────────────
 * Every link, button and form on a homepage in PAGE ORDER, read from the
 * code the way a visitor sees the page: where it sits (header / nav / footer
 * / body, from tags, roles and site-wide class names), how far down the
 * visible text it starts (menu text not counted), the marks that make it look
 * like a button (button tag, btn / button / cta class, data-*cta*, a fill or
 * border from the page's own inline CSS or utility classes), and where it goes.
 * One parser for two users: the labeller's `ac-fixtures.mts buttons` view and
 * b2b-signals' main-CTA pick. No network, no server-only imports.
 * ─────────────────────────────────────────────────────────────────────── */

import { extractText } from './proof-signals'

export type Zone = 'header' | 'nav' | 'footer' | 'body'
export type Mark = 'button-tag' | 'submit' | 'role=button' | 'btn-class' | 'data-cta' | 'css-fill' | 'utility-fill'

export interface PageItem {
  kind: 'link' | 'button' | 'form'
  /** Visible characters before it (menu text not counted). */
  at: number
  zone: Zone
  /** The opening tag. */
  open: string
  /** Its words (value, inside text, aria-label, title, or an image's alt). */
  text: string
  /** The inside HTML up to its own close tag (max 4,000 chars), for two-line buttons. */
  inner: string
  /** href (links), action (forms), or '' . */
  href: string
  marks: Mark[]
  cls: string
  /** Inside a <form> (a submit, or a <button> with no type there). */
  inForm: boolean
  /** Forms only: the fields, by kind ("email", "tel", "textarea"…). */
  fields: string[]
}

export interface PageButtons {
  items: PageItem[]
  /** All visible characters (menu text not counted), at least 1. */
  total: number
  /** Visible characters before the first <h1> opens and after it closes; null with no <h1>. */
  h1: { start: number; end: number } | null
  /** Element ids in page order with the visible characters before them, for "#anchor" links. */
  ids: Map<string, number>
}

/** A form's code is read up to this far for its fields; an unclosed form reads none. */
const FORM_MAX = 20_000
/** Open tags kept on the stack; past this the page is broken and deeper tags don't change the zone. */
const MAX_DEPTH = 400
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line', 'polygon', 'use', 'stop'])
const BTN_CLASS_RE = /btn|button|cta/i
export const FILL_DECL_RE = /(?:^|;|\s)(?:background(?:-color)?\s*:\s*(?!\s*(?:transparent|none|inherit|initial|unset)\b)[^;]+|border(?:-width)?\s*:\s*(?!\s*(?:none|0(?:px)?\b))[^;]+)/i
const UTILITY_FILL_RE = /(^|\s)(\w+:)?(bg-(?!transparent|none|opacity|clip|cover|contain|center|no-repeat|fixed|gradient|left|right|top|bottom)[\w-[\]#/.]+|border(-\d)?)(\s|$)/
const UTILITY_PAD_RE = /(^|\s)(\w+:)?(px|py|p)-[\d[]/
// A tag ends at the first ">" outside quotes: thriveagency.com's hero button has "<img …>" inside a data- attribute.
// Outside quotes a tag also stops at the next "<", so an unclosed "<button " fails fast instead of scanning to the page end.
const TOKEN_RE = /<!--[\s\S]*?-->|<(script|style|noscript|template|svg)\b(?:[^>"'<]|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w:-]*)\b(?:[^>"'<]|"[^"]*"|'[^']*')*>|[^<]+|</g
/** Nested same-name tags followed while looking for an element's close tag; past this, it has none. */
const MAX_NEST = 40
/** One open/close finder per tag name, made once (a new RegExp per link was a big share of the time on huge pages). */
const NEST_RE = new Map<string, RegExp>()
const nestRe = (tag: string): RegExp => {
  let re = NEST_RE.get(tag)
  if (!re) NEST_RE.set(tag, (re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi')))
  return re
}

/** An attribute's value, quoted or not (minified pages drop quotes: smartsites.com, pghdma.com). */
// Attributes are read in order, each value consumed whole, so a name inside another value never matches:
// thriveagency.com's data-loading-text="<img … class='loaderImg'>" is not the button's class.
const ATTR_RE = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g
export const attrOf = (tag: string, n: string): string => {
  const name = n.toLowerCase()
  const body = tag.replace(/^<\/?[\w:-]+/, '')
  for (const m of body.matchAll(ATTR_RE)) if (m[1].toLowerCase() === name) return m[2] ?? m[3] ?? m[4] ?? ''
  return ''
}
/** Every attribute of one tag, read once (the same rules as attrOf: the first one of a name wins). */
const attrsOf = (tag: string): ((n: string) => string) => {
  const all = new Map<string, string>()
  for (const m of tag.replace(/^<\/?[\w:-]+/, '').matchAll(ATTR_RE)) {
    const name = m[1].toLowerCase()
    if (!all.has(name)) all.set(name, m[2] ?? m[3] ?? m[4] ?? '')
  }
  return (n) => all.get(n) ?? ''
}

const wholeName = (word: string) => new RegExp(`^((site|page|global|main|ss)[-_]?)?${word}([-_]?(v\\d+|wrap|wrapper|area|container|main|widgets|section|inner|outer|top|bottom))?$|^elementor-location-${word}$`, 'i')
const FOOTER_NAME_RE = wholeName('footer')

const zoneOf = (tag: string, attr: (n: string) => string): Exclude<Zone, 'body'> | null => {
  // Page-wide wrappers carry theme words ("footer-widgets" on ignitevisibility.com's <body>): never a zone.
  if (tag === 'html' || tag === 'body' || tag === 'main') return null
  const role = attr('role').toLowerCase()
  const names = `${attr('class')} ${attr('id')}`
  // Footer from whole class / id names only ("site-footer", "footer-v2"), never a part:
  // a form's own "gform-footer" box (smartsites.com) is not the page footer.
  const tokens = names.split(/\s+/).filter(Boolean)
  if (tag === 'footer' || role === 'contentinfo' || tokens.some((t) => FOOTER_NAME_RE.test(t))) return 'footer'
  if (tag === 'nav' || role === 'navigation' || /(^|[\s_-])(nav|navbar|navigation|menu)([\s_-]|$)/i.test(names)) return 'nav'
  // Header stays loose ("header-actions" holds bigriveryoga.com's "Book Now" pill): a header button counts anyway.
  if (tag === 'header' || role === 'banner' || /(^|[\s_-])((site|page|global|main)-?)?header([\s_-]|$)|masthead|location-header/i.test(names)) return 'header'
  return null
}

export function readPageButtons(html: string): PageButtons {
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

  const items: PageItem[] = []
  const ids = new Map<string, number>()
  const stack: { tag: string; zone: Exclude<Zone, 'body'> | null }[] = []
  let textLen = 0
  let h1: PageButtons['h1'] = null
  let inBody = !/<body\b/i.test(html)
  let lower: string | null = null
  let formClose = -2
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
      if (tag === 'h1' && h1 && h1.end < 0) h1.end = textLen
      let i = stack.length - 1
      while (i >= 0 && stack[i].tag !== tag) i--
      if (i >= 0) stack.length = i
      continue
    }
    if (tag === 'body') inBody = true
    if (tag === 'h1' && !h1 && inBody) h1 = { start: textLen, end: -1 }
    const attr = attrsOf(tok)
    const id = attr('id')
    if (id && !ids.has(id)) ids.set(id, textLen)
    // Walked from the top, no copies: the stack can hold 400 tags on a broken page.
    const zoneHere = (): Zone => {
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].zone) return stack[i].zone as Zone
      return 'body'
    }
    const role = attr('role').toLowerCase()
    const type = attr('type').toLowerCase()
    const isButton = tag === 'button' || (tag === 'input' && (type === 'submit' || type === 'button')) || role === 'button'
    if (inBody && (tag === 'a' || isButton)) {
      // A window, not the rest of the page: copying the rest for every link is slow on huge broken pages.
      const from = (m.index ?? 0) + tok.length
      const rest = html.slice(from, from + 8000)
      // The element's inside up to its own close tag (counting nested same-name tags: a role=button <div> holds divs).
      let close = -1
      if (tag !== 'input') {
        let depth = 0
        for (const t of rest.matchAll(nestRe(tag))) {
          if (!t[1]) {
            if (++depth > MAX_NEST) break
          } else if (depth-- === 0) {
            close = t.index ?? -1
            break
          }
        }
      }
      const full = rest.slice(0, close >= 0 ? close : 300)
      const inner = full.slice(0, 4000)
      const innerImgAlt = inner.match(/<img\b[^>]*>/i)?.[0]
      const text = (
        (tag === 'input' ? attr('value') : extractText(full)) ||
        attr('aria-label') ||
        attr('title') ||
        (innerImgAlt ? `[img ${attrOf(innerImgAlt, 'alt') || attrOf(innerImgAlt, 'src').split('/').pop()}]` : '')
      ).replace(/\s+/g, ' ').trim()
      const cls = attr('class')
      const inForm = stack.some((s) => s.tag === 'form')
      const marks: Mark[] = []
      if (tag === 'button' || tag === 'input') marks.push(tag === 'input' ? 'submit' : 'button-tag')
      if (role === 'button') marks.push('role=button')
      if (BTN_CLASS_RE.test(cls)) marks.push('btn-class')
      if (/\sdata-[\w-]*cta[\w-]*/i.test(tok)) marks.push('data-cta')
      if (cls.split(/\s+/).some((c) => painted.has(c)) || FILL_DECL_RE.test(attr('style'))) marks.push('css-fill')
      // Utility classes (Tailwind and kin): a fill or border plus padding is a drawn button.
      else if (UTILITY_FILL_RE.test(cls) && UTILITY_PAD_RE.test(cls)) marks.push('utility-fill')
      items.push({ kind: tag === 'a' && !isButton ? 'link' : 'button', at: textLen, zone: zoneHere(), open: tok, text, inner, href: attr('href'), marks, cls, inForm, fields: [] })
    }
    if (inBody && tag === 'form') {
      // The form ends at its close tag, found in a lower-cased copy made once, never more than FORM_MAX chars on.
      lower ??= html.toLowerCase()
      const start = m.index ?? 0
      // Forms only move forward, so a found close is reused until passed, and "none" stays none.
      if (formClose !== -1 && formClose < start) formClose = lower.indexOf('</form', start)
      const shut = formClose
      const body = shut > start && shut - start <= FORM_MAX ? html.slice(start, shut) : ''
      const fields = [...body.matchAll(/<(input|textarea|select)\b[^>]*>/gi)].filter((f) => !/type\s*=\s*["']?(hidden|submit|button)/i.test(f[0]))
      const kinds = fields.map((f) => (f[1].toLowerCase() === 'input' ? attrOf(f[0], 'type') || 'text' : f[1].toLowerCase()))
      items.push({ kind: 'form', at: textLen, zone: zoneHere(), open: tok, text: '', inner: '', href: attr('action'), marks: [], cls: attr('class'), inForm: false, fields: kinds })
    }
    // Unclosed tags on a broken page would grow the stack without end (and every check walks it): cap it.
    if (!VOID_TAGS.has(tag) && !tok.endsWith('/>') && stack.length < MAX_DEPTH) stack.push({ tag, zone: zoneOf(tag, attr) })
  }
  if (h1 && h1.end < 0) h1.end = h1.start
  return { items, total: Math.max(textLen, 1), h1, ids }
}
