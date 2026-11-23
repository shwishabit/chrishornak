import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import localFont from 'next/font/local'
import { getReview } from '@/lib/review-store'
import { REVIEW_CONTENT } from '@/content/reviews'
import { ReviewShell } from '@/components/review/ReviewShell'
import { FollowupShell } from '@/components/review/FollowupShell'
import '@/styles/review.css'

// Self-hosted (src/fonts), see the note in src/app/layout.tsx. Fraunces "full" = wght + opsz + SOFT (+ WONK at its default).
const serif = localFont({
  src: [
    { path: '../../../fonts/source-serif-4-latin-wght-normal.woff2', weight: '200 900', style: 'normal' },
    { path: '../../../fonts/source-serif-4-latin-wght-italic.woff2', weight: '200 900', style: 'italic' },
  ],
  variable: '--f-serif',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
})
const figtree = localFont({ src: '../../../fonts/figtree-latin-wght-normal.woff2', weight: '300 900', variable: '--f-figtree', display: 'swap' })
const fraunces = localFont({
  src: [
    { path: '../../../fonts/fraunces-latin-full-normal.woff2', weight: '100 900', style: 'normal' },
    { path: '../../../fonts/fraunces-latin-full-italic.woff2', weight: '100 900', style: 'italic' },
  ],
  variable: '--f-fraunces',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
})
const geist = localFont({ src: '../../../fonts/geist-latin-wght-normal.woff2', weight: '100 900', variable: '--f-geist', display: 'swap' })

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Design review',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const review = await getReview(token)
  const content = review ? REVIEW_CONTENT[review.slug] : undefined
  if (!review || !content) notFound()

  return (
    <div className={`${serif.variable} ${figtree.variable} ${fraunces.variable} ${geist.variable}`}>
      {content.followup ? (
        <FollowupShell token={token} content={{ ...content, followup: content.followup }} initial={review} />
      ) : (
        <ReviewShell token={token} content={content} initial={review} />
      )}
    </div>
  )
}
