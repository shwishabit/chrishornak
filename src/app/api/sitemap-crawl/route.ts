/* ── GET /api/sitemap-crawl?url= ───────────────────────────────────────────
 * Key-only engine route for SGM's sitemap generator. Streams NDJSON: start,
 * progress, done (or error), with an empty heartbeat line every 10 s. The
 * crawl itself is lib/sitemap-crawl.ts; this file only wires the real fetch.
 * ─────────────────────────────────────────────────────────────────────── */

import { NextRequest, NextResponse } from 'next/server'
import { FETCH_TIMEOUT, hasCheckKey, pageErrorMessage, resolveAndCheck, safeFetch } from '@/lib/fetch-guard'
import { crawlSite, prepareCrawl, PAGE_MAX_BYTES } from '@/lib/sitemap-crawl'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

const HEARTBEAT_MS = 10_000

export async function GET(request: NextRequest) {
  if (!hasCheckKey(request.headers)) {
    return NextResponse.json({ error: 'Not available.' }, { status: 401 })
  }
  const input = request.nextUrl.searchParams.get('url') ?? ''
  const startedAt = Date.now()
  const encoder = new TextEncoder()
  let closed = false

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        if (!closed) controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`))
      }
      const beat = setInterval(() => {
        if (!closed) controller.enqueue(encoder.encode('\n'))
      }, HEARTBEAT_MS)
      const finish = () => {
        clearInterval(beat)
        if (!closed) {
          closed = true
          controller.close()
        }
      }
      const fetchPage = (url: string, maxBytes: number = PAGE_MAX_BYTES) => safeFetch(url, maxBytes, FETCH_TIMEOUT)

      try {
        const prep = await prepareCrawl(input, {
          fetchPage,
          isBlockedHost: resolveAndCheck,
          pageError: pageErrorMessage,
        })
        if (!prep.ok) {
          send({ type: 'error', error: prep.error })
          return finish()
        }
        const { robots } = prep.crawl
        send({
          type: 'start',
          origin: prep.crawl.origin,
          robots: { status: robots.status, crawlDelay: robots.crawlDelay, sitemaps: robots.sitemaps },
        })
        const result = await crawlSite(
          prep.crawl,
          { fetchPage, now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) },
          { startedAt, shouldAbort: () => closed },
          (read, queued) => send({ type: 'progress', read, queued }),
        )
        send({ type: 'done', result })
      } catch {
        send({ type: 'error', error: 'The crawl hit a problem and stopped. Try again in a minute.' })
      }
      finish()
    },
    cancel() {
      closed = true
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  })
}
