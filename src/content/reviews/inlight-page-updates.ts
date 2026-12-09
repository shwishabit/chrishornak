/* InLight Coaching page updates, round 3 (2026-12-09): built from Svetlana's final round-2 notes
 * (review locked 2026-12-09 03:16 UTC, saved in Projects/inlight-coaching/Quick Page Updates/
 * svetlana-review-notes-2026-12-09-final.json). Same slug and link as rounds 1-2; new option key "R"
 * and new section keys, so her round-2 notes (N1…, X1…, L1…, Q1…) stay in the database but do not
 * show beside the round-3 words. Source of the words: Quick Page Updates/round-3-preview/index.html
 * (editor + designer checked). Pictures in public/review/inlight/r3/: hers (from her email of
 * 2026-12-09 and her live site), plus B3 + C1 from Unsplash (credits in the fineprint). */
import type { ReviewContent, ReviewSection } from './types'

const DIR = '/review/inlight/'
const R3 = `${DIR}r3/`

/** A picture that opens full size in a new tab. */
const pic = (file: string, alt: string, cls = '') =>
  `<a class="r3-zoom ${cls}" href="${R3}${file}" target="_blank" rel="noopener" aria-label="${alt}: open full size"><img src="${R3}${file}" alt="${alt}" loading="lazy"></a>`

/** One part: her note(s), the new words, then my short reply. */
function part(key: string, label: string, o: { notes?: string[]; lbl?: string; words: string; did?: string }): ReviewSection {
  const notes = o.notes?.length
    ? `<div class="r3-note"><span class="r3-lbl">${o.lbl ?? (o.notes.length > 1 ? 'Your notes' : 'Your note')}</span>${o.notes.map((n) => `<q>${n}</q>`).join('')}</div>`
    : ''
  const did = o.did ? `<p class="r3-did">${o.did}</p>` : ''
  return { key, label, html: `<div class="sec pad cp r3">${notes}${o.words}${did}</div>` }
}

/** The new words shown the way her site will look. */
const site = (url: string, inner: string) => `<div class="r3-site"><p class="r3-url">${url}</p>${inner}</div>`

/** The new words of the email, shown as an email. */
const mail = (label: string, inner: string) => `<div class="r3-mail"><p class="r3-url">${label}</p>${inner}</div>`

const tile = (file: string, alt: string, title: string, line: string, cls = '') =>
  `<div class="r3-tile">${pic(file, alt, cls)}<div class="t"><b>${title}</b><span>${line}</span></div></div>`

export const inlightPageUpdates: ReviewContent = {
  slug: 'inlight-page-updates',
  title: 'InLight: round 3 of your page updates',
  client: 'Svetlana Whitener, InLight Coaching',
  intro:
    'Svetlana, round 3 is ready, built from your notes. Thank you for every one of them. Each part shows your note, then the new words the way they will read on your site, with my short reply under them. The parts you liked in round 2 stay as they were. Tap Like, Don’t like or Change it beside each part, and answer the two questions at the end. If everything looks right, go to Finish and press Finalize review, and I will put it on your site.',
  assets: DIR,
  options: [
    {
      key: 'R',
      name: 'Round 3',
      story:
        'Your note comes first in each part, then the new words in your site’s navy, ivory and gold, then my reply. Tap any picture to see it full size.',
      theme: 't-inlight',
      palette: ['#142240', '#FAF7F0', '#C9A85C', '#1198D7'],
      pages: [
        {
          key: 'home',
          label: 'Home',
          sections: [
            part('R1', 'Four picture links', {
              notes: ['I like having the four images on the HOME page that will take the clients to the four different directions… This HOME page will stand out this way.'],
              words: site(
                'inlightcoaching.com · right under the top of the page',
                `<h3 class="display">Where would you like to begin?</h3><div class="r3-tiles">${tile('b3.jpg', 'An empty boardroom with tall windows', 'Executive Path', 'Strategic clarity, guided by EQ.')}${tile('inner.webp', 'Sunlight through a forest onto a path', 'Inner CEO Path', 'Lead with unshakeable purpose.')}${tile('ei.jpg', 'InLight diagram: IQ think, YOU act, EQ feel', 'InLight Philosophy', 'From high performance to sustainable excellence.', 'dia')}${tile('c1.jpg', 'A woman in silhouette with a phone by a big window', 'Meet Lana', 'Your coaching, between sessions.')}</div>`,
              ),
              did: 'Every visitor sees your four paths first. Pictures: the boardroom you liked (B3), your forest path from the Inner CEO card, your EI diagram, and the phone photo you chose for Lana. The rest of Home stays as you liked it in round 2, with the new order: top of the page, four picture links, The Leadership Gap, The InLight Philosophy, Choose Your Evolution, Meet Lana, Meet Svetlana, Who We Work With, your client quotes and logos, Your Invitation.',
            }),
            part('R2', 'Choose Your Evolution', {
              notes: ['Maybe we can keep Choose Your Evolution with TWO options the way it is now? …Maybe it is a good idea to add the points to The Inner path, too? …I like the term: Executive Algorithm'],
              words: site(
                'inlightcoaching.com · Choose Your Evolution',
                `<h3 class="display">Choose Your Evolution</h3><p>Two paths. Both start with you. Choose the one that will initiate a lasting change.</p>
<div class="r3-cards">
<div><p class="r3-eyebrow">Executive Path</p><h4>The Executive Algorithm</h4><p>Your next level of leadership starts within. We strengthen your executive presence, sharpen your strategic foresight and build a team that owns its results.</p>
<ul class="r3-checks"><li>Executive presence</li><li>Strategic clarity</li><li>Confident decisions</li><li>From control to trust</li><li>Accountable teams</li><li>Difficult conversations</li><li>Leading change</li></ul><span class="r3-btn">Explore the Executive Path →</span></div>
<div><p class="r3-eyebrow">Inner Path</p><h4>The Inner CEO Path</h4><p>Activate self-mastery by mapping your primal “mattering instinct.” We re-architect your identity so your leadership is imbued with unshakeable purpose.</p>
<ul class="r3-checks"><li>Solving the “Mattering Gap”</li><li>Existential alignment &amp; values</li><li>Conviction-driven leadership</li><li>Responding, not reacting</li><li>Your Mattering Map</li><li>Deep listening</li><li>A legacy with purpose</li></ul><span class="r3-btn">Explore the Inner CEO Path →</span></div>
</div>`,
              ),
              did: 'Both paths are back, each with seven points so the two paths sit side by side as equals. The Inner CEO card keeps your title and words; its last four points come from your Inner CEO Activation steps. The Executive points are short forms of your round-2 points, so each fits on one line. If you prefer the longer wording, I will put it back. You wrote “a longing change”; I read it as “lasting.”',
            }),
            part('R3', 'Meet Lana and Meet Svetlana', {
              notes: ['Lana is an AI companion built on my UNIQUE coaching innovative algorithm.', '1) Yes 2) Your path into executive coaching: international business leadership (VP role) a company of your own, and executive HR'],
              words: `<div class="r3-plain"><p><b>Meet Lana:</b> “She is built on my unique, innovative coaching algorithm.”</p><p><b>Meet Svetlana:</b> “My own path started in business: international business leadership as a vice president, a company of my own, and executive HR.”</p></div>`,
              did: 'Your algorithm line now reads the same on Home, the Lana page, My Journey and the email. Your 6,000+ coaching hours stay in, as you confirmed.',
            }),
          ],
        },
        {
          key: 'lana',
          label: 'Lana page',
          sections: [
            part('R4', 'What Lana is', {
              notes: ['I assume the current PayPal buttons will stay the same. Yes? Also, please use the image on Meet Lana page… only on the top.'],
              words: site(
                'inlightcoaching.com/between-sessions · What Lana is',
                `<div class="r3-phone"><div><p class="r3-eyebrow">What Lana is</p><p><b>The Space of Choice.</b> Sixty guided seconds before the conversation you are bracing for: breathe, locate it, name it, remember what you know to be true, choose.</p><p>Lana is a private AI companion built on my unique, innovative coaching algorithm.</p></div><div class="r3-frame">${pic('breathe.png', 'The Breathe screen from the Lana app')}</div></div>`,
              ),
              did: '<b>Yes, your PayPal buttons stay exactly as they are.</b> One photo only, at the top: the phone photo you chose. Thank you for the screenshots: your real “Breathe” screen sits beside The Space of Choice, in a phone frame, so visitors see Lana itself. The words you liked stay.',
            }),
          ],
        },
        {
          key: 'journey',
          label: 'My Journey',
          sections: [
            part('R5', 'Your new My Journey page', {
              notes: ['I think My Journey page content that I have now is weak. I’d like to minimize and make it stand out more. Connect it to the new brand.'],
              words: site(
                'inlightcoaching.com/about-me',
                `<div class="r3-mj"><div><p class="r3-eyebrow">Executive Leadership · Emotional Intelligence · AI-Enhanced Coaching</p><h3 class="display r3-big">From the executive seat to the coach’s chair.</h3>
<p>I was born in Russia. After earning my MBA at the Ural State University of Economics<sup class="r3-n">1</sup>, I built my career in international business. By 28, I was Vice President of Business Development at URAL, an international trade conglomerate<sup class="r3-n">2</sup>, navigating complex business challenges through my country’s economic transition. In 1992, I founded my own company<sup class="r3-n">3</sup>.</p>
<p>In 1998, I moved to the United States<sup class="r3-n">4</sup>. As Director of Human Resources at the Coaches Training Institute in San Rafael<sup class="r3-n">5</sup>, I deepened my understanding of leadership, human dynamics and what makes organizations work. In 2007, I founded InLight Coaching<sup class="r3-n">4</sup>.</p></div>
${pic('svetlana.jpg', 'Svetlana Whitener in her library', 'r3-portrait')}</div>
<div class="r3-stats"><div><b>20+</b>Years of experience</div><div><b>MCC</b>Master Certified Coach, ICF</div><div><b>6,000+</b>Hours of one-on-one coaching</div></div>
<h4>How I work</h4><p>I believe the real leadership gap is rarely skill, intelligence or ambition. It is staying self-aware, emotionally grounded and effective under pressure. My work combines practical business insight with Executive Emotional Intelligence, so my clients lead with clarity, presence and sustainable impact.</p>
<div class="r3-two">${pic('energy.png', 'InLight diagram: your emotional energy zones')}${pic('living.png', 'InLight diagram: where are you living? Past, present, future')}</div>
<h4>Coaching in the AI era</h4><p>Today I bring my method into the AI era through Lana, my AI coaching companion, built on my unique, innovative coaching algorithm. Lana doesn’t replace our work together. She extends it, between sessions.</p><span class="r3-btn">Meet Lana →</span>
<h4>Writing</h4><p>Author of <i>The Continuing Epiphany: Discover Your Guiding Light with EI Coaching</i>, and more than 80 articles for Forbes and other publications<sup class="r3-n">6</sup>.</p>
<div class="r3-certs"><img src="${R3}cert-icf.png" alt="ICF Member"><img src="${R3}cert-mcc.png" alt="ICF Master Certified Coach"><img src="${R3}cert-cpcc.png" alt="CPCC Certified Co-Active Professional Coach"><img src="${R3}cert-hogan.png" alt="Hogan certified"><img src="${R3}cert-eqi.jpg" alt="EQ-i 2.0 certified"><img src="${R3}cert-eq360.jpg" alt="EQ 360 certified"></div>
<div class="r3-vid">${pic('video.jpg', 'Your clients’ video: the five stages of discovery', 'r3-play')}<p>A few of my clients made this video about my Emotional Intelligence Leadership Coaching Model.</p></div>
<div class="r3-close"><h4>You matter.</h4><p>Lead with clarity. Inspire with heart. Make your leadership, and your life, matter.</p><span class="r3-btn">Schedule an Introductory Conversation</span><p>Yours, Svetlana</p></div>`,
              ),
              did: 'The page now opens with your story, which no other page tells, and it is much shorter. Your photo, your certifications and your clients’ video stay. Both of your new diagrams sit under “How I work.” The small gold numbers match the facts under Questions.',
            }),
          ],
        },
        {
          key: 'email',
          label: 'Lana email',
          sections: [
            part('R6', 'Opening: your story', {
              notes: ['Chris, I am thinking about opening my heart to my clients with this email.'],
              words: mail(
                'Email · subject: The gold is in what you do after',
                `<p>Dear <i>first name</i>,</p>
<p>One day I was in the <span class="r3-miss"></span> with my daughter Dina, and she said something that stopped me in my tracks: “Mom, I can’t believe how full of energy you still are, after talking to clients all day, no less.”</p>
<p>She’s right. This work doesn’t drain me. It fuels me, because it is not just a job. It is a calling.</p>
<p>And in this moment of AI disruption, I keep asking myself: how can I be even more meaningful for the people I serve?</p>
<p>With my team, from MIT and Harvard, we didn’t just ask that question. We built an answer.</p>
<p>Meet Lana, my AI coaching companion. She supports my clients between sessions with my level of commitment and compassionate accountability.</p>`,
              ),
              did: 'Your story opens the email, in your words. One word seems to be missing; see Questions. The subject line, the preview line and the closing part stay as you liked them.',
            }),
            part('R7', 'Why Lana', {
              did: 'Your story now introduces Lana, so this part goes straight to what she does.',
              words: mail(
                'Email · why Lana',
                `<p>In more than 20 years of coaching, I have seen where the gold is: in what you do after the session.</p>
<p>Insight happens when we talk. Change happens in a demanding meeting, in a difficult conversation, in the moment an old fear says “I should” or “I’m afraid.” That is where most of us slip back. We still know what we learned. We just have no one beside us in that moment.</p>
<p>Lana is built on my unique, innovative coaching algorithm. She is with you on the ordinary days, when the real work happens:</p>
<ul class="r3-checks"><li>Before a hard conversation, her 60-second Space of Choice helps you breathe, see what is happening, and choose how you want to show up.</li><li>Three short daily check-in questions keep you close to your commitments.</li><li>She listens for “I should,” “I have to” and “I’m afraid,” and helps you see the belief underneath.</li><li>You can see your progress: the beliefs you challenged and the steps you took.</li></ul>`,
              ),
            }),
            part('R8', 'Trust and your clients’ words', {
              notes: ['I am thinking about adding two or three testimonials from a few executive clients here.'],
              words: mail(
                'Email · trust and your clients’ words',
                `<p>Lana is not me, and she will always tell you she is an AI. She is not therapy. Your conversations are encrypted and are never used to train AI models. I see your progress, not your private conversations. If you need a person, Lana stops, points you to help, and lets me know.</p>
<p>What a few of my clients have said about our work together:</p>
<blockquote>“Svetlana is an exceptional executive coach. She brings clarity, challenge, and deep EI to every conversation.”<cite>Gaby Poirier, Group President, Westinghouse</cite></blockquote>
<blockquote>“Her EQ coaching resulted in two promotions within a year by focusing on growth and alignment.”<cite>Emily Tsai, Sr. Director, Karius</cite></blockquote>
<blockquote>“She coaches from a place of compassion and has made me a significantly better leader. She truly changed my life.”<cite>Albert Gosling, VP, Macy’s</cite></blockquote>`,
              ),
              did: 'These three come from the quotes on your Home page, shortened but not reworded. Swap any of them for others you prefer.',
            }),
          ],
        },
        {
          key: 'photos',
          label: 'Photos',
          sections: [
            part('R9', 'Your picture choices', {
              notes: ['Let’s look for another image for the philosophy.', 'Let’s keep the old images for now… The only image I like is B3.'],
              words: `<div class="r3-plain r3-pics"><figure>${pic('ei.jpg', 'InLight diagram: IQ think, YOU act, EQ feel')}<figcaption><b>The InLight Philosophy:</b> your EI diagram. It shows “intellectual strength with emotional depth” in one picture.</figcaption></figure><figure>${pic('b3.jpg', 'An empty boardroom with tall windows')}<figcaption><b>B3</b> goes on the Executive Path picture link. All your other pictures stay.</figcaption></figure></div>`,
              did: 'If the Table of Silence, globe or BetterUp pictures are yours to use, tell me and I will add them.',
            }),
          ],
        },
        {
          key: 'questions',
          label: 'Questions',
          sections: [
            part('R10', 'Facts for My Journey', {
              words: `<div class="r3-plain"><h3 class="display">Facts for My Journey</h3><p>These come from your branding document. Please tell me in the note if any is wrong:</p>
<ol class="r3-facts"><li><sup>1</sup>MBA from the Ural State University of Economics</li><li><sup>2</sup>Vice President of Business Development at URAL, an international trade conglomerate, by 28</li><li><sup>3</sup>Your own company, founded in 1992</li><li><sup>4</sup>Moved to the United States in 1998; founded InLight Coaching in 2007</li><li><sup>5</sup>Director of Human Resources at the Coaches Training Institute, San Rafael</li><li><sup>6</sup>More than 80 articles for Forbes and other publications</li></ol></div>`,
            }),
            part('R11', 'The missing word in your story', {
              words: `<div class="r3-plain"><h3 class="display">The missing word in your story</h3><p>“One day I was in the ___ with my daughter Dina.” Which word goes there? Type it in the note.</p></div>`,
            }),
          ],
        },
      ],
    },
  ],
  fineprint:
    'Round 3, December 9, 2026, built from your notes of December 8. Your pictures, diagrams, certifications and video are your own. The boardroom photo (B3) and the phone photo are from Unsplash (free to use): Benjamin Child and Fotógrafo Samuel Cruz. Chris',
}
