'use server'

import { isAdmin } from '@/lib/admin-auth'
import { addWeighIn, getTrip, setTrip } from '@/lib/admin-chef'
import type { ChefTrip } from '@/lib/chef-lib'

export type TripResult = { ok: true; trip: ChefTrip } | { ok: false; setup: boolean }

const ids = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length <= 300 && v.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 200) ? (v as string[]) : null

export async function tripGet(): Promise<TripResult> {
  if (!(await isAdmin())) return { ok: false, setup: false }
  return getTrip()
}

/** Send picks/ticks as add/remove deltas so two devices merge. A newer startedAt = "New trip". */
export async function tripSync(input: { startedAt: string; picksAdd: string[]; picksRemove: string[]; ticksAdd: string[]; ticksRemove: string[] }): Promise<TripResult> {
  if (!(await isAdmin())) return { ok: false, setup: false }
  const a = ids(input?.picksAdd), b = ids(input?.picksRemove), c = ids(input?.ticksAdd), d = ids(input?.ticksRemove)
  const s = typeof input?.startedAt === 'string' && input.startedAt.length <= 40 ? input.startedAt : ''
  if (!a || !b || !c || !d || !s || isNaN(new Date(s).getTime())) return { ok: false, setup: false }
  // Send the time back exactly as the database gave it. Postgres keeps microseconds; a JS Date
  // keeps milliseconds, so toISOString() made every trip look "older" and the database dropped the taps.
  return setTrip({ startedAt: s, picksAdd: a, picksRemove: b, ticksAdd: c, ticksRemove: d })
}

export interface WeighState { ok?: boolean; error?: string }

export async function saveWeighIn(_prev: WeighState, formData: FormData): Promise<WeighState> {
  if (!(await isAdmin())) return { error: 'Not signed in.' }
  const w = parseFloat(String(formData.get('weight') ?? '').replace(',', '.'))
  if (!isFinite(w) || w < 80 || w > 400) return { error: 'Enter a weight between 80 and 400 lb.' }
  const note = String(formData.get('note') ?? '').slice(0, 200)
  const r = await addWeighIn(Math.round(w * 10) / 10, note)
  if (r === 'ok') return { ok: true }
  return { error: r === 'setup' ? 'Database not set up yet. Nothing was saved.' : 'Could not save. Try again.' }
}
