/* InLight Coaching page updates, round 4 (2026-12-11): her Lana picture and her colors.
 * Built from her Google Chat of 2026-12-10: she liked the two right-hand Lana pictures (B and D) and asked
 * for them from new angles, by day and by night, in the same room; and she does not want the dark navy
 * background ("I LIKE BLUE the same BLUE color"). Same slug and link as rounds 1-3; new option key "P" and
 * new section keys (P1-P4, C1-C2), so her older notes stay in the database but do not show here.
 * Round 3 is in git history (917c710). Pictures in public/review/inlight/r4/: new Google Pics
 * illustrations made for her from pictures B and D. */
import type { ReviewContent, ReviewSection } from './types'

const DIR = '/review/inlight/'
const R4 = `${DIR}r4/`
const BLUE = '#1198D7'

/** A picture that opens full size in a new tab. */
const pic = (file: string, alt: string) =>
  `<a class="r3-zoom" href="${R4}${file}" target="_blank" rel="noopener" aria-label="${alt}: open full size"><img src="${R4}${file}" alt="${alt}" loading="lazy" style="width:100%;height:auto;border-radius:10px;display:block"></a>`

/** One part: her note(s), the new work, then my short reply. */
function part(key: string, label: string, o: { notes?: string[]; words: string; did?: string }): ReviewSection {
  const notes = o.notes?.length
    ? `<div class="r3-note"><span class="r3-lbl">Your note</span>${o.notes.map((n) => `<q>${n}</q>`).join('')}</div>`
    : ''
  const did = o.did ? `<p class="r3-did">${o.did}</p>` : ''
  return { key, label, html: `<div class="sec pad cp r3">${notes}${o.words}${did}</div>` }
}

const lana = (file: string, alt: string, caption: string) =>
  `<figure style="margin:0;max-width:820px">${pic(file, alt)}<figcaption class="r3-did" style="margin-top:8px">${caption}</figcaption></figure>`

/** A sample of the Meet Lana part of her Home page, in one color look. */
const look = (bg: string, head: string, text: string, btnBg: string, btnInk: string, border = 'transparent') =>
  `<div style="background:${bg};border:1px solid ${border};border-radius:14px;padding:clamp(22px,3.6vw,40px);display:flex;flex-direction:column;gap:12px;max-width:820px">
<p style="margin:0;font-size:19px;font-weight:700;color:${head};letter-spacing:.04em">MEET LANA</p>
<h3 class="display" style="margin:0;color:${head};font-size:clamp(26px,3vw,34px);line-height:1.15">Your coaching, between sessions.</h3>
<p style="margin:0;color:${text};font-size:19px;font-weight:600;line-height:1.5;max-width:60ch">Lana knows your goals and your progress, so you can check in any day and work through what comes up.</p>
<span style="align-self:flex-start;background:${btnBg};color:${btnInk};border-radius:6px;padding:11px 20px;font-size:19px;font-weight:700">Meet Lana</span>
</div>`

const NOTE_PICS =
  'I like the two right ones. Would you please rotate them from different angles and change the day and night time in the same environment?'
const NOTE_BLUE = 'I don’t like the navy dark background. I LIKE BLUE the same BLUE color.'

export const inlightPageUpdates: ReviewContent = {
  slug: 'inlight-page-updates',
  title: 'InLight: your Lana picture and colors',
  client: 'Svetlana Whitener, InLight Coaching',
  intro:
    'Svetlana, here are your new Lana pictures and two color looks in your blue. Tap Like beside each one you want, and add a note if you want a change. When you are done, go to Finish and press Finalize review.',
  assets: DIR,
  options: [
    {
      key: 'P',
      name: 'Round 4',
      story:
        'Pictures B and D from new angles, by day and by night, plus your blue in place of the dark navy. Tap any picture to see it full size.',
      theme: 't-inlight',
      palette: [BLUE, '#FAF7F0', '#C9A85C'],
      pages: [
        {
          key: 'lana',
          label: 'Lana pictures',
          sections: [
            part('P1', 'Picture B, daytime', {
              notes: [NOTE_PICS],
              words: lana('lana-b-day.jpg', 'Lana illustration B: a professional woman at her desk in morning sun, blue curtains', 'Picture B, seen from a new side. Morning sun, your blue curtains.'),
            }),
            part('P2', 'Picture B, evening', {
              words: lana('lana-b-night.jpg', 'Lana illustration B: the same woman and room in the evening, desk lamp on', 'The same room in the evening, with the desk lamp on.'),
            }),
            part('P3', 'Picture D, daytime', {
              words: lana('lana-d-day.jpg', 'Lana illustration D: a woman in an ivory cardigan at her laptop on a sunny day', 'Picture D, seen from a new side. A sunny day, your blue curtains.'),
            }),
            part('P4', 'Picture D, evening', {
              words: lana('lana-d-night.jpg', 'Lana illustration D: the same woman and room at night, city lights outside', 'The same room at night, with city lights outside.'),
              did: 'There is no dark navy in any of the four. Like the ones you want for Lana. If you like a day and an evening picture, I can use both.',
            }),
          ],
        },
        {
          key: 'colors',
          label: 'Your colors',
          sections: [
            part('C1', 'Look 1: blue background', {
              notes: [NOTE_BLUE],
              words: look(BLUE, '#FFFFFF', '#FFFFFF', '#FAF7F0', '#0B5E86'),
              did: 'Your bright blue fills the section. The white words and the ivory button sit on top.',
            }),
            part('C2', 'Look 2: light background with blue', {
              words: look('#FAF7F0', '#0B7FB8', '#2B3445', BLUE, '#FFFFFF', '#E4DDCD'),
              did: 'A light ivory section. Your blue is in the heading and the button. Like the look you want. Your gold stays as a small accent.',
            }),
          ],
        },
      ],
    },
  ],
  fineprint:
    'Round 4, December 11, 2026, built from your notes of December 10. The four Lana pictures are new illustrations I made for you from pictures B and D. Chris',
}
