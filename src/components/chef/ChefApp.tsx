'use client'

import { useActionState, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveWeighIn } from '@/app/audit/admin/chef/actions'
import { fmtQty, relTime, scaleAmount, sectionLabel, type ChefBlob, type ChefMeal, type ChefRecipe, type ChefWeigh } from '@/lib/chef-lib'
import { photoSrc, MEAL_PHOTO } from '@/lib/chef-photos' // credit lines removed on Chris's pick (2026-12-11): private page, Unsplash license needs no credit
import { Md } from './ChefMd'

// Sketch D (round 2, 2026-12-10): one photo grid for meals + recipes, no store tab. Chris shops from the ALDI app.
type Tab = 'meals' | 'goals'
const TABS: Tab[] = ['meals', 'goals']

interface Props {
  chef: { blob: ChefBlob; updatedAt: string } | null
  status: 'ok' | 'setup' | 'empty' | 'error'
  pending: { weight: number; note: string; at: string }[]
  initialTab?: string
}

/** One tile on the grid: a meal (with its recipe), or a recipe no meal points at (snacks). */
interface Dish { id: string; name: string; section: string; carbs: string | null; meal: ChefMeal | null; recipe: ChefRecipe | null; slug: string | null; snackCarbs: number | null; isSnack: boolean }
type Size = 'meal' | 'snack'

const snackVersion = (r: ChefRecipe | null) => r?.versions?.find((v) => /^snack\b/i.test(v.name)) ?? null

const shortName = (s: string) => s.replace(/\s*\([^)]*\)/g, '').replace(/\s+[—–]\s+.*$/, '').trim()
const carbText = (m: ChefMeal) => (m.carbs != null ? `~${m.carbs}${m.carbsMax ? '–' + m.carbsMax : ''}` : null)

function perServing(r: ChefRecipe): string {
  const row = r.nutrition?.find((x) => x.total) ?? null
  return row ? row.text.replace(/\*\*/g, '').replace(/\s*g\s*$/, '').trim() : ''
}

function dishes(blob: ChefBlob): Dish[] {
  const isSnackMeal = (m: ChefMeal) => (m.tags ?? []).includes('snack')
  const out: Dish[] = []
  for (const m of blob.meals) {
    const r = blob.recipes.find((x) => x.slug === m.recipe) ?? null
    // A snack tile whose recipe has a Snack version AND a main meal: it lives inside that meal now (size switch).
    // Only when it IS that Snack version (same carbs); a different snack on the same recipe (BBQ / buffalo tofu bites) keeps its own tile.
    if (isSnackMeal(m) && snackVersion(r) && m.carbs === snackVersion(r)?.carbs && blob.meals.some((o) => o !== m && o.recipe === m.recipe && !isSnackMeal(o))) continue
    const sv = snackVersion(r)
    out.push({ id: m.id, name: shortName(m.name), section: sectionLabel(m.section), carbs: carbText(m), meal: m, recipe: r, slug: MEAL_PHOTO[m.id] ?? r?.slug ?? (m.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || null), snackCarbs: sv ? sv.carbs : null, isSnack: isSnackMeal(m) || /snack/i.test(m.section) })
  }
  const used = new Set(blob.meals.map((m) => m.recipe))
  for (const r of blob.recipes) {
    if (used.has(r.slug)) continue
    out.push({ id: `r:${r.slug}`, name: shortName(r.title), section: 'Snacks', carbs: perServing(r) || null, meal: null, recipe: r, slug: r.slug, snackCarbs: null, isSnack: true })
  }
  return out
}

/** The grid pill for the chosen size. null = this dish has no snack size. */
function pillFor(d: Dish, size: Size): string | null {
  if (size === 'meal' || d.isSnack) return d.carbs
  return d.snackCarbs != null ? `~${d.snackCarbs}` : null
}

// ── Icons ─────────────────────────────────────────────────────────────────
const ICON = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, 'aria-hidden': true } as const
const ICONS: Record<Tab, React.ReactNode> = {
  meals: <svg {...ICON}><circle cx="12" cy="13" r="7" /><path d="M3 13h18" /></svg>,
  goals: <svg {...ICON}><path d="M4 19l5-6 4 3 7-9" /></svg>,
}
const LABEL: Record<Tab, string> = { meals: 'Meals', goals: 'Goals' }

// ── Filters (2026-12-11): tags come from the "- Tags:" line of each meal in meals.md ──
// OR inside a group, AND across groups. Snacks have no tags, so any filter hides them.
const FILTERS: { group: string; tags: { tag: string; label: string }[] }[] = [
  // Time on the day. Batch meals carry two tags: 30+ for the cook day, 10 or 20 for a leftover day.
  { group: 'Time', tags: [{ tag: '10min', label: '10 min' }, { tag: '20min', label: '20 min' }, { tag: '30min', label: '30+ min' }, { tag: 'craving', label: 'Cravings' }, { tag: 'snack', label: 'Snacks' }] },
  { group: 'Protein', tags: [{ tag: 'chicken', label: 'Chicken' }, { tag: 'turkey', label: 'Turkey' }, { tag: 'beef', label: 'Beef' }, { tag: 'pork', label: 'Pork' }, { tag: 'fish', label: 'Fish' }, { tag: 'eggs', label: 'Eggs' }] },
]
const GROUP_OF: Record<string, string> = Object.fromEntries(
  FILTERS.flatMap((f) => f.tags.map((t) => [t.tag, t.tag === 'craving' ? 'Craving' : t.tag === 'snack' ? 'Snack' : f.group])),
)
function matches(d: Dish, on: string[]): boolean {
  if (!on.length) return true
  const tags = [...(d.meal?.tags ?? []), ...(d.snackCarbs != null ? ['snack'] : [])] // a meal with a Snack size counts as a snack too
  const groups = new Map<string, string[]>()
  for (const t of on) groups.set(GROUP_OF[t] ?? t, [...(groups.get(GROUP_OF[t] ?? t) ?? []), t])
  for (const want of groups.values()) if (!want.some((t) => tags.includes(t))) return false
  return true
}

// ── Search (2026-12-12): name, recipe title, ingredients, meal parts, tags. Every word must hit. ──
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const TAG_LABEL: Record<string, string> = Object.fromEntries(FILTERS.flatMap((f) => f.tags.map((t) => [t.tag, t.label])))
function haystack(d: Dish): string {
  const m = d.meal, r = d.recipe
  return fold([
    d.name, d.section, m?.name, r?.title,
    ...(r?.ingredients.map((i) => i.name) ?? []),
    ...(m?.parts.map((p) => p.name) ?? []),
    ...(m?.tags?.map((t) => TAG_LABEL[t] ?? t) ?? []),
    ...(r?.versions?.map((v) => v.name) ?? []),
    ...(r?.addons?.flatMap((a) => [a.name, ...a.ingredients.map((i) => i.name)]) ?? []),
  ].filter(Boolean).join(' '))
}
function words(q: string): string[] {
  // "eggs" finds "egg", "potatoes" finds "potato": drop a plural end from longer words.
  return fold(q).split(/[^a-z0-9]+/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w))
}
const hits = (hay: string, ws: string[]) => ws.every((w) => hay.includes(w))

// ── App ───────────────────────────────────────────────────────────────────
export function ChefApp({ chef, status, pending, initialTab }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab === 'goals' ? 'goals' : 'meals')
  const [open, setOpen] = useState<string | null>(null) // never in the URL: the page's analytics tag reads URLs
  const [filters, setFilters] = useState<string[]>([]) // lives here so it survives opening a dish and coming back
  const [query, setQuery] = useState('') // same, and never in the URL (analytics reads URLs)
  const [size, setSize] = useState<Size>('meal') // grid Snack | Meal switch; also picks the size a dish opens on
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => { setNow(Date.now()); const i = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(i) }, [])

  // The phone's back button closes an open dish: push a history entry with the SAME url, pop it on back.
  useEffect(() => {
    const onPop = () => setOpen(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const openDish = useCallback((id: string) => {
    window.history.pushState({ chefDish: id }, '', window.location.href)
    setOpen(id); window.scrollTo({ top: 0 })
  }, [])
  const closeDish = useCallback(() => {
    if (window.history.state?.chefDish) window.history.back(); else setOpen(null)
  }, [])

  const go = useCallback((next: Tab) => {
    setTab(next); setOpen(null)
    window.history.replaceState(null, '', next === 'goals' ? '?tab=goals' : window.location.pathname)
    window.scrollTo({ top: 0 })
  }, [])

  const blob = chef?.blob ?? null
  const all = useMemo(() => (blob ? dishes(blob) : []), [blob])
  const dish = tab === 'meals' && open ? all.find((d) => d.id === open) ?? null : null
  const aldi = blob?.aldiListUrl?.startsWith('https://www.aldi.us/') ? blob.aldiListUrl : null

  return (
    <div className="chef-root">
      {!dish && (
        <div className="chef-wrap">
          <div className="chef-head">
            <h1 className="chef-h1">{blob ? LABEL[tab] : 'Chef'}</h1>
            {aldi && <a className="chef-aldi" href={aldi} target="_blank" rel="noopener noreferrer">ALDI Go tos ↗</a>}
          </div>
        </div>
      )}
      {blob ? (
        <>
          <nav className="chef-tabs" aria-label="Chef sections">
            {TABS.map((k) => (
              <button key={k} className="chef-tab" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
                {ICONS[k]}{LABEL[k]}
              </button>
            ))}
          </nav>
          {dish ? (
            <DishView key={dish.id} d={dish} back={closeDish} quick={filters.includes('10min') || filters.includes('20min')} size={size} />
          ) : (
            <div className="chef-wrap">
              {tab === 'meals' && <MealsGrid all={all} open={openDish} filters={filters} setFilters={setFilters} query={query} setQuery={setQuery} size={size} setSize={setSize} />}
              {tab === 'goals' && <GoalsTab blob={blob} pending={pending} />}
            </div>
          )}
          <div className="chef-wrap">
            <p className="chef-foot">{chef && `Synced ${now ? relTime(chef.updatedAt, now) : '…'} · `}All food numbers are estimates from Chef&apos;s files. Check labels.</p>
          </div>
        </>
      ) : (
        <div className="chef-wrap">
          <div className="chef-note" role="status">
            {status === 'setup' && 'Database not set up yet. Run supabase/migrations/0026_chef.sql in the Supabase SQL Editor, then run chef-sync on the PC.'}
            {status === 'empty' && 'Nothing synced yet. Run chef-sync on the PC (it also runs with the hourly dashboard refresh).'}
            {status === 'error' && 'Could not reach the database. Try again in a minute.'}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Meals: the photo grid ─────────────────────────────────────────────────
function MealsGrid({ all, open, filters, setFilters, query, setQuery, size, setSize }: { all: Dish[]; open: (id: string) => void; filters: string[]; setFilters: React.Dispatch<React.SetStateAction<string[]>>; query: string; setQuery: (q: string) => void; size: Size; setSize: (s: Size) => void }) {
  const hays = useMemo(() => new Map(all.map((d) => [d.id, haystack(d)])), [all])
  const ws = words(query)
  const shown = all.filter((d) => matches(d, filters) && hits(hays.get(d.id) ?? '', ws))
  const narrowed = filters.length > 0 || ws.length > 0
  const groups: { section: string; items: Dish[] }[] = []
  for (const d of shown) {
    const last = groups[groups.length - 1]
    if (last && last.section === d.section) last.items.push(d); else groups.push({ section: d.section, items: [d] })
  }
  const toggle = (t: string) => setFilters((f) => (f.includes(t) ? f.filter((x) => x !== t) : [...f, t])) // updater form: fast taps never drop one
  return (
    <div className="chef-pgrid">
      <div className="chef-search" role="search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
        <input
          type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search meals or ingredients" aria-label="Search meals or ingredients"
          autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        />
        {query && <button type="button" className="chef-sclear" aria-label="Clear search" onClick={() => setQuery('')}>×</button>}
      </div>
      <div className="chef-sizepick">
        <span className="chef-sub" id="chef-size-label">What are you making?</span>
        <div className="chef-seg" role="radiogroup" aria-labelledby="chef-size-label">
          {(['snack', 'meal'] as Size[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={size === s} onClick={() => setSize(s)}>{s === 'snack' ? 'Snack' : 'Meal'}</button>
          ))}
        </div>
      </div>
      <div className="chef-filters" role="group" aria-label="Filter meals">
        {FILTERS.map((f) => (
          <div key={f.group} className="chef-frow" role="group" aria-label={f.group}>
            {f.tags.map((t) => (
              <button key={t.tag} type="button" className="chef-fchip" aria-pressed={filters.includes(t.tag)} onClick={() => toggle(t.tag)}>
                {t.label}
              </button>
            ))}
          </div>
        ))}
        {narrowed && (
          <p className="chef-fcount" role="status">
            {shown.length} {shown.length === 1 ? 'meal' : 'meals'}
            <button type="button" className="chef-fclear" onClick={() => { setFilters([]); setQuery('') }}>Clear all</button>
          </p>
        )}
      </div>
      {narrowed && shown.length === 0 && (
        <p className="chef-sub">{ws.length > 0 && filters.length === 0 ? `No meal has “${query.trim()}”. Try another word.` : 'No meal fits all of these. Turn one off or change the search.'}</p>
      )}
      {groups.map((g) => (
        <section key={g.section} className="chef-pgroup" aria-label={g.section}>
          {g.section && <h2 className="chef-sec">{g.section}</h2>}
          <div className="chef-pcards">
            {g.items.map((d) => {
              const pill = pillFor(d, size)
              const mealOnly = size === 'snack' && pill == null
              return (
                <button key={d.id} className={mealOnly ? 'chef-pcard chef-dim' : 'chef-pcard'} onClick={() => open(d.id)}>
                  <span className="chef-ph">
                    {d.slug && photoSrc(d.slug)
                      ? <img src={photoSrc(d.slug) as string} alt="" loading="lazy" width={360} height={360} />
                      : <span className="chef-ph-none" aria-hidden="true">{d.name.slice(0, 1)}</span>}
                    {pill && <span className="chef-pill">{pill} g</span>}
                    {mealOnly && <span className="chef-pill chef-pill-mute">Meal only</span>}
                  </span>
                  <span className="chef-pname">{d.name}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

// ── One dish: photo, carbs, then ingredients or steps ─────────────────────
const G_ONLY = /^~?\s*(\d+(?:\.\d+)?)(?:\s*[–-]\s*(\d+(?:\.\d+)?))?\s*g$/

function DishView({ d, back, quick, size }: { d: Dish; back: () => void; quick: boolean; size: Size }) {
  const r = d.recipe, m = d.meal
  const [part, setPart] = useState<'ing' | 'steps'>('ing')
  const [mult, setMult] = useState(1)
  // Size switch (2026-12-12): "## Versions" in the recipe. Opens on Snack when the grid is on Snack, else on "Meal".
  const versions = r?.versions ?? null
  const startVer = () => {
    if (!versions) return 0
    const want = size === 'snack' && !d.isSnack ? versions.findIndex((v) => /^snack\b/i.test(v.name)) : versions.findIndex((v) => /^meal$/i.test(v.name))
    return want > -1 ? want : versions.findIndex((v) => !/^snack\b/i.test(v.name)) > -1 ? versions.findIndex((v) => !/^snack\b/i.test(v.name)) : 0
  }
  const [verIdx, setVerIdx] = useState(startVer)
  const [adds, setAdds] = useState<string[]>([])
  const ver = versions?.[verIdx] ?? null
  const addOn = (r?.addons ?? []).filter((a) => adds.includes(a.name))
  const sum = (k: 'carbs' | 'protein' | 'kcal' | 'sodium', base: number | null) => (base == null ? null : Math.round(addOn.reduce((s, a) => s + (a[k] ?? 0), base)))
  const vCarbs = ver ? sum('carbs', ver.carbs) : null
  const vProtein = ver ? sum('protein', ver.protein) : null
  const vKcal = ver ? sum('kcal', ver.kcal) : null
  const vSodium = ver ? sum('sodium', ver.sodium) : null
  const snackVer = ver ? /^snack\b/i.test(ver.name) : false
  const target = vCarbs == null ? null
    : snackVer ? (vCarbs > 20 ? { ok: false, text: 'Over your ~15 g snack line.' } : { ok: true, text: 'Fits your ~15 g snack line.' })
    : vCarbs < 45 ? { ok: false, text: `Under your ~45–50 g meal target.${r?.addons?.some((a) => /blueberr|fruit/i.test(a.name)) ? ' Try + Blueberries.' : ''}` }
    : vCarbs > 55 ? { ok: false, text: 'Over your ~45–50 g meal target.' } : { ok: true, text: 'On your ~45–50 g meal target.' }
  // A 10 or 20 min filter means no time for the rice maker: start on cauli rice (5 min in the microwave).
  const [riceKey, setRiceKey] = useState<'rice' | 'half' | 'cauli'>(quick ? 'cauli' : 'rice')
  const rv = ver ? null : m?.rice?.versions.find((v) => v.key === riceKey) ?? null
  const carbsShown = vCarbs != null ? `~${vCarbs}` : rv ? `~${rv.carbs}` : d.carbs
  const kcalShown = vKcal != null ? String(vKcal) : rv?.kcal != null ? String(rv.kcal) : m?.kcal
  const mins = (t: string) => `${t.replace('min', '')} min`
  const left = m?.rice?.leftover
  const timeShown = ver
    ? ver.time != null ? `About ${ver.time} min` : null
    : rv
      ? rv.time === '30min'
        ? `30+ min (rice maker)${left ? ` · ${mins(left)} with leftover rice` : ''}`
        : `About ${mins(rv.time)}`
      : null
  // With a size picked, the meal's carb parts line no longer matches: hide it.
  const parts = ver ? [] : m ? m.parts.map((p, i) => (rv && i === m.rice?.partIndex ? { name: rv.partText, g: rv.partG } : p)) : []
  const serves = (r?.servings ?? 1) * mult
  const src = d.slug ? photoSrc(d.slug) : null
  const tagline = r ? (/\s[—–]\s(.*)$/.exec(r.title)?.[1] ?? '') : ''
  const proteinShown = vProtein != null ? String(vProtein) : m?.protein
  const chips = [!ver && r && r.servings > 1 && `Makes ${r.servings}`, kcalShown && `~${kcalShown} kcal`, proteinShown && `~${proteinShown} g protein`, timeShown].filter(Boolean) as string[]
  const salty = vSodium != null && vSodium > 900
  const verIngs = ver?.ingredients.length ? [...ver.ingredients.map((i) => ({ ...i, add: false })), ...addOn.flatMap((a) => a.ingredients.map((i) => ({ ...i, add: true })))] : null
  const check = m ? /check/i.test(m.carbsNote) : false
  return (
    <article className="chef-dish">
      <div className="chef-hero">
        {src ? <img src={src} alt={d.name} width={720} height={720} /> : <span className="chef-ph-none" aria-hidden="true">{d.name.slice(0, 1)}</span>}
        <button className="chef-back" onClick={back}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Meals
        </button>
      </div>
      <div className="chef-wrap chef-dbody">
        <h1 className="chef-h1">{d.name}</h1>
        {tagline && <p className="chef-sub">{tagline}</p>}
        {versions && (
          <div className="chef-pick">
            <span className="chef-sub" id="chef-ver-label">Size</span>
            <div className="chef-seg chef-segwrap" role="radiogroup" aria-labelledby="chef-ver-label">
              {versions.map((v, i) => (
                <button key={v.name} type="button" role="radio" aria-checked={verIdx === i} onClick={() => setVerIdx(i)}>{v.name}</button>
              ))}
            </div>
          </div>
        )}
        {!ver && m?.rice && (
          <div className="chef-seg chef-seg3" role="radiogroup" aria-label="Rice">
            {m.rice.versions.map((v) => (
              <button key={v.key} role="radio" aria-checked={riceKey === v.key} onClick={() => setRiceKey(v.key)}>{v.label}</button>
            ))}
          </div>
        )}
        <div className="chef-carbrow">
          {carbsShown && <p className="chef-big"><b>{carbsShown}</b><span>g carbs a serving</span></p>}
          {(chips.length > 0 || vSodium != null) && (
            <div className="chef-chips">
              {chips.map((c) => <span key={c} className="chef-chip">{c}</span>)}
              {vSodium != null && <span className={salty ? 'chef-chip chef-chip-salt' : 'chef-chip'}>~{vSodium} mg sodium</span>}
            </div>
          )}
        </div>
        {target && <p className={target.ok ? 'chef-ok' : 'chef-warn'} role="status">{target.text}</p>}
        {r?.addons && (
          <div className="chef-pick">
            <span className="chef-sub" id="chef-add-label">Add-ons (tap to add)</span>
            <div className="chef-frow" role="group" aria-labelledby="chef-add-label">
              {r.addons.map((a) => (
                <button key={a.name} type="button" className="chef-fchip" aria-pressed={adds.includes(a.name)}
                  onClick={() => setAdds((x) => (x.includes(a.name) ? x.filter((n) => n !== a.name) : [...x, a.name]))}>
                  + {a.name} <span className="chef-addg">{a.carbs ? `+${a.carbs} g` : '0 g'}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {parts.length > 0 && <p className="chef-partsline">{parts.map((p) => `${p.name} ${p.g != null ? `~${p.g} g` : '?'}`).join(' · ')}</p>}
        {rv && rv.key !== 'rice' && <p className="chef-warn">Fewer carbs than the rice version. Count the number shown here.</p>}
        {!r && m?.summary && <p className="chef-sub">{m.summary}</p>}
        {check && <p className="chef-warn">Check the label on this one before you count it.</p>}
        {m?.flags && <p className="chef-sub">{m.flags}</p>}

        {r && (
          <>
            <div className="chef-seg" role="tablist" aria-label="Recipe parts">
              <button role="tab" aria-selected={part === 'ing'} onClick={() => setPart('ing')}>Ingredients</button>
              <button role="tab" aria-selected={part === 'steps'} onClick={() => setPart('steps')}>Steps</button>
            </div>
            {part === 'ing' ? (
              verIngs ? (
                <section aria-label="Ingredients">
                  <p className="chef-sub">For: {ver?.name}{addOn.length ? ` + ${addOn.map((a) => a.name).join(', ')}` : ''}</p>
                  <ul className="chef-ing">
                    {verIngs.map((i, k) => (
                      <li key={k} className={i.add ? 'chef-ing-add' : undefined}><span>{i.name}</span><span>{i.amount}</span></li>
                    ))}
                  </ul>
                </section>
              ) : (
              <section aria-label="Ingredients">
                <div className="chef-scaler" role="group" aria-label="Scale the recipe">
                  {[1, 2, 4].map((n) => <button key={n} className="chef-btn" aria-pressed={mult === n} onClick={() => setMult(n)}>{n === 1 ? '1 batch' : `×${n}`}</button>)}
                  <span className="chef-sub" data-testid="serves">Makes {serves} {serves === 1 ? 'serving' : 'servings'}</span>
                </div>
                <ul className="chef-ing">
                  {r.ingredients.map((i, k) => {
                    const scaled = mult === 1 ? i.amount : i.qty != null ? scaleAmount(i.amount, mult) : null
                    return (
                      <li key={k}>
                        <span>{i.name}</span>
                        <span>{scaled ?? i.amount}{mult !== 1 && scaled == null && i.amount && <span className="chef-x">as written ×{mult}</span>}</span>
                      </li>
                    )
                  })}
                </ul>
              </section>
              )
            ) : (
              <ol className="chef-steps" aria-label="Steps">
                {r.method.map((s, k) => <li key={k}>{s.text}{s.why && <span className="chef-why">Why: {s.why}</span>}</li>)}
              </ol>
            )}
            {(r.nutrition || r.sections.length > 0) && (
              <div className="chef-more">
                {r.nutrition && (
                  <details>
                    <summary>{r.nutritionTitle?.replace(/\s*[—–].*$/, '') || 'Carbs by part'}</summary>
                    <div className="chef-tablewrap">
                      <table className="chef-ntable">
                        <thead><tr><th>Part</th><th>Each</th>{serves > 1 && <th>All {serves}</th>}</tr></thead>
                        <tbody>
                          {r.nutrition.map((n, k) => {
                            const t = n.text.replace(/\*\*/g, '').trim()
                            const g = G_ONLY.exec(t)
                            const tot = g ? `~${fmtQty(+g[1] * serves)}${g[2] ? '–' + fmtQty(+g[2] * serves) : ''} g` : null
                            return <tr key={k} className={n.total ? 'tot' : undefined}><td>{n.part.replace(/\*\*/g, '')}</td><td>{t}</td>{serves > 1 && <td>{tot ?? `${t} ×${serves}`}</td>}</tr>
                          })}
                        </tbody>
                      </table>
                    </div>
                    {r.nutritionNote && <div style={{ marginTop: 10 }}><Md text={r.nutritionNote} /></div>}
                  </details>
                )}
                {r.sections.map((s, k) => (
                  <details key={k}>
                    <summary>{s.title}</summary>
                    <Md text={s.md} />
                  </details>
                ))}
              </div>
            )}
          </>
        )}
        {!r && m?.summary && <p>{m.summary}</p>}
      </div>
    </article>
  )
}

// ── Goals ─────────────────────────────────────────────────────────────────
const OPEN_BY_DEFAULT = /^(targets|health|eating habits)/i

function avg7(all: { date: string; weight: number }[], date: string): number {
  const end = new Date(date + 'T12:00:00Z').getTime()
  const win = all.filter((w) => { const t = new Date(w.date + 'T12:00:00Z').getTime(); return t <= end && t > end - 7 * 864e5 })
  return win.reduce((s, w) => s + w.weight, 0) / (win.length || 1)
}

function GoalsTab({ blob, pending }: { blob: ChefBlob; pending: Props['pending'] }) {
  const [state, action, busy] = useActionState(saveWeighIn, {})
  const router = useRouter()
  useEffect(() => { if (state.ok) router.refresh() }, [state, router])
  const rows: (ChefWeigh & { fromPhone?: boolean })[] = [
    ...blob.weighIns,
    ...pending.map((p) => ({ date: new Date(p.at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), weight: p.weight, avg: '', note: p.note, fromPhone: true })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  const series = rows.map((r) => ({ date: r.date, weight: r.weight }))
  return (
    <div className="chef-goals">
      <section className="chef-panel" aria-label="Weigh in">
        <h2>Weigh in</h2>
        <form action={action} className="chef-form">
          <label>Weight in lb, morning, before food
            <input name="weight" type="number" inputMode="decimal" step="0.1" min="80" max="400" required placeholder="e.g. 178.4" autoComplete="off" />
          </label>
          <label>Note (optional)
            <input name="note" type="text" maxLength={200} autoComplete="off" />
          </label>
          <button className="chef-btn on" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save weigh-in'}</button>
          {state.ok && <p className="chef-ok" role="status">Saved. Chef adds it to your log on the next sync.</p>}
          {state.error && <p className="chef-warn" role="alert">{state.error}</p>}
        </form>
        <h3 className="chef-h4" style={{ margin: '16px 0 6px' }}>Log</h3>
        <div className="chef-tablewrap">
          <table className="chef-table">
            <thead><tr><th>Date</th><th>Weight (lb)</th><th>7-day avg</th><th>Note</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.date}</td><td>{r.weight}</td><td>{series.length > 1 ? avg7(series, r.date).toFixed(1) : '—'}</td>
                  <td>{r.fromPhone ? `from phone${r.note ? ': ' + r.note : ''} (waiting for sync)` : r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {blob.profile.sections.map((s) => (
        <details key={s.title} open={OPEN_BY_DEFAULT.test(s.title)}>
          <summary>{sectionLabel(s.title)}</summary>
          <Md text={s.md} />
        </details>
      ))}
    </div>
  )
}
