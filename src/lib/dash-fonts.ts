import localFont from 'next/font/local'

/* Nostromo look (2026-10-15): IBM Plex Mono is the dashboard's one font; Plex Sans Condensed is only
 * the small grey detail line on each Feed item. Loaded here, applied on the dashboard wrapper only,
 * so the rest of the site keeps Sora + Inter. Self-hosted (src/fonts), see src/app/layout.tsx. */
export const plexMono = localFont({
  src: [
    { path: '../fonts/ibm-plex-mono-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../fonts/ibm-plex-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/ibm-plex-mono-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-plex-mono',
  display: 'swap',
  adjustFontFallback: false,
  fallback: ['ui-monospace', 'Menlo', 'Consolas', 'monospace'],
})
export const plexCond = localFont({
  src: '../fonts/ibm-plex-sans-condensed-latin-400-normal.woff2',
  weight: '400',
  variable: '--font-plex-cond',
  display: 'swap',
})
