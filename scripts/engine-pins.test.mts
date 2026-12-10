/* ── Engine pins: known misses that must not come back ──────────────────────
 *   npx tsx --test scripts/engine-pins.test.mts
 * No network. Pages are short copies of the real wording (bloghands.com from the
 * saved Swift Site Audit report, drafts/check-fixtures/bloghands.json in the SGM
 * repo) or the saved homepage in scripts/ac-fixtures/pages/ (git-ignored, so
 * that test skips on a machine without it).
 * ─────────────────────────────────────────────────────────────────────── */

import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { addLateReads, broadAsk, gtmIdsIn, rankMainCta, readB2bSignals, widgetsIn } from '../src/lib/b2b-signals'
import { extractText, findJsonLdBlocks, findPerson, findTrade } from '../src/lib/proof-signals'
import { reviewSiteOf } from '../src/lib/review-signals'

const trade = (html: string, url = 'https://example.com/') =>
  findTrade(html, extractText(html), findJsonLdBlocks(html), url)

/* Speed pins: up to 3 tries, best time kept, so a busy machine can't fail a fast read.
 * A real slowdown fails all 3. A pass on the first try runs once. (2026-12-07) */
const assertFast = (run: () => unknown, limitMs: number) => {
  let best = Infinity
  for (let i = 0; i < 3 && best >= limitMs; i++) {
    const start = performance.now()
    run()
    best = Math.min(best, performance.now() - start)
  }
  assert.ok(best < limitMs, `best of 3 took ${Math.round(best)} ms (limit ${limitMs} ms)`)
}

/* bloghands.com, 2026-11-18: "Says what you do" read "auto" from "let auto-approve handle it". */
test('auto-approve: a compound word is not the trade', () => {
  const page = `<title>Blog Hands — Monthly blog posts in your brand voice</title>
    <meta name="description" content="Monthly blog posts in your brand voice. AI by default, human on demand, shipped on a cadence. Drop your URL and your first post is free.">
    <h1>We write your blog. So you don’t have to.</h1>
    <p>Drafts land in your inbox. One click to approve, or let auto-approve handle it. The cadence never slips. Set it to auto.</p>`
  assert.equal(trade(page, 'https://bloghands.com/')?.word.toLowerCase(), 'blog posts')
  // With nothing up front, the body's "auto-approve" / "set it to auto" still don't count.
  const bodyOnly = `<title>Blog Hands</title><p>One click to approve, or let auto-approve handle it. Set it to auto.</p>`
  assert.equal(trade(bodyOnly, 'https://bloghands.com/'), null)
})

/* bloghands.com, 2026-11-18: "No 'Book a call' button" while the page's ask was "Claim my free post". */
test('Claim my free post: a free-offer button is a direct ask', () => {
  const b2b = readB2bSignals(`<header><a href="/start">Claim my free post</a></header>`, 'https://bloghands.com/')
  assert.equal(b2b.demo, 'Claim my free post')
  assert.ok(broadAsk('Claim my free post'))
  // Shop perks and lead magnets are not an ask.
  assert.equal(readB2bSignals(`<a href="/shipping">Get free shipping</a>`, 'https://shop.example.com/').demo, null)
  assert.equal(broadAsk('Get the free guide'), false)
})

/* cts-pgh.com: "Computec Technical Solutions" is the company's name, not its trade (label: false). */
const CTS = join(dirname(fileURLToPath(import.meta.url)), 'ac-fixtures', 'pages', 'cts-pgh.com.json')
test('Computec Technical Solutions: the saved homepage has no trade', { skip: !existsSync(CTS) && 'saved page not on this machine' }, () => {
  const home = JSON.parse(readFileSync(CTS, 'utf8')).home as { body: string; finalUrl: string }
  assert.equal(trade(home.body, home.finalUrl), null)
})
test('Computec Technical Services: a trade only inside the name is a guess (unclear), never a pass', () => {
  // Chris 2026-11-19: we can't tell a trade from a brand word, so a name-only trade is unclear, half points.
  const guess = (html: string, url?: string) => {
    const t = trade(html, url)
    assert.equal(t?.word, 'computec technical services') // the guess keeps the name's words: it's a guess
    assert.equal(t?.clear, false)
    assert.equal(t?.fromName, true)
  }
  // The title spells the address's initials (CTS = cts-pgh.com).
  guess(`<title>Welcome to Computec Technical Services!</title>`, 'https://www.cts-pgh.com/')
  // The same from og:site_name, the © line and the logo's alt text.
  guess(`<meta property="og:site_name" content="Computec Technical Services, LLC"><title>Computec Technical Services | Home</title>`)
  guess(`<title>Computec Technical Services</title><footer>© 2025 Computec Technical Services. All rights reserved.</footer>`)
  guess(`<img src="/logo.png" alt="Computec Technical Services logo"><h1>Computec Technical Services</h1>`)
  // A shop named for its trade: a guess too, not a miss.
  const stamping = trade(`<meta property="og:site_name" content="Acme Metal Stamping Services"><title>Acme Metal Stamping Services | Home</title>`)
  assert.equal(stamping?.word, 'metal stamping services')
  assert.equal(stamping?.clear, false)
  // A real trade beside the name still counts.
  assert.equal(trade(`<meta property="og:site_name" content="Computec Technical Services"><title>Computec Technical Services | Metal Stamping Services in Pittsburgh</title>`)?.word, 'metal stamping services')
  assert.equal(trade(`<meta property="og:site_name" content="Computec Technical Services"><title>Computec Technical Services | Managed IT Services</title>`)?.word, 'IT Services')
})

/* Research #2 + #3: points by place; a weak or tied word lower on the page is unclear, not a pass. */
test('points by place: up front wins, weak body words are unclear', () => {
  // Title + headline beat a brand word that is only in the title.
  assert.equal(trade(`<title>Acme Studio | Plumbing Pittsburgh</title><h1>Plumbing repairs, same day</h1>`)?.word, 'Plumbing')
  // "Accounting" folds into the up-front "Accounting Firm".
  assert.equal(trade(`<title>Pittsburgh, PA Accounting Firm</title><p>accounting help. accounting news.</p>`)?.word, 'Accounting Firm')
  // confluencefp.com: a disclaimer's "accounting" was the trade; the title says "Wealth Management".
  assert.equal(trade(`<title>Confluence Financial Partners | Wealth Management Pittsburgh</title><p>We do not provide tax, legal or accounting advice.</p>`)?.word, 'Wealth Management')
  // Up-front word: clear.
  assert.equal(trade(`<title>Smith Plumbing</title>`)?.clear, true)
  // aladdinseatery.com: no title, a menu word lower down: unclear.
  const menu = trade(`<title></title><h1>Welcome to Aladdin’s</h1><nav>Menu Our Menu Catering Menu Locations</nav><p>${'x '.repeat(400)} Catering for events. Catering menu.</p>`)
  assert.equal(menu?.word, 'Catering')
  assert.equal(menu?.clear, false)
  // jeffhancher.com: two words about equal, nothing up front: unclear, with the rival named.
  const tie = trade(`<title>Home | Lead. Inspire. Win.</title><p>90-Day Firm Feedback. Keynote Speaker.</p>`)
  assert.equal(tie?.clear, false)
  assert.ok(tie?.rival)
})

/* Code audit 2026-11-19: each of these was a real wrong answer. */
test('audit pins: stems, whole-word names, vague types, real snippet, up front first', () => {
  // "gym" and "gyms" are one trade, not a tie.
  const gyms = trade(`<title>Home</title><p>${'x '.repeat(400)} gym gym gym gym gyms gyms gyms</p>`)
  assert.equal(gyms?.rival, null)
  // "consulting" and "construction" are two trades: construction's mentions don't count for consulting.
  const two = trade(`<title>Home</title><p>Consulting. ${'x '.repeat(400)} construction construction construction construction construction</p>`)
  assert.equal(two?.word.toLowerCase(), 'construction')
  // A short name doesn't eat the front of a word.
  assert.equal(trade(`<meta property="og:site_name" content="Sun"><h1>Sunroom Installation Services</h1>`)?.word, 'sunroom installation services')
  // A category type is not a trade.
  assert.equal(trade(ld('EducationalOrganization', `<title>Gleason Family</title><p>412-555-0100</p>`)), null)
  assert.equal(trade(ld('FoodEstablishment', `<title>Gleason Family</title><p>412-555-0100</p>`)), null)
  // The snippet is the real word, not "spa" inside "workspace".
  const page = `<title>Home</title><p>Our workspace is calm. ${'x '.repeat(300)} Day spa. Spa. Spa. Spa. Spa.</p>`
  const spa = trade(page)
  assert.equal(extractText(page).slice(spa!.index, spa!.index + 3).toLowerCase(), 'spa')
  // An up-front guess beats many body mentions of another word.
  assert.equal(trade(`<meta name="description" content="Metal stamping services for manufacturers."><p>${'consulting '.repeat(8)}</p>`)?.word, 'metal stamping services')
})

/* Code audit 2026-11-19: a page of unclosed meta tags must not hang the read. */
test('unclosed meta tags stay fast', () => {
  assertFast(() => {
    trade(`<title>x</title>${'<meta name="description" '.repeat(6000)}`)
    trade(`${'<meta property="og:site_name" '.repeat(6000)}<title>Acme Metal Stamping Services</title>`)
  }, 2000)
})

/* Code audit 2026-11-19: tag removal re-scanned to the end from every unclosed "<" (0.8 s per 150 KB). */
test('page text stays fast on unclosed tags', () => {
  assertFast(() => { for (const bad of ['<x ', '<script ', '<style ']) extractText(bad.repeat(40000)) }, 500)
  assert.equal(extractText('a<>b<c<d>e <SCRIPT>1</Script>f &amp; <style>x</style>g <scripts>z</script>w tail <a href'), 'a<>b e f g w tail <a href')
})

/* Code audit 2026-11-19: a page built to be slow stops at the time limit (time-limit.ts). */
test('time limit stops a stuck read, and passes a normal one', async () => {
  const { TimeLimitError, withinTime, timeBudget } = await import('../src/lib/time-limit')
  const stuck = '<title><h1>'.repeat(60000)
  const start = performance.now()
  assert.throws(() => withinTime(300, () => /<title[^>]*>([\s\S]*?)<\/title>/i.exec(stuck)), TimeLimitError)
  assert.ok(performance.now() - start < 1500, `took ${Math.round(performance.now() - start)} ms`)
  assert.equal(withinTime(300, () => 2 + 2), 4)
  // An error inside the read is the read's own error, not a time limit.
  assert.throws(() => withinTime(300, () => { throw new RangeError('own') }), RangeError)
  // A shared allowance: once spent, the next step stops at once.
  const timed = timeBudget(200)
  assert.throws(() => timed(() => /<title[^>]*>([\s\S]*?)<\/title>/i.exec(stuck)), TimeLimitError)
  assert.throws(() => timed(() => 1), TimeLimitError)
})

/* Research #5: the schema business type is strong evidence. */
const ld = (type: unknown, extra = '') =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': type, name: 'Gleason Family', telephone: '412-555-0100', url: 'https://example.com/' })}</script>${extra}`
test('schema @type: a specific business type names the trade', () => {
  const body = `<title>Gleason Family | Pittsburgh</title><h1>Smiles for the whole family</h1><p>Call 412-555-0100. Our studio, our studio, our studio.</p>`
  const t = trade(ld('Dentist', body))
  assert.equal(t?.word, 'dentist')
  assert.match(t?.where ?? '', /page code/)
  // The specific type wins over a vague one on the same entry.
  assert.equal(trade(ld(['LocalBusiness', 'Dentist'], body))?.word, 'dentist')
  assert.equal(trade(ld('HVACBusiness', body))?.word, 'HVAC')
  assert.equal(trade(ld('AutoRepair', body))?.word, 'auto repair')
  // A vague type says nothing: the body word is the fallback, as before.
  assert.equal(trade(ld('Organization', body))?.word.toLowerCase(), 'studio')
  // Plain words up front still come first.
  assert.equal(trade(ld('Dentist', `<title>Gleason Family Dentistry</title><p>412-555-0100</p>`))?.word, 'Dentistry')
})

/* Engine round 3 (2026-11-19, research #4): every ask candidate is scored, not first match wins. */
test('ask: booking words on a phone button, ordering, and a guess is never a pass', () => {
  const read = (html: string) => readB2bSignals(html, 'https://example.com/')
  // ruffingautomotive.com: the only ask is a tel: button "Call to Schedule"; a bare number is not one.
  assert.equal(read(`<a class="wp-block-button__link" href="tel:4125619911">Call to Schedule</a>`).demo, 'Call to Schedule')
  assert.equal(read(`<a href="tel:4125619911">(412) 561-9911</a>`).demo, null)
  // lagourmandinebakery.com / aladdinseatery.com: ordering is the ask for a bakery or restaurant.
  assert.equal(read(`<a class="btn" href="/same-day-pick-up/bread">Order Now!</a>`).demo, 'Order Now!')
  // The strongest candidate wins, not the first: a repeated hero button beats a footer-style phone line.
  const two = read(`<header><a href="tel:4127938000">Call Us Today! (412)793-8000</a></header><h1>Plumbing</h1>
    <a class="btn" href="/schedule">Schedule Service</a><a class="btn" href="/schedule">Schedule Service</a>`)
  assert.equal(two.demo, 'Schedule Service')
  // Unseen wording: an action word on a hero button, twice, is a guess (unclear), never a pass.
  const g = read(`<h1>Loans made simple</h1><a class="btn btn-primary" href="/apply">Apply now</a><a class="btn" href="/apply">Apply now</a>`)
  assert.equal(g.demo, null)
  assert.deepEqual(g.unclear, ['ask'])
  assert.equal(g.askGuess, 'Apply now')
  // Contact words and plain links are never a guess. ("Get In Touch" is a direct ask since 2026-12-05.)
  const c = read(`<h1>Photos</h1><a class="btn" href="/contact">Contact Us</a><a class="btn" href="/schedule">Class Schedule</a><a class="btn" href="/schedule">Class Schedule</a>`)
  assert.equal(c.demo, null)
  assert.equal(c.askGuess, null)
  assert.deepEqual(c.unclear, [])
})

/* pontivaadvisory.com, 2026-12-05: the hero and menu buttons say "Get in Touch" (an arrow icon inside),
 * and the report said "No button that names the next step". Chris: a "Get in touch" button is a direct ask. */
test('ask: a "Get in touch" button is a direct ask; "Contact us" stays a contact link', () => {
  const read = (html: string) => readB2bSignals(html, 'https://www.pontivaadvisory.com/')
  const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12"/></svg>'
  const pontiva = read(`<header><nav><a href="#services">Services</a><a href="#contact" class="inline-flex bg-primary">Get in Touch ${arrow}</a></nav></header>
    <h1>Independent operating partner for energy in emerging markets</h1>
    <a href="#contact" class="inline-flex bg-primary">Get in Touch ${arrow}</a>
    <section id="contact"><form><button type="submit">Send Message</button></form></section>`)
  assert.equal(pontiva.demo, 'Get in Touch')
  assert.equal(pontiva.askFrom, 'page')
  assert.deepEqual(pontiva.unclear, [])
  // "Let's get in touch" counts too; a sentence that only holds the words does not.
  assert.equal(read(`<h1>Acme</h1><a href="/contact">Let's get in touch</a>`).demo, "Let's get in touch")
  assert.equal(read(`<h1>Acme</h1><a href="/contact">Questions? Our team is happy to get in touch</a>`).demo, null)
  // "Contact us" is still the softer step: a contact link, no ask.
  const contactOnly = read(`<h1>Acme</h1><a href="/contact" class="btn">Contact Us</a>`)
  assert.equal(contactOnly.demo, null)
  assert.equal(contactOnly.contactKind, 'page')
  // The words say nothing about the site type: a store with a "Get in touch" link stays a store.
  const store = read(`<a href="/cart" class="header-cart">Cart</a><a href="/shop">Shop</a><h1>Fresh flowers</h1><p>$45.00</p><p>$60.00</p><p>$85.00</p><a href="/contact">Get in touch</a>`)
  assert.equal(store.siteType, 'ecommerce')
})

/* Engine round 3 (research #8): weighted site type, with unclear when neither side wins. */
test('site type: shop code or a cart icon is a theme, not a store', () => {
  const read = (html: string) => readB2bSignals(html, 'https://example.com/')
  // group8a.com: an agency on Shopify (theme code, a cart notice) with a "Let's Talk" ask.
  const agency = read(`<script src="https://cdn.shopify.com/x.js"></script><div id="cart-notification" aria-label="Item added to your cart">Add to cart</div>
    <a href="/cart">Cart</a><h1>Growth agency</h1><a href="/contact">Let's Talk</a>`)
  assert.equal(agency.siteType, 'service')
  assert.deepEqual(agency.unclear, [])
  // A florist: prices, a shop link, a cart and no booking ask is a store.
  const prices = '<p>$45.00</p><p>$60.00</p><p>$85.00</p>'
  const store = read(`<a href="/cart" class="header-cart">Cart</a><a href="/shop">Shop</a><h1>Fresh flowers</h1>${prices}`)
  assert.equal(store.siteType, 'ecommerce')
  // monexglobal.com: product schema and a shop link, but a booking ask too: unclear, leaning store.
  const mixed = read(`<script type="application/ld+json">{"@type":"Product","name":"FX"}</script><a href="/products/fx">Products</a>
    <h1>Global payments</h1><a href="/contact">Talk to a Specialist</a>`)
  assert.equal(mixed.siteType, 'service')
  assert.deepEqual(mixed.unclear, ['siteType'])
  assert.equal(mixed.typeGuess, 'ecommerce')
})

/* telltalestories.com, 2026-11-30: "nothing to click" and "service" on a gift-book store (custom Next.js build). */
test('gift store: a two-line gift button is the ask, sale prices make it a store', () => {
  const give = (tone: string, kind: string, line: string) =>
    `<a class="holiday_giftButton__WNSrC" data-tone="${tone}" data-visit-cta="give-gift" href="/give?kind=${kind}"><svg viewBox="0 0 64 64"><rect x="14"></rect></svg><span class="holiday_twoLines__UP9kv"><span>${line}</span><span>For a mom or dad</span></span></a>`
  const page = `<a href="/login">Sign in</a><h1 class="holiday_title__K9At5">A gift they'll open again and again.</h1>
    ${give('evergreen', 'memoir', 'Give a Life Story book')}<a href="/books/new?kind=memoir">Start your story</a>
    <p>$99 $80 , was $99 includes their printed book.</p>${give('gold', 'memoir', 'Give a Life Story book')}
    <p>$99 $80 , was $99 includes her printed book.</p>${give('gold', 'memoir', 'Give a Life Story book')}
    <footer><a href="/terms-of-sale">Terms of sale</a><a href="/refunds-and-reprints">Refunds</a></footer>`
  const b = readB2bSignals(page, 'https://www.telltalestories.com/')
  assert.equal(b.demo, 'Give a Life Story book')
  assert.equal(b.siteType, 'ecommerce')
  // A camelCase button class counts as a button; "selectable" does not.
  assert.ok(broadAsk('Give a Life Story book') && broadAsk('Start your story'))
  // A gift card is a side shop, never the ask.
  assert.equal(readB2bSignals(`<h1>Bistro</h1><a class="btn" href="/gift">Give a gift card</a>`, 'https://example.com/').demo, null)
  // A site-marked CTA, repeated to the same page and up front, is the ask whatever its verb.
  const marked = readB2bSignals(`<h1>Studio</h1><a class="hero-cta" href="/sessions">Pick your date</a><p>x</p><a class="hero-cta" href="/sessions">Pick your date</a>`, 'https://example.com/')
  assert.equal(marked.demo, 'Pick your date')
  // Once only, it is not.
  assert.equal(readB2bSignals(`<h1>Studio</h1><a class="hero-cta" href="/sessions">Pick your date</a>`, 'https://example.com/').demo, null)
})

test('ask + site type stay fast on unclosed tags', () => {
  assertFast(() => { for (const bad of ['<button ', '<button>', '<div role=button ', '<div role=button>', '<input type=submit ']) readB2bSignals(bad.repeat(20000), 'https://example.com/') }, 2000)
})

/* ── centralinaedd.org, 2026-11-19: a public economic development district graded as a business ── */
import { readProofEvidence } from '../src/lib/proof-signals'
import { findOfferPages } from '../src/lib/standing-signals'
import { parseAudit, type FetchedPage } from '../src/lib/audit-parser'

const auditItem = (html: string, label: string) => {
  const page = { url: 'https://example.org/', requestedUrl: 'https://example.org/', html, robotsTxt: '', sitemapXml: '', llmsTxt: '', headers: {}, statusCode: 200, isHttps: true, responseTimeMs: 100 } as FetchedPage
  const all = JSON.parse(JSON.stringify(parseAudit(page))) as { categories: { items: { label: string; value: string; status: string }[] }[] }
  return all.categories.flatMap((c) => c.items).find((i) => i.label === label)
}

test('a role word in front of the role is not part of the name', () => {
  const html = '<main><p>The small but mighty team includes: Denise Strosser Interim President Chief Operating Officer Shanta Watkins Board Clerk</p></main>'
  assert.match(readProofEvidence(html, extractText(html), null).hasPeople ?? '', /“Denise Strosser”/)
})

test('money received is a grant, not a credential award', () => {
  const grant = '<p>Centralina EDD Receives $400,000 EDA Award to Strengthen Regional Economic Resilience</p>'
  assert.equal(readProofEvidence(grant, extractText(grant), null).hasLicences, undefined)
  const award = '<p>Winner of the 2024 Pittsburgh Business Award for service.</p>'
  assert.match(readProofEvidence(award, extractText(award), null).hasLicences ?? '', /Award/)
})

test('reviews need review words people can see, not "client" in the code', () => {
  const code = '<div class="client-logo-wrap" data-client="x"><p>We partner with local governments.</p></div>'
  assert.equal(readProofEvidence(code, extractText(code), null).hasTestimonials, undefined)
  const real = '<h2>What our clients say</h2><p>Great work.</p>'
  assert.ok(readProofEvidence(real, extractText(real), null).hasTestimonials)
})

test('board and news pages are not offer pages', () => {
  const html = '<nav><a href="/board-of-directors/">Board</a><a href="/the-latest/">The Latest</a><a href="/economic-strategy/">Strategy</a><a href="/regional-economic-conditions/">Data</a></nav>'
  const pages = findOfferPages(html, 'https://centralinaedd.org/')
  assert.deepEqual(pages.sort(), ['/economic-strategy', '/regional-economic-conditions'])
})

test('Findability agrees with Google: zoom off, unnamed links, template images', () => {
  const head = '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><title>Example nonprofit page title</title>'
  assert.equal(auditItem(head, 'Viewport setup')?.status, 'warn')
  assert.equal(auditItem('<meta name="viewport" content="width=device-width, initial-scale=1">', 'Viewport setup')?.status, 'pass')
  const links = '<a href="/a"><i class="icon"></i></a><a href="/b"><svg></svg></a><a href="/c"><span></span></a><a href="/d" aria-label="Facebook"><svg></svg></a><a href="/e">Our programs</a>'
  assert.equal(auditItem(links, 'Link purpose')?.value, '3 links with no words')
  const imgs = '<img src="/a.jpg" alt="A"><img src="{{{ data.sizes.thumbnail.url }}}">'
  assert.doesNotMatch(JSON.stringify(auditItem(imgs, 'Image descriptions')), /data\.sizes/)
})

test('the first line is never cut mid-word', () => {
  const html = '<h1>Creating Prosperity for All</h1><p>The Centralina Economic Development District (EDD) was established to support the economic development of the greater Charlotte region by partnering with local governments, economic developers and partners</p>'
  const sub = readB2bSignals(html, 'https://centralinaedd.org/').firstScreen.subline ?? ''
  assert.ok(sub.length <= 181 && /\b(?:governments,|economic)$/.test(sub), sub)
})

test('two audience nouns side by side name who it is for (speranzaconsulting.com)', () => {
  const html = '<h1>Driving Growth in Investments, Real Estate, and Consulting</h1><p>At Speranza Consulting and Investments (SCI), we understand the aspirations and challenges business leaders and investors face.</p>'
  assert.equal(readB2bSignals(html, 'https://example.com/').firstScreen.audience, 'business leaders and investors')
  // One noun with no lead word is still not an audience.
  const one = '<h1>Driving Growth</h1><p>We understand the challenges leaders face.</p>'
  assert.equal(readB2bSignals(one, 'https://example.com/').firstScreen.audience, null)
})

test('nonprofit: Donate + 501(c)(3) reads as a nonprofit with its own ask and proof', () => {
  const html = `<title>Hope Pantry</title><nav><a href="/about">About</a><a href="https://hopepantry.org/donate">Donate</a><a href="/volunteer">Volunteer</a><a href="/annual-report">Annual Report</a></nav>
    <h1>No neighbor goes hungry</h1><p>Hope Pantry is a 501(c)(3) nonprofit. Gifts are tax-deductible.</p><p>Last year 12,000 meals served and 1,500 families helped.</p>
    <a href="https://www.charitynavigator.org/ein/123">Charity Navigator</a>`
  const b = readB2bSignals(html, 'https://hopepantry.org/')
  assert.equal(b.siteType, 'nonprofit')
  assert.equal(b.give, 'Donate')
  assert.deepEqual([...b.nonprofit.proof].sort(), ['credentials', 'reviewSites', 'track', 'work'])
  assert.equal(b.nonprofit.trackLevel, 2)
})

test('nonprofit: a public district with no Donate button is unclear, so the picker opens', () => {
  const html = `<title>CEDD | Centralina Economic Development District</title><nav><a href="/about/">About</a><a href="/board-of-directors/">Board</a><a href="/contact/">Contact</a></nav>
    <h1>Creating Prosperity for All</h1><p>Supporting the region by partnering with local governments.</p><p>Centralina EDD Receives $400,000 EDA Award to Strengthen Regional Economic Resilience</p>`
  const b = readB2bSignals(html, 'https://centralinaedd.org/')
  assert.equal(b.siteType, 'service')
  assert.equal(b.typeGuess, 'nonprofit')
  assert.ok(b.unclear.includes('siteType'))
  assert.deepEqual(b.nonprofit.proof, ['credentials'])
})

test('nonprofit: an agency that serves nonprofits stays a service business', () => {
  const html = `<title>Acme Marketing Agency</title><nav><a href="/services/seo">SEO</a><a href="/contact">Book a call</a></nav>
    <h1>Marketing for 501(c)(3) organizations</h1><p>We help nonprofits grow. Our mission is to help.</p>`
  const b = readB2bSignals(html, 'https://acme.com/')
  assert.equal(b.siteType, 'service')
  assert.equal(b.typeGuess, null)
})

/* vidarich.com/pages/about, 2026-11-20: Real people missed the owner: "Rich" isn't on the first-name
 * list, and every name-with-a-role rule needed a listed first name. */
test('people: an owner introducing himself is staff, even with an unlisted first name', () => {
  const html = `<h1>The Rich in VidaRich</h1><p>&ldquo;I'm Rich Calandra, owner, formulator and, go figure, the "Rich" of VidaRich Nutrition.&rdquo;</p>`
  assert.match(findPerson(html, null) ?? '', /Rich Calandra/)
  // "owner of …" is how a client testimonial signs itself: the new rule leaves it out.
  const quote = `<p>&ldquo;I'm Brix Calandra, owner of Acme Bakery, and this changed our mornings.&rdquo;</p>`
  assert.equal(findPerson(quote, null), null)
})

/* vidarich.com, 2026-11-20: a Judge.me public store page is a review profile (Review spread). */
test('review spread: a Judge.me store page counts, the widget scripts do not', () => {
  assert.equal(reviewSiteOf('https://judge.me/reviews/stores/vidarich.com'), 'Judge.me')
  assert.equal(reviewSiteOf('https://app.judge.me/reviews/stores/vidarich.com'), 'Judge.me')
  assert.equal(reviewSiteOf('https://cdn.judge.me/widget_preloader.js'), null)
  assert.equal(reviewSiteOf('https://judge.me/privacy'), null)
})

/* sdecpas.com, 2026-11-20: Decide 0/20 "Nowhere to go next". The page had a "Location & Contact" menu link,
 * a phone link, and a "Let's talk" box in the bottom-right corner loaded by script. A short copy of that
 * shape (no live read of the site). */
const SDEC = `<header><nav><a href="/">Home</a><a href="/services">Services</a><a href="/location-contact">Location &amp; Contact</a></nav></header>
  <h1>Certified Public Accountants</h1><p>Serving the region since 1985.</p>
  <script src="https://www.googletagmanager.com/gtm.js?id=GTM-AB12CD3"></script>`

test('contact words: "Location & Contact" is a contact link, never nothing', () => {
  const b = readB2bSignals(SDEC, 'https://www.sdecpas.example/')
  assert.equal(b.demo, null)
  assert.equal(b.contactKind, 'page')
  assert.equal(b.contactWords, 'Location & Contact')
  assert.match(b.contact ?? '', /\/location-contact$/)
  // Contact lenses are a service, not a contact page.
  assert.equal(readB2bSignals(`<a href="/contact-lenses">Contact Lenses</a>`, 'https://eyes.example/').contact, null)
})

test('phone and email links: a contact when there is no contact page', () => {
  const phone = readB2bSignals(`<h1>Acme Accounting</h1><footer><a href="tel:7242600900">724-260-0900</a></footer>`, 'https://acme.example/')
  assert.equal(phone.contactKind, 'phone')
  assert.equal(phone.contact, 'tel:7242600900')
  assert.equal(phone.contactWords, '724-260-0900')
  const email = readB2bSignals(`<h1>Acme</h1><a href="mailto:hi@acme.example">Email</a>`, 'https://acme.example/')
  assert.equal(email.contactKind, 'email')
  // A page link still wins over a phone link.
  assert.equal(readB2bSignals(`<a href="tel:5551234567">Call</a><a href="/contact">Contact</a>`, 'https://acme.example/').contactKind, 'page')
  // millersace.com (Divi): the link lives in a script config, not an <a>.
  const divi = readB2bSignals(`<h1>Miller's Ace</h1><script>var et_link_options_data=[{"class":"et_pb_blurb_3","url":"tel:7249417970"}];</script>`, 'https://millersace.example/')
  assert.equal(divi.contact, 'tel:7249417970')
})

test('chat and booking boxes: read by their code, never by prose', () => {
  assert.deepEqual(widgetsIn(`<script src="//code.tidio.co/abc.js"></script>`, 'page'), [{ name: 'Tidio', kind: 'chat', where: 'page' }])
  // A Tag Manager container escapes its slashes.
  assert.equal(widgetsIn(`"vtp_html":"\x3cscript src=\\"https:\/\/assets.calendly.com\/assets\/external\/widget.js\\"\x3e"`, 'gtm')[0]?.name, 'Calendly')
  assert.deepEqual(widgetsIn(`<p>We compared Intercom, Drift and Calendly for our clients.</p>`, 'page'), [])
  // Site-builder parts named "widget" are not a chat box (ajbuerkle.com, tri-spestcontrol.com).
  assert.deepEqual(widgetsIn(`<link href="https://cdn.hibuwebsites.com/WIDGET_CSS/a.css"><img src="https://cdn.website.thryv.com/_widget_builder_files/visa.png">`, 'page'), [])
  // A booking box is a direct ask; a chat box is a contact.
  const booked = readB2bSignals(`<h1>Acme</h1><div class="calendly-inline-widget" data-url="x"></div>`, 'https://acme.example/')
  assert.equal(booked.demo, 'Calendly booking')
  assert.equal(booked.askFrom, 'widget')
  const chat = readB2bSignals(`<h1>Acme</h1><script src="https://widgets.leadconnectorhq.com/loader.js"></script>`, 'https://acme.example/')
  assert.equal(chat.demo, null)
  assert.equal(chat.contactKind, 'chat')
  assert.deepEqual(gtmIdsIn(SDEC), ['GTM-AB12CD3'])
})

test('late reads: the browser view finds a fixed "Let\'s talk" box; a found ask is never replaced', () => {
  const url = 'https://www.sdecpas.example/'
  const b = readB2bSignals(SDEC, url)
  assert.deepEqual(b.checked, { phone: false, gtm: false, browser: false })
  const seen = addLateReads(b, {
    phone: readB2bSignals(`<a href="/contact">Contact Us</a><a href="tel:7242600900">Call</a>`, url),
    gtmCode: ['var x = "nothing here";'],
    rendered: {
      clicks: [
        { text: 'Services', href: '/services', fixed: false },
        { text: "Let's talk", href: null, fixed: true },
      ],
      urls: ['https://www.sdecpas.example/app.js'],
    },
  }, url)
  assert.equal(seen.demo, "Let's talk")
  assert.equal(seen.askFrom, 'browser')
  assert.deepEqual(seen.checked, { phone: true, gtm: true, browser: true })
  // The page code's own ask stays.
  const own = readB2bSignals(`<a href="/book">Book a call</a>`, url)
  assert.equal(addLateReads(own, { rendered: { clicks: [{ text: 'Get a quote', href: '/q', fixed: true }], urls: [] } }, url).demo, 'Book a call')
  // A chat box seen only by the browser is a contact when nothing else is.
  const bare = readB2bSignals(`<h1>Acme</h1>`, url)
  const chat = addLateReads(bare, { rendered: { clicks: [], urls: ['https://code.tidio.co/abc.js'] } }, url)
  assert.equal(chat.contactKind, 'chat')
  assert.equal(chat.widgets[0]?.where, 'browser')
  // A browser read that failed is not "checked".
  assert.equal(addLateReads(bare, { rendered: null }, url).checked.browser, false)
})

/* Button-first main CTA with the browser's look, 2026-11-30 (Chris: "browser look"; the misses were visited
 * once on his OK and saved in scripts/ac-fixtures/renders/). Short copies of their shapes:
 * frewplumbing.com (a big colored "Request callback" in the first screen beat the header's "Call now"),
 * victorious.com (its hero "Get pricing" sits in a closed menu: the browser never shows it), nogood.io
 * (a btn-classed "Contact us" that shows as plain words). */
const FILLER = `<p>${'We fix pipes, drains and water heaters across the county, day and night. '.repeat(30)}</p>`
const FREW = `<header><a class="btn" style="background:#c00" href="tel:4125550100">CALL NOW 412-555-0100</a>
  <a class="btn" style="background:#c00" href="/ebp/pay/">PAY INVOICE</a></header>
  <h1>Pittsburgh plumbers</h1>${FILLER.slice(0, 900)}</p>
  <form><input name="name"><input name="phone"><button class="btn" style="background:#c00" type="submit">Request callback</button></form>
  ${FILLER}<a class="btn" style="background:#c00" href="tel:4125550100">Call Now: 412-555-0100</a>`
const FREW_SEEN = [
  { text: 'CALL NOW 412-555-0100', href: 'tel:4125550100', fixed: false, y: 8, w: 203, h: 32, look: 'fill' as const },
  { text: 'REQUEST CALLBACK', href: null, fixed: false, y: 673, w: 223, h: 43, look: 'fill' as const },
  { text: 'Call Now: 412-555-0100', href: 'tel:4125550100', fixed: false, y: 2400, w: 223, h: 43, look: 'fill' as const },
]

test('main CTA look: the biggest colored box in the first screen wins (frewplumbing.com)', () => {
  const url = 'https://www.frew.example/'
  assert.equal(rankMainCta(FREW, url)[0]?.text, 'CALL NOW 412-555-0100')
  assert.equal(rankMainCta(FREW, url, FREW_SEEN)[0]?.text, 'Request callback')
  // An older browser read (no boxes) changes nothing.
  assert.equal(rankMainCta(FREW, url, FREW_SEEN.map(({ text, href, fixed }) => ({ text, href, fixed })))[0]?.text, 'CALL NOW 412-555-0100')
  // Wired through the late reads: the main CTA and its ask follow the look; without the page code they stay.
  const b = readB2bSignals(FREW, url)
  assert.equal(b.mainCta?.text, 'CALL NOW 412-555-0100')
  const late = addLateReads(b, { rendered: { clicks: FREW_SEEN, urls: [] }, html: FREW }, url)
  assert.equal(late.mainCta?.text, 'Request callback')
  assert.equal(late.mainCta?.goes, 'form')
  assert.equal(addLateReads(b, { rendered: { clicks: FREW_SEEN, urls: [] } }, url).mainCta?.text, 'CALL NOW 412-555-0100')
})

test('main CTA look: hidden in the browser = out; plain words lose to a painted button (victorious.com, nogood.io)', () => {
  const url = 'https://www.agency.example/'
  const page = `<header><nav><a class="btn btn-lg" href="/contact-us/">Contact us</a></nav></header>
    <h1>Growth marketing agency</h1><a class="btn" href="/pricing/">Get pricing</a><a class="btn" href="/contact-us/">Get Started</a>
    ${FILLER}<a class="btn" href="/free-consultation/">Book a Call</a>`
  const code = rankMainCta(page, url).map((c) => c.text)
  assert.ok(code.indexOf('Get pricing') < code.indexOf('Book a Call'), `code-only order: ${code.join(' | ')}`)
  const contact = { text: 'CONTACT US', href: 'https://www.agency.example/contact-us/', fixed: true, y: 26, w: 194, h: 45, look: 'text' as const }
  const book = { text: 'BOOK A CALL', href: 'https://www.agency.example/free-consultation/', fixed: false, y: 700, w: 183, h: 53, look: 'fill' as const }
  const started = { text: 'Get Started', href: 'https://www.agency.example/contact-us/', fixed: false, y: 1552, w: 85, h: 23, look: 'fill' as const }
  // victorious.com: the hero buttons never show; the colored "Book a Call" does.
  const hidden = rankMainCta(page, url, [contact, book]).map((c) => c.text)
  assert.ok(!hidden.includes('Get pricing'), 'a button the browser never showed is out')
  assert.ok(!hidden.includes('Contact us'), 'plain words drop out when painted buttons exist')
  assert.equal(hidden[0], 'Book a Call')
  // nogood.io: "Contact us" shows as words, "Get Started" as a box: the box wins.
  const words = rankMainCta(page, url, [contact, started]).map((c) => c.text)
  assert.equal(words[0], 'Get Started')
  assert.ok(!words.includes('Contact us'))
})

/* Service picks draft 4, 2026-11-22: ad pixels and email sign-ups by their code, for SGM's
 * "To grow from here" pick. Hosts and pixel calls only; "none" only when the tags were read. */
test('ad pixels: found in the page, the Tag Manager container and the browser; never by prose', () => {
  const url = 'https://acme.example/'
  const page = readB2bSignals(`<script>!function(f,b,e,v){}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','123');</script>`, url)
  assert.deepEqual(page.adPixels, [{ name: 'Meta Pixel', where: 'page' }])
  assert.equal(page.tagsRead, true)
  // Prose that names a tool is not a pixel.
  assert.deepEqual(readB2bSignals(`<p>We run Meta Pixel, Google Ads and LinkedIn Insight campaigns.</p>`, url).adPixels, [])
  // A Tag Manager container hides its tags until it is read.
  const gtm = readB2bSignals(`<script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"></script>`, url)
  assert.equal(gtm.tagsRead, false)
  const read = addLateReads(gtm, { gtmCode: ['{"function":"__awct","vtp_conversionId":"123456789"}'] }, url)
  assert.deepEqual(read.adPixels, [{ name: 'Google Ads', where: 'gtm' }])
  assert.equal(read.tagsRead, true)
  // A Google tag (gtag.js) can send to Google Ads from its own settings: only a browser read settles it.
  const gtag = readB2bSignals(`<script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC"></script>`, url)
  assert.deepEqual(gtag.tagLoaders, ['Google tag'])
  assert.equal(gtag.tagsRead, false)
  const seen = addLateReads(gtag, { rendered: { clicks: [], urls: ['https://snap.licdn.com/li.lms-analytics/insight.min.js'] } }, url)
  assert.deepEqual(seen.adPixels, [{ name: 'LinkedIn Insight', where: 'browser' }])
  assert.equal(seen.tagsRead, true)
  assert.equal(addLateReads(gtag, { rendered: null }, url).tagsRead, false)
})

test('email sign-up: a tool, a newsletter form or link; never a contact form or a bare word', () => {
  const url = 'https://acme.example/'
  // swiftgrowth.marketing's footer: an email box and a Subscribe button, no <form>.
  const sgm = readB2bSignals(`<h3>Stay in the loop</h3><p>Brand authority, strategy, and growth.</p><input type="email" name="email" placeholder="your@email.com"/><button type="button">Subscribe</button>`, url)
  assert.deepEqual(sgm.emailSignup, { name: 'Newsletter form', where: 'page' })
  // A contact form collects emails too (Chris 2026-11-22: "a lot of people … use their standard contact form").
  const contact = `<form><input type="email" name="Email"><input type="text" name="Comments"><button>Schedule A Consultation</button></form>`
  assert.equal(readB2bSignals(contact, url).emailSignup?.name, 'Contact form')
  // So does an offer ("15% off", "free guide"), wherever it is on the page.
  assert.equal(readB2bSignals(`<section><h2>Spring special</h2><p>Get 15% off your first cleaning.</p></section>`, url).emailSignup?.name, 'Offer: “15% off”')
  assert.equal(readB2bSignals(`<a href="/guide">Download the free guide</a>`, url).emailSignup?.name, 'Offer: “Download the free guide”')
  // A log-in box is not a way to leave an email.
  assert.equal(readB2bSignals(`<form><input type="email" name="email"><input type="password" name="pw"></form>`, url).emailSignup, null)
  // Nothing at all: none.
  assert.equal(readB2bSignals(`<h1>Acme Plumbing</h1><a href="/contact">Contact</a>`, url).emailSignup, null)
  // A plugin's settings that list "mailchimp" are not a sign-up (threeriversdent.com, 2026-11-22).
  assert.equal(readB2bSignals(`<script>var cfg={"apis":["activecampaign","mailchimp","convertkit"]}</script>`, url).emailSignup, null)
  // Tool code counts wherever it is found.
  assert.deepEqual(readB2bSignals(`<script src="https://chimpstatic.com/mcjs-connected/js/users/a/b.js"></script>`, url).emailSignup, { name: 'Mailchimp', where: 'page' })
  // Shopify's footer form: a customer form tagged "newsletter".
  assert.equal(readB2bSignals(`<form><input type="hidden" name="contact[tags]" value="newsletter"><input type="email" name="contact[email]"></form>`, url).emailSignup?.name, 'Newsletter form')
  // A Klaviyo pop-up loaded by the browser only.
  const bare = readB2bSignals(`<h1>Acme</h1>`, url)
  assert.deepEqual(addLateReads(bare, { rendered: { clicks: [], urls: ['https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=X'] } }, url).emailSignup, { name: 'Klaviyo', where: 'browser' })
})

test('email sign-up read stays fast on unclosed forms and inputs', () => {
  assertFast(() => { for (const bad of ['<form ', '<form>', '<input type=email ', '<input type="email">subscribe ', '<form><input type=email>']) readB2bSignals(bad.repeat(20000), 'https://example.com/') }, 2000)
})

test('analytics, a blog link and site builders: read by their code (2026-11-22)', () => {
  const url = 'https://acme.example/'
  const ga = readB2bSignals(`<script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC123"></script>`, url)
  assert.deepEqual(ga.analytics, [{ name: 'Google Analytics', where: 'page' }])
  // GA4 set up inside Tag Manager shows only in the container.
  const gtm = readB2bSignals(`<script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"></script>`, url)
  assert.deepEqual(gtm.analytics, [])
  assert.deepEqual(addLateReads(gtm, { gtmCode: ['{"function":"__googtag","vtp_tagId":"G-XYZ"}'] }, url).analytics, [{ name: 'Google Analytics', where: 'gtm' }])
  // A plain page with nothing: trusted "no analytics".
  const bare = readB2bSignals(`<h1>Acme</h1><a href="/about">About</a>`, url)
  assert.deepEqual(bare.analytics, [])
  assert.equal(bare.tagsRead, true)
  // Shopify has analytics built in, and can add pixels from its settings: "none" waits on the browser.
  const shop = readB2bSignals(`<script src="https://cdn.shopify.com/s/files/1/theme.js"></script>`, url)
  assert.deepEqual(shop.analytics.map((a) => a.name), ['Shopify (built in)'])
  assert.equal(shop.tagsRead, false)
  // Blog links: by path, by words, or a blog subdomain; not another site's article.
  assert.equal(readB2bSignals(`<a href="/insights/">Insights</a>`, url).blog, 'https://acme.example/insights/')
  assert.equal(readB2bSignals(`<a href="/latest">Our Blog</a>`, url).blog, 'https://acme.example/latest')
  assert.equal(readB2bSignals(`<a href="https://blog.acme.example/">Read</a>`, url).blog, 'https://blog.acme.example/')
  assert.equal(readB2bSignals(`<a href="https://news.othersite.com/blog/acme">As seen in</a>`, url).blog, null)
})

test('social profiles: a host inside another name, the Meta pixel and the fbml tag are not profiles (2026-11-22)', () => {
  const none = auditItem(`<html xmlns:fb="http://www.facebook.com/2008/fbml"><img src="https://www.facebook.com/tr?id=1&ev=PageView"><video poster="http://chiromatrix.com/x.png"></video><script src="//frog.wix.com/bolt"></script></html>`, 'Social profiles')
  assert.equal(none?.value, 'No social profile links found')
  const two = auditItem(`<a href="https://www.facebook.com/acme">f</a><a href="https://x.com/acme">x</a>`, 'Social profiles')
  assert.equal(two?.status, 'pass')
})

/* Title length counts to the end of the offer (Chris, 2026-12-03, /support/title-tag): with the brand
 * last that is the offer alone; with the brand first, or no brand we can spot, the whole title. */
test('title length: brand last counts the offer alone, brand first counts the whole title', async () => {
  const { parseAudit } = await import('../src/lib/audit-parser')
  const titleItem = (title: string, url = 'https://examplestaffing.com/', head = '') => {
    const page = {
      url, requestedUrl: url, html: `<html lang="en"><head><title>${title}</title>${head}</head><body><h1>Hi</h1></body></html>`,
      robotsTxt: '', sitemapXml: '', llmsTxt: '', headers: {}, statusCode: 200, isHttps: true, responseTimeMs: 100,
    }
    const items = parseAudit(page).categories.flatMap((c) => c.items)
    return items.find((i) => i.label === 'Page title')!
  }
  // Brand last, 48-character offer, 71 in all: passes (only the brand would be cut).
  const last = titleItem('Healthcare IT Staffing for Hospitals and Clinics | Example Staffing Co.')
  assert.equal(last.status, 'pass')
  assert.equal(last.value, '48 characters before your brand')
  // The same words with the brand first: the whole title has to fit, so it is flagged.
  const first = titleItem('Example Staffing Co. | Healthcare IT Staffing for Hospitals and Clinics')
  assert.equal(first.status, 'warn')
  assert.equal(first.value, '71 characters — may be cut off in search results')
  // Brand last but the offer alone runs long: flagged on the offer's own count.
  const long = titleItem('Healthcare IT Staffing, Contract Nurses, Travel Techs and Locum Placement Services | Example Staffing Co.')
  assert.equal(long.status, 'fail')
  assert.match(long.value, /^82 characters before your brand — will be cut off/)
  // og:site_name names the brand even when the domain doesn't.
  const named = titleItem('Healthcare IT Staffing for Hospitals and Clinics – Acme Health Talent', 'https://ahtjobs.com/', '<meta property="og:site_name" content="Acme Health Talent">')
  assert.equal(named.value, '48 characters before your brand')
  // No brand we can spot after the last separator: count the whole title, as before.
  const none = titleItem('Healthcare IT Staffing for Hospitals | Contract Nurses and Locum Tenens', 'https://ahtjobs.com/')
  assert.equal(none.value, '71 characters — may be cut off in search results')
})

test('response time: time to first byte on Google\'s bar, 0.8 s good, over 1.8 s poor (support row 34, 2026-12-05)', async () => {
  const { parseAudit } = await import('../src/lib/audit-parser')
  const item = (t: { ttfbMs?: number; responseTimeMs: number }) => {
    const url = 'https://example.org/'
    const page = { url, requestedUrl: url, html: '<html lang="en"><head><title>Hi</title></head><body><h1>Hi</h1></body></html>',
      robotsTxt: '', sitemapXml: '', llmsTxt: '', headers: {}, statusCode: 200, isHttps: true, ...t }
    return parseAudit(page).categories.flatMap((c) => c.items).find((i) => i.label === 'Response time')!
  }
  // The first byte decides, not the whole download.
  assert.equal(item({ ttfbMs: 400, responseTimeMs: 1600 }).status, 'pass')
  assert.equal(item({ ttfbMs: 800, responseTimeMs: 900 }).status, 'pass')
  assert.equal(item({ ttfbMs: 801, responseTimeMs: 900 }).status, 'warn')
  assert.equal(item({ ttfbMs: 1800, responseTimeMs: 2000 }).status, 'warn')
  assert.equal(item({ ttfbMs: 1801, responseTimeMs: 2000 }).status, 'fail')
  assert.match(item({ ttfbMs: 1200, responseTimeMs: 1300 }).value, /^1200ms to first byte/)
  // An older saved page with no first-byte time falls back to the whole time.
  assert.equal(item({ responseTimeMs: 1000 }).status, 'warn')
})

test('share image size: LinkedIn under 401 px wide, Meta under 600 × 315 (support row 35, 2026-12-05)', async () => {
  const { buildChecks } = await import('../src/lib/og-check')
  const tags = { title: 'Hi', description: null, type: null, url: null, image: 'https://example.org/a.png', imageAlt: null, imageWidth: null, imageHeight: null, siteName: null }
  const size = (width: number, height: number) =>
    buildChecks(tags, { url: tags.image, status: 200, contentType: 'image/png', bytes: 1000, width, height }, 'example.org').find((r) => r.id === 'size')!
  assert.match(size(400, 210).fix!, /LinkedIn shows images under 401 px wide as a small thumbnail/)
  assert.match(size(500, 262).fix!, /Meta shows images under 600 × 315 much smaller/)
  assert.match(size(800, 300).fix!, /Meta shows images under 600 × 315/)
  assert.equal(size(800, 420).fix, 'Your image is 800 × 420. Make it at least 1200 × 630.')
  assert.equal(size(150, 150).status, 'fail')
  assert.equal(size(1200, 630).status, 'pass')
})

test('phone app: App Store link + a .app address = software; a store link alone does not decide it (2026-12-08)', () => {
  const badges = `<h1>Plan your week</h1><a href="https://apps.apple.com/us/app/plan-it/id123456">Download on the App Store</a><a href="https://play.google.com/store/apps/details?id=app.planit">Get it on Google Play</a>`
  const app = readB2bSignals(badges, 'https://planit.app/en/')
  assert.equal(app.siteType, 'saas')
  assert.ok(app.typeSignals.includes('Links to its app in the App Store or Google Play'))
  // A restaurant on a .com that links its ordering app is still a service business.
  const diner = readB2bSignals(`<h1>Fresh pizza in Pittsburgh</h1><a href="https://apps.apple.com/us/app/joes-pizza/id987">Order in our app</a><a href="/contact">Book a table</a>`, 'https://joespizza.com/')
  assert.equal(diner.siteType, 'service')
})
