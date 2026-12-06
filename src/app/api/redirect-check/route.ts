/* ── GET /api/redirect-check?domain= (a domain or any page address) ───────────────────────────────────────
 * Key-only engine route for SGM. Walks http/https x bare/www by hand and
 * returns every hop. Raw facts; the pure logic is in lib/redirect-check.ts.
 * ─────────────────────────────────────────────────────────────────────── */

import { NextRequest, NextResponse } from 'next/server'
import { USER_AGENT, checkHost, hasCheckKey } from '@/lib/fetch-guard'
import { checkRedirects, normalizeDomainInput, type HopDeps } from '@/lib/redirect-check'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const HOP_TIMEOUT = 8_000

const realDeps: HopDeps = {
  async fetchHop(url) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), HOP_TIMEOUT)
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,*/*' },
      })
      res.body?.cancel().catch(() => {})
      return { status: res.status, location: res.headers.get('location') }
    } finally {
      clearTimeout(timer)
    }
  },
  checkHost,
  now: () => Date.now(),
}

export async function GET(request: NextRequest) {
  if (!hasCheckKey(request.headers)) {
    return NextResponse.json({ error: 'Not available.' }, { status: 401 })
  }
  const input = request.nextUrl.searchParams.get('domain') ?? ''
  const norm = normalizeDomainInput(input)
  if (!norm) {
    return NextResponse.json(
      { error: 'Enter a domain like example.com, or a page like example.com/about.' },
      { status: 400 },
    )
  }
  const result = await checkRedirects(input, norm, realDeps)
  return NextResponse.json(result, { status: 200, headers: { 'Cache-Control': 'no-store' } })
}
