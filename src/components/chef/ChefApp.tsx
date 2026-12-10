'use client'

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveWeighIn, tripGet, tripSync } from '@/app/audit/admin/chef/actions'
import { buildStore, fmtQty, relTime, scaleAmount, sectionLabel, type ChefBlob, type ChefMeal, type ChefRecipe, type ChefTrip, type ChefWeigh, type StoreItem, isStapleId, stapleId, stapleLabel } from '@/lib/chef-lib'
import { Md } from './ChefMd'

type Tab = 'meals' | 'store' | 'recipes' | 'goals'
const TABS: Tab[] = ['meals', 'store', 'recipes', 'goals']

interface Props {
  chef: { blob: ChefBlob; updatedAt: string } | null
  status: 'ok' | 'setup' | 'empty' | 'error'
  trip: ChefTrip | null
  tripSetup: boolean
  pending: { weight: number; note: string; at: string }[]
  initialTab?: string
}

// ── Trip state: picks + ticks, saved on the phone first, uploaded when there is signal ──
type Op = { k: 'pick' | 'tick'; id: string; on: boolean } | { k: 'new'; startedAt: string }
interface Persist { base: ChefTrip; queue: Op[] }
const LS = 'chef-trip-v1'
const EPOCH = new Date(0).toISOString()

function replay(base: ChefTrip, queue: Op[]): ChefTrip {
  let picks = new Set(base.picks), ticks = new Set(base.ticks), startedAt = base.startedAt
  for (const op of queue) {
    if (op.k === 'new') { picks = new Set(); ticks = new Set(); startedAt = op.startedAt }
    else {
      const s = op.k === 'pick' ? picks : ticks
      if (op.on) s.add(op.id); else s.delete(op.id)
    }
  }
  return { picks: [...picks], ticks: [...ticks], startedAt }
}

/** Ops since the last "new trip", as add/remove deltas (last write per id wins). */
function deltas(base: ChefTrip, queue: Op[]) {
  let startedAt = base.startedAt
  let from = 0
  queue.forEach((op, i) => { if (op.k === 'new') { startedAt = op.startedAt; from = i + 1 } })
  const pk = new Map<string, boolean>(), tk = new Map<string, boolean>()
  for (const op of queue.slice(from)) if (op.k !== 'new') (op.k === 'pick' ? pk : tk).set(op.id, op.on)
  const list = (m: Map<string, boolean>, on: boolean) => [...m].filter(([, v]) => v === on).map(([k]) => k)
  return { startedAt, picksAdd: list(pk, true), picksRemove: list(pk, false), ticksAdd: list(tk, true), ticksRemove: list(tk, false) }
}

function useTrip(server: ChefTrip | null, serverSetup: boolean) {
  const [p, setP] = useState<Persist>({ base: server ?? { picks: [], ticks: [], startedAt: EPOCH }, queue: [] })
  const ref = useRef(p)
  const busy = useRef(false)
  const [dbSetup, setDbSetup] = useState(serverSetup)
  const commit = useCallback((np: Persist) => {
    ref.current = np
    setP(np)
    try { localStorage.setItem(LS, JSON.stringify(np)) } catch { /* private mode: still works in memory */ }
  }, [])

  const flush = useCallback(async () => {
    if (busy.current || ref.current.queue.length === 0) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    busy.current = true
    const sent = ref.current.queue.length
    try {
      const r = await tripSync(deltas(ref.current.base, ref.current.queue))
      if (r.ok) {
        setDbSetup(false)
        commit({ base: r.trip, queue: ref.current.queue.slice(sent) })
      } else if (r.setup) setDbSetup(true)
    } catch { /* offline or server unreachable: the queue stays, we retry */ }
    busy.current = false
    if (ref.current.queue.length > 0 && !dbSetupRef.current) setTimeout(flush, 400)
  }, [commit])
  const dbSetupRef = useRef(dbSetup)
  useEffect(() => { dbSetupRef.current = dbSetup }, [dbSetup])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS)
      if (raw) {
        const ls = JSON.parse(raw) as Persist
        if (ls?.base && Array.isArray(ls.queue) && (ls.queue.length > 0 || !server)) commit({ base: ls.base, queue: ls.queue })
      }
    } catch { /* ignore a bad saved copy */ }
    flush()
    const onOnline = () => flush()
    window.addEventListener('online', onOnline)
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || ref.current.queue.length > 0) return flush()
      try {
        const r = await tripGet()
        if (r.ok && ref.current.queue.length === 0) commit({ base: r.trip, queue: [] })
      } catch { /* offline */ }
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const t = setInterval(refresh, 30000)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); clearInterval(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const push = useCallback((op: Op) => {
    commit({ base: ref.current.base, queue: [...ref.current.queue, op] })
    setTimeout(flush, 250)
  }, [commit, flush])

  const trip = useMemo(() => replay(p.base, p.queue), [p])
  const pendingTicks = useMemo(() => {
    const d = deltas(p.base, p.queue)
    return d.ticksAdd.length + d.ticksRemove.length
  }, [p])
  const pendingAll = useMemo(() => {
    const d = deltas(p.base, p.queue)
    return d.ticksAdd.length + d.ticksRemove.length + d.picksAdd.length + d.picksRemove.length + (p.queue.some((o) => o.k === 'new') ? 1 : 0)
  }, [p])
  return {
    trip,
    pendingTicks,
    pendingAll,
    dbSetup,
    togglePick: (id: string) => push({ k: 'pick', id, on: !trip.picks.includes(id) }),
    toggleTick: (key: string) => push({ k: 'tick', id: key, on: !trip.ticks.includes(key) }),
    newTrip: () => push({ k: 'new', startedAt: new Date(Math.max(Date.now(), new Date(trip.startedAt).getTime() + 1)).toISOString() }),
  }
}

// ── Icons ─────────────────────────────────────────────────────────────────
const ICON = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, 'aria-hidden': true } as const
const ICONS: Record<Tab, React.ReactNode> = {
  meals: <svg {...ICON}><circle cx="12" cy="13" r="7" /><path d="M3 13h18" /></svg>,
  store: <svg {...ICON}><path d="M3 4h2l2.5 11h11L21 7H6.5" /><circle cx="9" cy="20" r="1.5" /><circle cx="17" cy="20" r="1.5" /></svg>,
  recipes: <svg {...ICON}><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M9 9h6M9 13h6" /></svg>,
  goals: <svg {...ICON}><path d="M4 19l5-6 4 3 7-9" /></svg>,
}
const LABEL: Record<Tab, string> = { meals: 'Meals', store: 'Store', recipes: 'Recipes', goals: 'Goals' }

// ── App ───────────────────────────────────────────────────────────────────
export function ChefApp({ chef, status, trip: serverTrip, tripSetup, pending, initialTab }: Props) {
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab as Tab) ? (initialTab as Tab) : 'meals')
  const [recipe, setRecipe] = useState<string | null>(null) // never in the URL: the page's analytics tag reads URLs
  const t = useTrip(serverTrip, tripSetup)
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => { setNow(Date.now()); const i = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(i) }, [])

  const go = useCallback((next: Tab, r: string | null = null) => {
    setTab(next); setRecipe(r)
    const q = new URLSearchParams()
    if (next !== 'meals') q.set('tab', next)
    window.history.replaceState(null, '', q.size ? `?${q}` : window.location.pathname)
    window.scrollTo({ top: 0 })
  }, [])

  const blob = chef?.blob ?? null
  return (
    <div className="chef-root">
      <div className="chef-wrap">
        <div className="chef-top">
          <h1 className="chef-h1">{blob ? (tab === 'meals' ? 'What sounds good?' : tab === 'store' ? 'Store run' : tab === 'recipes' ? 'Recipes' : 'Goals') : 'Chef'}</h1>
          {chef && (
            <div className="chef-toprow">
              <span className="chef-synced">Synced {now ? relTime(chef.updatedAt, now) : '…'}</span>
              {blob?.aldiListUrl?.startsWith('https://www.aldi.us/') && (
                <a className="chef-aldi" href={blob.aldiListUrl} target="_blank" rel="noopener noreferrer">ALDI Go tos ↗</a>
              )}
            </div>
          )}
        </div>
      </div>
      {blob ? (
        <>
          <nav className="chef-tabs" aria-label="Chef sections">
            {TABS.map((k) => (
              <button key={k} className="chef-tab" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
                {ICONS[k]}
                {LABEL[k]}{k === 'store' && t.trip.picks.filter((x) => !isStapleId(x)).length > 0 ? ` · ${t.trip.picks.filter((x) => !isStapleId(x)).length}` : ''}
              </button>
            ))}
          </nav>
          <div className="chef-wrap">
            {tab === 'meals' && <MealsTab blob={blob} picks={t.trip.picks} toggle={t.togglePick} openRecipe={(s) => go('recipes', s)} />}
            {tab === 'store' && <StoreTab blob={blob} t={t} />}
            {tab === 'recipes' && <RecipesTab blob={blob} slug={recipe} open={(s) => go('recipes', s)} />}
            {tab === 'goals' && <GoalsTab blob={blob} pending={pending} />}
            <p className="chef-synced" style={{ marginTop: 8 }}>All food numbers are estimates from Chef&apos;s files. Check labels.</p>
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

// ── Meals ─────────────────────────────────────────────────────────────────
function MealsTab({ blob, picks, toggle, openRecipe }: { blob: ChefBlob; picks: string[]; toggle: (id: string) => void; openRecipe: (slug: string) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const list = blob.meals.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase()))
  const groups: { section: string; meals: ChefMeal[] }[] = []
  for (const m of list) {
    const last = groups[groups.length - 1]
    if (last && last.section === m.section) last.meals.push(m); else groups.push({ section: m.section, meals: [m] })
  }
  return (
    <>
      <div className="chef-top" style={{ paddingTop: 0 }}>
        <p className="chef-sub">Every meal fits your day. Tap the ones for this store run.</p>
        <label className="chef-search" htmlFor="chef-search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#999999" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input id="chef-search" placeholder="Search meals" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        </label>
      </div>
      <div className="chef-grid">
        {groups.map((g) => (
          <MealGroup key={g.section} g={g} q={q} picks={picks} toggle={toggle} open={open} setOpen={setOpen} openRecipe={openRecipe} blob={blob} />
        ))}
        {list.length === 0 && <p className="chef-empty" style={{ gridColumn: '1 / -1' }}>No meal matches that.</p>}
      </div>
    </>
  )
}

function MealGroup({ g, q, picks, toggle, open, setOpen, openRecipe, blob }: { g: { section: string; meals: ChefMeal[] }; q: string; picks: string[]; toggle: (id: string) => void; open: string | null; setOpen: (id: string | null) => void; openRecipe: (slug: string) => void; blob: ChefBlob }) {
  return (
    <>
      {!q && g.section && <h2 className="chef-sec">{g.section}</h2>}
      {g.meals.map((m) => {
        const on = picks.includes(m.id)
        const isOpen = open === m.id
        const rec = blob.recipes.find((r) => r.slug === m.recipe)
        const check = /check/i.test(m.carbsNote)
        return (
          <div key={m.id} className={`chef-card${isOpen ? ' open' : ''}`}>
            <button className="chef-cardhead" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : m.id)}>
              <span className="chef-carbs">{m.carbs != null ? `~${m.carbs}${m.carbsMax ? '–' + m.carbsMax : ''}` : '?'}<small> g carbs</small></span>
              <span className="chef-mname">{m.name}</span>
              <span className="chef-meta">{[m.kcal && `~${m.kcal} kcal`, m.protein && `~${m.protein} g protein`, rec && rec.servings > 1 && `makes ${rec.servings}`].filter(Boolean).join(' · ')}</span>
              {check && <span className="chef-check">check the label</span>}
            </button>
            {isOpen && (
              <div className="chef-detail">
                {m.parts.length > 0 && (
                  <ul className="chef-parts" aria-label="Carbs by part">
                    {m.parts.map((p, i) => <li key={i}><span>{p.name}</span><b>{p.g != null ? `~${p.g} g` : '—'}</b></li>)}
                  </ul>
                )}
                {m.summary && <span>{m.summary}</span>}
                {m.flags && <span className="chef-meta">{m.flags}</span>}
                {rec && <button className="chef-link" onClick={() => openRecipe(rec.slug)}>Open the recipe</button>}
              </div>
            )}
            <button className={`chef-btn${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(m.id)}>{on ? '✓ On this trip' : 'Add to trip'}</button>
          </div>
        )
      })}
    </>
  )
}

// ── Store ─────────────────────────────────────────────────────────────────
function StoreTab({ blob, t }: { blob: ChefBlob; t: ReturnType<typeof useTrip> }) {
  const { groups, basics } = useMemo(() => buildStore(blob, t.trip.picks), [blob, t.trip.picks])
  const [ask, setAsk] = useState(false)
  const [showBasics, setShowBasics] = useState(false)
  // Usual items: open while planning (no ticks yet), folded once shopping starts, so the list leads in the aisle.
  const [showChips, setShowChips] = useState<boolean | null>(null)
  const chipsOpen = showChips ?? t.trip.ticks.length === 0
  const total = groups.reduce((n, g) => n + g.items.length, 0)
  const got = groups.reduce((n, g) => n + g.items.filter((i) => t.trip.ticks.includes(i.key)).length, 0)
  const pct = total ? Math.round((got / total) * 100) : 0
  const meals = t.trip.picks.filter((x) => !isStapleId(x)).length
  const usual = t.trip.picks.length - meals
  return (
    <>
      <div className="chef-top chef-sticky" style={{ paddingTop: 8 }}>
        <div className="chef-storehead">
          <p className="chef-sub" style={{ fontSize: 14 }}>{got} of {total} in the cart · {meals} {meals === 1 ? 'meal' : 'meals'} + {usual} usual {usual === 1 ? 'item' : 'items'}</p>
          <button className="chef-btn" onClick={() => setAsk(true)}>New trip</button>
        </div>
        <div className="chef-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Shopping progress"><div style={{ width: `${pct}%` }} /></div>
        {t.dbSetup ? (
          <p className="chef-warn" role="status">Saved on this phone only: the database is not set up yet.</p>
        ) : t.pendingAll > 0 ? (
          <p className="chef-warn" role="status" data-testid="queue-note">
            {t.pendingTicks === t.pendingAll ? `${t.pendingTicks} ${t.pendingTicks === 1 ? 'tick' : 'ticks'}` : `${t.pendingAll} ${t.pendingAll === 1 ? 'change' : 'changes'}`} saved on this phone. They upload when you get signal.
          </p>
        ) : null}
        {ask && (
          <div className="chef-confirm" role="alertdialog" aria-label="Start a new trip">
            <span>Clear the {meals} picked {meals === 1 ? 'meal' : 'meals'} and every tick?</span>
            <div>
              <button className="chef-btn on" onClick={() => { t.newTrip(); setAsk(false) }}>Start new trip</button>
              <button className="chef-btn" onClick={() => setAsk(false)}>Keep this trip</button>
            </div>
          </div>
        )}
      </div>
      {blob.staples.length > 0 && (
        <section aria-label="Usual items" className="chef-usual">
          <button className="chef-fold" aria-expanded={chipsOpen} aria-controls="chef-chips" onClick={() => setShowChips(!chipsOpen)}>
            <span>Usual items ({usual} of {blob.staples.length} added)</span><span aria-hidden="true">{chipsOpen ? '−' : '+'}</span>
          </button>
          {chipsOpen && (
            <div className="chef-chips" id="chef-chips">
              {blob.staples.map((st) => {
                const on = t.trip.picks.includes(stapleId(st.item))
                return <button key={st.item} className={`chef-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => t.togglePick(stapleId(st.item))}>{on ? '✓ ' : ''}{stapleLabel(st.item)}</button>
              })}
            </div>
          )}
        </section>
      )}
      {total === 0 && basics.length === 0 && <p className="chef-empty">Pick meals on the Meals tab, or tap a usual item above.</p>}
      <div className="chef-stores">
        {groups.map((g) => (
          <section key={g.aisle} className="chef-aisle" aria-label={g.aisle}>
            <h3>{g.aisle}</h3>
            {g.items.map((i) => <StoreRow key={i.key} i={i} done={t.trip.ticks.includes(i.key)} toggle={t.toggleTick} />)}
          </section>
        ))}
        {basics.length > 0 && (
          <section className="chef-aisle" aria-label="Check you have">
            <button className="chef-fold" aria-expanded={showBasics} aria-controls="chef-basics" onClick={() => setShowBasics((v) => !v)}>
              <span>Check you have ({basics.length})</span><span aria-hidden="true">{showBasics ? '−' : '+'}</span>
            </button>
            {showBasics && (
              <div id="chef-basics">
                {basics.map((i) => <StoreRow key={i.key} i={i} done={t.trip.ticks.includes(i.key)} toggle={t.toggleTick} />)}
              </div>
            )}
          </section>
        )}
      </div>
    </>
  )
}

function StoreRow({ i, done, toggle }: { i: StoreItem; done: boolean; toggle: (key: string) => void }) {
  return (
    <button className="chef-row" aria-pressed={done} onClick={() => toggle(i.key)}>
      <span className="chef-tick">{done ? '✓' : ''}</span>
      <span>
        <span className="chef-iname">{i.name}</span>
        <span className="chef-for">for {i.forWhat.join(', ')}{i.haveCheck ? ' · check the cupboard' : ''}</span>
      </span>
      <span className="chef-qty">{i.qtyText}</span>
    </button>
  )
}

// ── Recipes ───────────────────────────────────────────────────────────────
function perServing(r: ChefRecipe): string {
  const row = r.nutrition?.find((x) => x.total) ?? null
  return row ? row.text.replace(/\*\*/g, '') : ''
}

function RecipesTab({ blob, slug, open }: { blob: ChefBlob; slug: string | null; open: (slug: string | null) => void }) {
  const rec = blob.recipes.find((r) => r.slug === slug)
  if (rec) return <RecipeView r={rec} back={() => open(null)} />
  const order = new Map(blob.meals.map((m, i) => [m.recipe, i]))
  const list = [...blob.recipes].sort((a, b) => (order.get(a.slug) ?? 999) - (order.get(b.slug) ?? 999) || a.title.localeCompare(b.title))
  return (
    <div className="chef-rlist">
      {list.map((r) => (
        <button key={r.slug} className="chef-rcard" onClick={() => open(r.slug)}>
          <b>{r.title.replace(/\s+[—–]\s+.*$/, '')}</b>
          <span className="chef-meta">{[`makes ${r.servings}`, perServing(r) && `${perServing(r)} carbs a serving`].filter(Boolean).join(' · ')}</span>
        </button>
      ))}
    </div>
  )
}

const G_ONLY = /^~?\s*(\d+(?:\.\d+)?)(?:\s*[–-]\s*(\d+(?:\.\d+)?))?\s*g$/

function RecipeView({ r, back }: { r: ChefRecipe; back: () => void }) {
  const [mult, setMult] = useState(1)
  const serves = r.servings * mult
  return (
    <>
      <div className="chef-top" style={{ paddingTop: 0 }}>
        <button className="chef-link" onClick={back}>All recipes</button>
        <h2 className="chef-h1" style={{ fontSize: 24 }}>{r.title.replace(/\s+[—–]\s+.*$/, '')}</h2>
        {r.intro && <p className="chef-sub">{r.intro}</p>}
        <div className="chef-scaler" role="group" aria-label="Scale the recipe">
          <span className="chef-sub">Batch</span>
          {[1, 2, 4].map((n) => <button key={n} className="chef-btn" aria-pressed={mult === n} onClick={() => setMult(n)}>{n === 1 ? '1' : `×${n}`}</button>)}
          <span className="chef-sub" data-testid="serves">Makes {serves} {serves === 1 ? 'serving' : 'servings'}</span>
        </div>
      </div>
      <div className="chef-rbody">
        <div style={{ display: 'grid', gap: 16 }}>
          {r.ingredients.length > 0 && (
            <section className="chef-panel">
              <h2>Ingredients</h2>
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
          )}
          {r.nutrition && (
            <section className="chef-panel">
              <h2>{r.nutritionTitle?.replace(/\s*[—–].*$/, '') || 'Per serving'}</h2>
              <table className="chef-ntable">
                <thead><tr><th>Part</th><th>Carbs, each</th>{serves > 1 && <th>All {serves}</th>}</tr></thead>
                <tbody>
                  {r.nutrition.map((n, k) => {
                    const t = n.text.replace(/\*\*/g, '').trim()
                    const m = G_ONLY.exec(t)
                    const all = m ? `~${fmtQty(+m[1] * serves)}${m[2] ? '–' + fmtQty(+m[2] * serves) : ''} g` : null
                    return (
                      <tr key={k} className={n.total ? 'tot' : undefined}>
                        <td>{n.part.replace(/\*\*/g, '')}</td><td>{t}</td>{serves > 1 && <td>{all ?? `${t} ×${serves}`}</td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {r.nutritionNote && <div style={{ marginTop: 10 }}><Md text={r.nutritionNote} /></div>}
            </section>
          )}
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          {r.method.length > 0 && (
            <section className="chef-panel">
              <h2>Method</h2>
              <ol className="chef-steps">
                {r.method.map((s, k) => <li key={k}>{s.text}{s.why && <span className="chef-why">Why: {s.why}</span>}</li>)}
              </ol>
            </section>
          )}
          {r.sections.map((s, k) => (
            <section key={k} className="chef-panel">
              <h2>{s.title}</h2>
              <Md text={s.md} />
            </section>
          ))}
        </div>
      </div>
    </>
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
