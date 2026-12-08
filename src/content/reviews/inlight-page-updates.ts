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
    'Svetlana, here are the new words for your Home, Executive Coaching, Lana and My Journey pages, plus Lana’s email and photo options. Your design stays as it is. Home is now rebuilt in the order of your branding document, with your notes in. The other pages are the same as before, so please look at those too. In place of the athlete, I used the language from your own branding document: from high performance to sustainable excellence, respond rather than react, lead from your light. Pick a page at the top, tap Like, Don’t like or Change it next to each part, and type anything you want changed. When you are done, go to Finish and press Finalize review. Your edits are welcome through December 12.',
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
            sec('N1', 'Top of the page', {
              where: 'Home now follows the order of your branding document, with your notes in. Your headline stays.',
              now: 'Most executive coaching is structured advice dressed up as growth… · Explore Executive Path · Explore Inner Path · If your coaching sessions are just frameworks, check-ins, and advice, you’re in the “AI Zone.”…',
              html: `<p class="cp-small">Executive Leadership · Emotional Intelligence · AI-Enhanced Coaching</p>
<h3 class="display">Lead From Your Light.</h3><p class="cp-sub">Powered by Strategic Clarity. Guided by Elevated EQ.</p>
<p>You have the experience. You have the intelligence. But are you leading at your full potential?</p>
<p>I help seasoned executives, entrepreneurs and emerging leaders move from managing complexity to creating meaningful impact.</p>
<p><b>Lead with clarity. Inspire with heart. Make your leadership matter.</b></p>
<span class="cp-btn">Explore Executive Coaching</span> <span class="cp-btn">Meet Lana</span>`,
            }),
            sec('N2', 'New: The Leadership Gap', {
              html: `<h3 class="display">You don’t have a skill gap. You may have an EQ gap.</h3>
<p>You built your career on intelligence, drive and hard work. But the challenges that matter most now are not solved by working harder or knowing more. You may recognize some of these:</p>
<ul><li><b>Strategic overwhelm.</b> Urgent demands take your time, and the future gets what is left.</li>
<li><b>Accountability breakdown.</b> You delegate, but your team still waits for you to decide.</li>
<li><b>Emotional interference.</b> Frustration, impatience or self-doubt shape your decisions and relationships.</li>
<li><b>Leadership isolation.</b> You carry the hard decisions alone, with no space to reflect or test your thinking.</li>
<li><b>Change fatigue.</b> You are asked to lead transformation and keep performance high at the same time.</li></ul>
<p><b>The gap is not what you know. It is how you turn what you know into how you lead.</b></p>`,
            }),
            sec('N3', 'The InLight Philosophy', {
              where: 'Self-Innovation is in. I went with “Philosophy”: it is your own word, and it says what you believe, not only what you do. Your line “The Path to Transformation isn’t AI. It’s Human.” moves into Meet Lana.',
              now: 'The Path to Transformation isn’t AI. It’s Human.',
              html: `<h3 class="display">The InLight Philosophy</h3><p class="cp-sub">From high performance to sustainable excellence.</p>
<p>Exceptional leadership starts within. It becomes visible in the impact you have on the people around you. Together, we strengthen four dimensions:</p>
<ul><li><b>Self-Innovation.</b> See your triggers, beliefs, patterns, strengths and blind spots clearly, then reinvent whatever no longer serves your leadership.</li>
<li><b>Emotional Intelligence.</b> Navigate emotions, respond rather than react, and build stronger relationships.</li>
<li><b>Strategic Leadership.</b> Rise above operational demands, widen your view and lead transformation.</li>
<li><b>Relational Impact.</b> Build trust, communicate with influence, delegate with confidence and grow accountable teams.</li></ul>
<p>Intellectual strength with emotional depth. Strategic vision with human connection. Ambition with sustainable performance.</p>`,
            }),
            sec('N4', 'Executive Coaching', {
              where: 'One bold section in place of the two path cards and both four-step blocks, so “Pinpoint, The Truth” is gone. Your “initiate a lasting change” is in. The last line depends on your answer in Questions (Q3).',
              now: 'Choose Your Evolution · The Executive Athlete · The 90/10 Training Path · The Inner CEO Path · The Executive Algorithm (Pinpoint, Refuel, Align, Command) · Inner CEO Activation',
              html: `<p class="cp-small">The Executive EQ Coaching Program</p>
<h3 class="display">Your next level of leadership starts within.</h3>
<p>For leaders ready to expand their influence, strengthen their presence and initiate a lasting change in what their organization becomes. Together, we focus on:</p>
<ul class="cp-checks"><li>Executive presence and confidence</li><li>Strategic clarity and better decisions</li><li>Moving from control to trust</li><li>Accountable, high-performing teams</li><li>The difficult conversations</li><li>Leading change with resilience</li><li>Closing the gap between your potential and your impact</li></ul>
<p>This is not about becoming someone else. It is about becoming the leader you are capable of being.</p>
<span class="cp-btn">Explore Executive Coaching →</span>
<p class="cp-small" style="margin-top:16px">Looking inward first? Inner Leadership coaching starts with purpose and your Mattering Map. <span class="cp-link">Explore the Inner Path →</span></p>`,
            }),
            sec('N5', 'New: Meet Lana', {
              html: `<p class="cp-small">Your InLight AI Coaching Companion</p>
<h3 class="display">Your coaching doesn’t end when the session does.</h3>
<p>The path to transformation is human. But much of it happens when I am not in the room: the conversation you keep putting off, the decision you keep postponing, the moment you catch yourself reacting instead of choosing. That is where growth becomes real.</p>
<p>Lana is there for those moments. She is built on my coaching method. She always tells you she is an AI. And anything serious comes back to me.</p>
<p>AI provides continuity. Human coaching provides depth. Lana doesn’t replace our work together. She extends it.</p>
<p class="cp-small">For my current and former clients, from $50 a month.</p>
<span class="cp-btn">Meet Lana →</span>`,
            }),
            sec('N6', 'Meet Svetlana', {
              where: 'Your photo goes larger here, as your document suggests. “It is about clarity.” is now a full sentence. Please check two facts in Questions (Q4).',
              now: 'Unlock your championship level. · “…their current plateau is a failure of training, not talent.”',
              html: `<p class="cp-small">Meet Svetlana Whitener</p>
<h3 class="display">Make your leadership matter.</h3>
<p>I’m Svetlana Whitener, an ICF Master Certified Coach and the founder of InLight Coaching. For more than 20 years, I have partnered with executives, entrepreneurs and emerging leaders through their hardest leadership challenges.</p>
<p>My own path started in business: international business leadership, a company of my own, and executive HR. With more than 6,000 hours of one-on-one coaching, I know the demands of the executive seat from the inside.</p>
<p>I believe exceptional leadership is not simply about what you accomplish. It is about how you think, how you lead, how you connect with people, and the impact you leave behind. My work integrates Emotional Intelligence, strategic thinking and compassionate accountability.</p>
<p>My work is for leaders who realize their plateau is not about talent. It is about the clarity to see what holds them back, and the courage to change it.</p>
<p><b>20+</b> Years Experience · <b>MCC</b> Master Certified · <b>6,000+</b> Coaching Hours</p>
<span class="cp-btn">More About Me</span>`,
            }),
            sec('N7', 'New: Who We Work With', {
              html: `<h3 class="display">For leaders ready to make their next move.</h3>
<ul><li><b>Seasoned executives.</b> Ready to widen their strategic influence and lead at enterprise level.</li>
<li><b>Entrepreneurs and business owners.</b> Ready to scale their leadership and build accountable teams.</li>
<li><b>Emerging CEOs and high-potential leaders.</b> Preparing for more responsibility and harder challenges.</li>
<li><b>Transformational leaders.</b> Leading change while keeping people, culture and performance connected.</li></ul>`,
              keep: 'Your client quotes and the logo strip follow this part, as they are now.',
            }),
            sec('N8', 'New: Your Invitation', {
              where: 'The last part of the page. The button goes to your Clarity Call page.',
              html: `<h3 class="display">What would become possible if you led at your full potential?</h3>
<p>You don’t need another year of working harder, carrying more, or repeating the same patterns. You need the clarity to see what matters, the courage to challenge what holds you back, and the emotional intelligence to turn insight into action.</p>
<p>Your next chapter of leadership begins with a choice. Let’s make it matter.</p>
<span class="cp-btn">Schedule an Introductory Conversation</span>`,
            }),
            sec('N9', 'Menu', { now: 'Companion (beta)', html: '<p>Meet Lana</p>' }),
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
            photos('PA', 'Photo for The InLight Philosophy', 'A. The InLight Philosophy (Home). Clean light across a plain room: clarity, with no person needed. Tell me A1, A2 or A3 in the note.', [
              ['a1.jpg', 'A white block in soft light on a white floor', 'Giorgio Trovato'],
              ['a2.jpg', 'Warm stripes of sunlight on a wall', 'Tim Scalzo'],
              ['a3.jpg', 'A bright office with plants and morning sun', 'FlippingBook'],
            ]),
            photos('PB', 'Photo for Executive', 'B. Executive Coaching (Home) and the Executive page. A small leadership conversation in a bright office. Tell me B1, B2 or B3 in the note.', [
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
            note('Q3', 'Your Inner Leadership path', `<h3 class="display">Your Inner Leadership path</h3>
<p>Your branding document has no place for the Inner CEO path, and Home sells it today. I suggest one short line under Executive Coaching that links to Inner Leadership, so that page and Mattering keep their visitors (see N4). Keep the line, or take it out?</p>`),
            note('Q4', 'Two facts to check', `<h3 class="display">Two facts to check</h3>
<p>These come from your branding document. Please confirm them before they go on your site:</p>
<ul><li>More than 6,000 hours of one-on-one coaching</li><li>Your path into coaching: international business leadership, a company of your own, and executive HR</li></ul>`),
          ],
        },
      ],
    },
  ],
  fineprint:
    'Home rebuilt December 8, 2026 from your notes and your 2027 branding document. Other words drafted December 7, 2026 from your live pages, your 2027 branding document, your Join the Companion and Companion Privacy pages, and our messages of December 2 to 6. Photos from Unsplash (free to use): Giorgio Trovato, Tim Scalzo, FlippingBook, Vitaly Gariev, Amy Hirschi, Benjamin Child, Fotógrafo Samuel Cruz, Brunxs, Zahraa Hassan. — Chris',
}
