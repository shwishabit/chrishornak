/* ── Chef data layer (server-side) ────────────────────────────────────────
 * Health data. Every function here is called only after isAdmin() is true (the page
 * and every server action re-check it). Nothing is logged except a one-word status.
 *   - chef_state / chef_trip / chef_weigh_ins (migration 0026) through admin_check()-gated RPCs.
 *   - CHEF_FIXTURE=1 (never in production): read the JSON that chef-sync.mjs --out wrote
 *     (CHEF_FIXTURE_FILE) and keep trip + weigh-in writes in memory. For local tests only.
 * Fails soft: 'setup' = the migration is not applied yet.
 * ─────────────────────────────────────────────────────────────────────── */
import 'server-only'
import { readFileSync } from 'node:fs'
import { getSupabase } from './supabase'
import { adminKey } from './admin-auth'
import type { ChefBlob, ChefTrip } from './chef-lib'

export type ChefLoad =
  | { status: 'ok'; blob: ChefBlob; updatedAt: string }
  | { status: 'setup' | 'empty' | 'error' }

const fixtureOn = () => process.env.NODE_ENV !== 'production' && process.env.CHEF_FIXTURE === '1' && !!process.env.CHEF_FIXTURE_FILE

interface Mem { trip: ChefTrip; weighs: { weight: number; note: string; at: string }[] }
const g = globalThis as unknown as { __chefMem?: Mem }
const mem = (): Mem => (g.__chefMem ??= { trip: { picks: [], ticks: [], startedAt: new Date(0).toISOString() }, weighs: [] })

const isSetupError = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST202' || e.code === '42883' || e.code === '42P01' || /could not find the function|does not exist|schema cache/i.test(e.message ?? ''))

async function call<T>(fn: string, args: Record<string, unknown>): Promise<{ ok: true; data: T } | { ok: false; setup: boolean }> {
  const sb = getSupabase()
  const key = adminKey()
  if (!sb || !key) return { ok: false, setup: false }
  const { data, error } = await sb.rpc(fn, { p_secret: key, ...args })
  if (error) return { ok: false, setup: isSetupError(error) }
  return { ok: true, data: data as T }
}

export async function getChef(): Promise<ChefLoad> {
  if (fixtureOn()) {
    try {
      const blob = JSON.parse(readFileSync(process.env.CHEF_FIXTURE_FILE as string, 'utf8')) as ChefBlob
      return { status: 'ok', blob, updatedAt: blob.generated_at }
    } catch { return { status: 'error' } }
  }
  const r = await call<Record<string, { data: ChefBlob; updated_at: string }>>('chef_state_admin', {})
  if (!r.ok) return { status: r.setup ? 'setup' : 'error' }
  const row = r.data?.blob
  if (!row || !row.data || !Array.isArray(row.data.meals)) return { status: 'empty' }
  return { status: 'ok', blob: row.data, updatedAt: row.updated_at }
}

interface TripRow { picks: string[]; ticks: string[]; started_at: string }
const fromRow = (t: TripRow): ChefTrip => ({ picks: t.picks ?? [], ticks: t.ticks ?? [], startedAt: t.started_at })

export async function getTrip(): Promise<{ ok: true; trip: ChefTrip } | { ok: false; setup: boolean }> {
  if (fixtureOn()) return { ok: true, trip: mem().trip }
  const r = await call<TripRow>('chef_trip_get', {})
  return r.ok ? { ok: true, trip: fromRow(r.data) } : r
}

export interface TripDelta { startedAt: string; picksAdd: string[]; picksRemove: string[]; ticksAdd: string[]; ticksRemove: string[] }

export async function setTrip(d: TripDelta): Promise<{ ok: true; trip: ChefTrip } | { ok: false; setup: boolean }> {
  if (fixtureOn()) {
    const m = mem()
    let t = m.trip
    if (d.startedAt > t.startedAt) t = { picks: [], ticks: [], startedAt: d.startedAt }
    else if (d.startedAt < t.startedAt) return { ok: true, trip: t }
    const picks = new Set([...t.picks, ...d.picksAdd]); d.picksRemove.forEach((x) => picks.delete(x))
    const ticks = new Set([...t.ticks, ...d.ticksAdd]); d.ticksRemove.forEach((x) => ticks.delete(x))
    m.trip = { picks: [...picks], ticks: [...ticks], startedAt: t.startedAt }
    return { ok: true, trip: m.trip }
  }
  const r = await call<TripRow>('chef_trip_set', {
    p_started_at: d.startedAt, p_picks_add: d.picksAdd, p_picks_remove: d.picksRemove, p_ticks_add: d.ticksAdd, p_ticks_remove: d.ticksRemove,
  })
  return r.ok ? { ok: true, trip: fromRow(r.data) } : r
}

export interface PendingWeigh { weight: number; note: string; at: string }

export async function addWeighIn(weight: number, note: string): Promise<'ok' | 'setup' | 'error'> {
  if (fixtureOn()) { mem().weighs.push({ weight, note, at: new Date().toISOString() }); return 'ok' }
  const r = await call<boolean>('chef_weigh_in_add', { p_weight: weight, p_note: note || null })
  return r.ok ? 'ok' : r.setup ? 'setup' : 'error'
}

/** Weigh-ins typed on the page that the next sync has not written into weigh-ins.md yet. */
export async function getPendingWeighIns(): Promise<PendingWeigh[]> {
  if (fixtureOn()) return mem().weighs
  const r = await call<{ weight_lb: number; note: string | null; entered_at: string }[]>('chef_weigh_ins_unpulled', {})
  return r.ok ? (r.data ?? []).map((w) => ({ weight: Number(w.weight_lb), note: w.note ?? '', at: w.entered_at })) : []
}
