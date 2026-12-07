/* InLight Coaching quick page updates (2026-12-07): copy drafts for Svetlana's live Squarespace site
 * (Home, Executive Coaching, Lana page, My Journey) + the Lana email + photo options, section by section.
 * Source of every line: Projects/inlight-coaching/Quick Page Updates/drafts-v1.md. Lana prices from
 * inlightcoaching.com/joincompanion, privacy lines from /companion-privacy (both read 2026-12-07).
 * Photos: Unsplash previews (600x315) in public/review/inlight/, credits in the fineprint. */
import type { ReviewContent, ReviewSection } from './types'

const DIR = '/review/inlight/'

/** One block of copy: a "where it goes" line, the current text (struck), and the new text. */
function sec(key: string, label: string, o: { where?: string; now?: string; html: string; keep?: string }): ReviewSection {
  const where = o.where ? `<p class="cp-where">${o.where}</p>` : ''
  const now = o.now ? `<div class="cp-now"><span class="cp-tag">On your site now</span><s>${o.now}</s></div>` : ''
  const keep = o.keep ? `<p class="cp-keep">${o.keep}</p>` : ''
  return { key, label, html: `<div class="sec pad cp">${where}${now}<div class="cp-new"><span class="cp-tag">${o.now ? 'New' : 'New section'}</span>${o.html}</div>${keep}</div>` }
}

/** A plain note or question block with no copy to compare. */
function note(key: string, label: string, html: string): ReviewSection {
  return { key, label, html: `<div class="sec pad cp"><div class="cp-q">${html}</div></div>` }
}

/** Three photo options for one spot; the first is Chris's pick. */
function photos(key: string, label: string, why: string, list: [string, string, string][]): ReviewSection {
  const cards = list
    .map(([file, alt, by], i) => `<figure class="${i === 0 ? 'cp-pick' : ''}"><img src="${DIR}${file}" width="600" height="315" alt="${alt}" loading="lazy"><figcaption><b>${key.slice(1)}${i + 1}${i === 0 ? ' · my pick' : ''}</b> Photo by ${by} on Unsplash</figcaption></figure>`)
    .join('')
  return { key, label, html: `<div class="sec pad cp"><p class="cp-where">${why}</p><div class="cp-photos">${cards}</div></div>` }
}

export const inlightPageUpdates: ReviewContent = {
  slug: 'inlight-page-updates',
  title: 'InLight: your page updates and Lana email',
  client: 'Svetlana Whitener, InLight Coaching',
  intro:
    'Svetlana, here are the new words for your Home, Executive Coaching, Lana and My Journey pages, plus Lana’s email and photo options. Your design stays as it is. In place of the athlete, I used the language from your own branding document: from high performance to sustainable excellence, respond rather than react, lead from your light. Pick a page at the top, tap Like, Don’t like or Change it next to each part, and type anything you want changed. When you are done, go to Finish and press Finalize review. Your edits are welcome through December 11.',
  assets: DIR,
  options: [
    {
      key: 'S',
      name: 'Your page updates',
      story:
        'Each part shows the words on your site now, crossed out, and the new words beside them. New sections have only the new words.',
      theme: 't-inlight',
      palette: ['#142240', '#FAF7F0', '#1198D7'],
      pages: [
        {
          key: 'home',
          label: 'Home',
          sections: [
            sec('H1', 'New: The InLight Approach', {
              where: 'After “The Path to Transformation isn’t AI. It’s Human.”, before “Choose Your Evolution”.',
              html: `<h3 class="display">The InLight Approach</h3><p class="cp-sub">From high performance to sustainable excellence.</p>
<p>Exceptional leadership starts within. It becomes visible in the impact you have on the people around you. My coaching brings together emotional intelligence, executive experience and strategic thinking to strengthen four dimensions:</p>
<ul><li><b>Self-Awareness.</b> Recognize your triggers, beliefs, patterns, strengths and blind spots.</li>
<li><b>Emotional Intelligence.</b> Navigate emotions, respond rather than react, and build stronger relationships.</li>
<li><b>Strategic Leadership.</b> Rise above operational demands, widen your view and lead transformation.</li>
<li><b>Relational Impact.</b> Build trust, communicate with influence, delegate with confidence and grow accountable teams.</li></ul>
<p>Intellectual strength with emotional depth. Strategic vision with human connection.</p>`,
            }),
            sec('H2', 'Line under “Choose Your Evolution”', {
              now: 'Select the trajectory that aligns with your championship level.',
              html: '<p>Two paths. Both start with you. Choose the one that fits where you are now.</p>',
            }),
            sec('H3', 'Executive path card', {
              now: 'The Executive Athlete · The 90/10 Training Path · “Pros spend 90% of their time training and 10% performing…” · High-Performance skill drills · Enter Your Executive Training',
              html: `<h3 class="display">Executive Path: The Strategic Leader</h3><p class="cp-sub">Strategic Clarity, Guided by EQ</p>
<p>You already know how to perform. The next level asks for something different: leading change while you are in the middle of it. We work on the patterns that pull you back into firefighting, so you spend your time shaping outcomes instead of reacting to them.</p>
<ul class="cp-checks"><li>Honest feedback at the right moment</li><li>Responding, not reacting, under pressure</li><li>Overcoming avoidance stories</li></ul>
<span class="cp-btn">Explore the Executive Path</span>`,
              keep: 'The Inner CEO card next to it stays as it is.',
            }),
            sec('H4', 'Executive steps', {
              now: 'The Executive Algorithm · “…from operational leader to visionary champion.” · 2. Refuel · 4. Command Championship',
              html: `<h3 class="display">From Reacting to Leading</h3><p class="cp-sub">Four steps from operational leader to visionary leader.</p>
<ol><li><b>Pinpoint, The Truth.</b> See the interpersonal patterns and avoidance stories that quietly limit your impact.</li>
<li><b>Respond, Under Pressure.</b> Use your emotional intelligence to respond, not react, when the stakes and the pace are high.</li>
<li><b>Align, Strategy and Timing.</b> Adjust when reality changes the plan, so your strategy stays responsive, resilient and effective.</li>
<li><b>Lead, The Change.</b> Lead with the presence and insight AI cannot give, and build a team that owns its results.</li></ol>`,
              keep: 'The Inner CEO Activation steps stay as they are.',
            }),
            sec('H5', 'New: Meet Lana', {
              where: 'After the Inner CEO steps, before the “About me” part.',
              html: `<h3 class="display">Meet Lana</h3><p class="cp-sub">Your InLight AI Coaching Companion</p>
<p>The path to transformation is human. But much of it happens when I am not in the room: the conversation you keep putting off, the decision you keep postponing, the moment you catch yourself reacting instead of choosing. Lana is there for those moments. She is built on my coaching method. She always tells you she is an AI. And anything serious comes back to me.</p>
<p>AI provides continuity. Human coaching provides depth.</p>
<p class="cp-small">For my current and former clients, from $50 a month.</p>
<span class="cp-btn">Meet Lana →</span>`,
            }),
            sec('H6', 'About me part', {
              now: 'Unlock your championship level. · “…their current plateau is a failure of training, not talent.”',
              html: '<h3 class="display">Make your leadership matter.</h3><p>My work is for leaders who realize that their plateau is not about talent. It is about clarity.</p>',
              keep: 'The rest of this part, your numbers and your testimonials stay as they are.',
            }),
            sec('H7', 'Menu', { now: 'Companion (beta)', html: '<p>Meet Lana</p>' }),
          ],
        },
        {
          key: 'exec',
          label: 'Executive Coaching',
          sections: [
            sec('X1', 'Program name and intro', {
              now: 'The Executive Athlete Training Program · “…championship-level technics…”',
              html: `<h3 class="display">The Executive EQ Coaching Program</h3>
<p>Stop buying answers and start your transformation. My Executive EQ Coaching Program uses your emotional intelligence to sharpen strategic foresight, lead change with confidence and drive results that last. It works in the messy human reality that AI will never master.</p>`,
              keep: 'Your page title, “Master Strategic Clarity in an Age of Disruption”, stays.',
            }),
            sec('X2', 'What I help you fix', {
              now: 'The Failure of Talent: What I Fix · “…the 90/10 training model…” · Championship Execution',
              html: `<h3 class="display">What I Help You Fix</h3>
<p>Plateaus at the senior level are rarely about skill. They are about vision. When the pace of disruption outruns your inner bandwidth, performance erodes. I help you name the “avoidance stories” that keep you stuck in firefighting mode.</p>
<p><b>Operational Firefighting.</b> Urgent demands hijack your focus. Together we make room for you to shape outcomes instead of only reacting to situations.</p>
<p><b>Sustainable Impact.</b> Moving from performance to impact. We track your energy and strategic foresight so your results last and hold up under pressure.</p>`,
              keep: 'The “Support” Trap, The Accountability Gap and Decision Fatigue &amp; Noise stay as they are.',
            }),
            sec('X3', 'The coaching process', {
              now: 'The Training System · “…visionary athletes…” · Refuel Presence · Championship Command',
              html: `<h3 class="display">The Coaching Process</h3><p class="cp-sub">From reactive operator to strategic, visionary leader, through a human-led process.</p>
<p><b>2. Respond Under Pressure.</b> Learn to respond, not just react. Apply EQ that changes how you handle high-stakes pressure and organizational heat.</p>
<p><b>4. Lead the Change.</b> Move from check-ins to unshakeable presence. Become the change your organization needs to grow.</p>`,
              keep: 'Steps 1 (Pinpoint Truth) and 3 (Truth Timing) stay as they are.',
            }),
            sec('X4', 'Closing: one new line about Lana', {
              where: 'At the end of the “Stop Performing. Start Transforming.” paragraph. The heading, the three promises, “Let’s talk”, your FAQ and client examples all stay.',
              html: '<p>Between our sessions, Lana, my AI coaching companion, keeps the work moving.</p>',
            }),
          ],
        },
        {
          key: 'lana',
          label: 'Lana page',
          sections: [
            sec('L1', 'Opening', {
              now: 'Your coaching doesn’t end when our session does. …',
              html: `<h3 class="display">Meet Lana.</h3><p class="cp-sub">Your coaching doesn’t end when the session does.</p>
<p>The real work happens between our conversations: the meeting where you choose to speak, the pause before you react, the belief you catch mid-sentence. Lana, the InLight AI Coaching Companion, is there for exactly those moments.</p>`,
            }),
            sec('L2', 'New: Who Lana is for', {
              where: 'Your page says Lana comes only with a coaching engagement. This welcomes your former clients too.',
              html: `<h3 class="display">Who Lana is for</h3>
<ul><li><b>Current clients.</b> Lana keeps our work moving between sessions.</li>
<li><b>Former clients.</b> You can come back today. You do not need a new coaching engagement to use Lana.</li>
<li><b>New clients.</b> Lana comes with coaching. We begin with 12 sessions together. <span class="cp-link">Book a Clarity Call</span></li></ul>`,
            }),
            sec('L3', 'What Lana is', {
              now: 'It’s a private companion which takes advantage of my many years of coaching, was built to my specifications…',
              html: `<h3 class="display">What Lana is</h3>
<p>Lana is a private AI companion built on my coaching method and my years of practice. She works in the rhythm of our coaching:</p>
<ul><li><b>She talks you through what is arising.</b> She listens for words like “I should” and “I’m afraid,” and walks with you through a reframe, by asking, never by telling.</li>
<li><b>She marks your pause moments.</b> Each time you choose instead of react, one tap records it. That is movement, and we celebrate it.</li>
<li><b>The Space of Choice.</b> Sixty guided seconds before the conversation you are bracing for: breathe, locate it, name it, remember what you know to be true, choose.</li>
<li><b>Your daily check-in.</b> Three short questions that keep your momentum going.</li>
<li><b>Your journey, visible.</b> The beliefs you have dismantled and the ground you have taken, week by week.</li></ul>`,
            }),
            sec('L4', 'What Lana is not', {
              now: 'It is not me — and it will always tell you so. …',
              html: `<h3 class="display">What Lana is not</h3>
<p>Lana is not me, and she will always tell you so. She is not therapy, and she is not for a crisis. If a conversation goes beyond what she was built for, she stops, points you to the right support, and lets me know you need me.</p>`,
            }),
            sec('L5', 'Honest by design', {
              now: '…Access is personal: I provide each client their own private link to me as part of our coaching engagement.',
              html: `<h3 class="display">Honest by design</h3>
<p>Technology carries my method, but every serious moment comes back to a person: me. Your conversations are encrypted and stored in my practice’s own systems. They are never used to train AI models. I see your progress, not your private conversations. You can ask me to delete your data at any time.</p>
<span class="cp-link">Read the Companion Privacy Addendum →</span>`,
            }),
            sec('L6', 'Plans and sign-up', {
              now: 'Chose your plan · Open your companion',
              html: `<h3 class="display">Choose your plan</h3>
<div class="cp-plans"><div><b>Basic · $50 a month</b><p>Lana in text: unlimited conversations in my method, daily check-ins, pause moments and the Space of Choice, and your weekly progress.</p></div>
<div><b>Premium · $100 a month</b><p>Everything in Basic, plus role-play to rehearse a hard conversation, Lana in my coaching voice, WhatsApp access, and nudges tied to your session prep.</p></div></div>
<p class="cp-small">Billed monthly through PayPal. Cancel any time.</p>
<span class="cp-btn">Join Lana →</span>
<p class="cp-sub" style="margin-top:18px">The gold is not only in the session. It is in what you do after.</p>`,
            }),
          ],
        },
        {
          key: 'journey',
          label: 'My Journey',
          sections: [
            sec('J1', 'One new line at the end', {
              where: 'At the end of your My Journey page.',
              html: '<p>Today I also bring my method into the AI era through Lana, my AI coaching companion. <span class="cp-link">Meet Lana →</span></p>',
            }),
          ],
        },
        {
          key: 'email',
          label: 'Lana email',
          sections: [
            sec('E1', 'Subject and preview', {
              where: 'For your former clients. I will send it from your Squarespace, as you asked.',
              html: '<p><b>Subject:</b> The gold is in what you do after</p><p><b>Preview:</b> I built something for the moments between sessions.</p>',
            }),
            sec('E2', 'Opening', {
              where: 'Squarespace fills in each client’s first name. If a name is missing, it says “friend”.',
              html: `<p>Dear <span class="cp-merge">first name</span>,</p>
<p>I have been thinking about you and the work we did together. I often wonder how the conversations, decisions and changes we talked about have unfolded for you since.</p>
<p>In more than 20 years of coaching, I have learned one thing again and again. The gold is not only in the session. It is in what you do after the session.</p>`,
            }),
            sec('E3', 'Why Lana', {
              html: `<p>Insight happens when we talk. Change happens in a demanding meeting, in a difficult conversation, in the moment an old fear says “I should” or “I’m afraid.” That is where most of us slip back. We still know what we learned. We just have no one beside us in that moment.</p>
<p>So I built something for that moment. Her name is Lana, the InLight AI Coaching Companion.</p>
<p>Lana is an AI companion built on my coaching method. She is with you on the ordinary days, when the real work happens:</p>
<ul><li>Before a hard conversation, her 60-second Space of Choice helps you breathe, see what is happening, and choose how you want to show up.</li>
<li>Three short daily check-in questions keep you close to your commitments.</li>
<li>She listens for “I should,” “I have to” and “I’m afraid,” and helps you see the belief underneath.</li>
<li>You can see your progress: the beliefs you challenged and the steps you took.</li></ul>`,
            }),
            sec('E4', 'Trust and privacy', {
              html: '<p>Lana is not me, and she will always tell you she is an AI. She is not therapy. Your conversations are encrypted and are never used to train AI models. I see your progress, not your private conversations. If you need a person, Lana stops, points you to help, and lets me know.</p>',
            }),
            sec('E5', 'Price, question and close', {
              html: `<p>You do not need to start coaching again to use her. Lana is $50 a month, or $100 a month for Premium, which adds role-play, my coaching voice and WhatsApp. You can cancel any time.</p>
<p>So here is my question for you: what is one choice you keep meaning to make? Lana can help you make it this week.</p>
<span class="cp-btn">Meet Lana</span>
<p style="margin-top:16px">And if you would rather talk with me first, simply reply to this email. I would love to hear how you are.</p>
<p>Warmly,<br>Svetlana Whitener<br>Founder, InLight Coaching<br>www.inlightcoaching.com</p>`,
            }),
          ],
        },
        {
          key: 'photos',
          label: 'Photos',
          sections: [
            photos('PA', 'Photo for The InLight Approach', 'A. The InLight Approach (Home). Clean light across a plain room: clarity, with no person needed. Tell me A1, A2 or A3 in the note.', [
              ['a1.jpg', 'A white block in soft light on a white floor', 'Giorgio Trovato'],
              ['a2.jpg', 'Warm stripes of sunlight on a wall', 'Tim Scalzo'],
              ['a3.jpg', 'A bright office with plants and morning sun', 'FlippingBook'],
            ]),
            photos('PB', 'Photo for Executive', 'B. Executive card and Executive page. A small leadership conversation in a bright office. Tell me B1, B2 or B3 in the note.', [
              ['b1.jpg', 'Four colleagues in a meeting in a bright office', 'Vitaly Gariev'],
              ['b2.jpg', 'Two women talking at a desk over a tablet', 'Amy Hirschi'],
              ['b3.jpg', 'An empty boardroom with tall windows', 'Benjamin Child'],
            ]),
            photos('PC', 'Photo for Lana', 'C. Meet Lana (Home) and the Lana page. A quiet pause with a phone by a big window. Tell me C1, C2 or C3 in the note.', [
              ['c1.jpg', 'A woman in silhouette with a phone by a big window', 'Fotógrafo Samuel Cruz'],
              ['c2.jpg', 'A woman in a white blazer reading her phone', 'Brunxs'],
              ['c3.jpg', 'A woman working on a laptop in a bright room', 'Zahraa Hassan'],
            ]),
            note('PD', 'A real Lana screen?', `<h3 class="display">A real Lana screen</h3>
<p>A photo of a phone only says “a person with a phone.” A real screen shows what Lana is. If you send me one or two screenshots of Lana (the Space of Choice or a daily check-in), I can set them in a clean phone frame for Meet Lana and the Lana page, in place of photo C. Your call.</p>`),
          ],
        },
        {
          key: 'questions',
          label: 'Questions',
          sections: [
            sec('Q1', 'Privacy page: covering former clients', {
              where:
                'Your Companion Privacy Addendum was written for clients in coaching. Now that former clients can join Lana on their own, I updated three lines so it covers them too. Everything else on the page stays. Please check the last line matches how Lana works: I assumed a subscription ends the same way coaching does.',
              now: 'Applies to clients who use the between-sessions companion as part of their coaching engagement. · …provided to coaching clients between sessions. · Ending our coaching engagement includes deletion of your companion data unless you ask that I keep it.',
              html: `<p><b>Top line:</b> Applies to everyone who uses the InLight Companion, Lana: current coaching clients between sessions, and former clients who subscribe on their own. Where this addendum and the general policy differ, this addendum governs companion data.</p>
<p><b>1. What the companion is (first line):</b> The InLight Companion is a private, AI-assisted digital companion for my current and former coaching clients.</p>
<p><b>6. Your rights (last line):</b> Ending our coaching engagement, or ending your Lana subscription, includes deletion of your companion data unless you ask that I keep it.</p>`,
            }),
            note('Q2', 'Your hero’s journey idea', `<h3 class="display">Your hero’s journey idea</h3>
<p>On November 24 you mentioned replacing the athlete with a hero’s journey. Your branding document, which came the next day, uses different words, so I built the pages on those. If you would still like the hero’s journey, tell me and I will work it in.</p>`),
          ],
        },
      ],
    },
  ],
  fineprint:
    'Words drafted December 7, 2026 from your live pages, your 2027 branding document, your Join the Companion and Companion Privacy pages, and our messages of December 2 to 6. Photos from Unsplash (free to use): Giorgio Trovato, Tim Scalzo, FlippingBook, Vitaly Gariev, Amy Hirschi, Benjamin Child, Fotógrafo Samuel Cruz, Brunxs, Zahraa Hassan. — Chris',
}
