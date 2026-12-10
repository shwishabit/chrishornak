/* ── B2B signals (profile=b2b only) ────────────────────────────────────────
 * What a B2B buyer looks for on a homepage before the first call, for Swift
 * Growth Marketing's homepage check (SGM's server calls /api/authority-check
 * with profile=b2b; Grill Me 2026-10-06). Reported beside the Authority Check
 * result, never scored into it: without profile=b2b nothing here runs, and
 * with it the Authority Check's own points are unchanged.
 *   Pricing      = a link to a pricing / plans page
 *   Demo path    = a "Book a demo" / "Start free trial" / "Talk to sales" link
 *   Contact      = a plain contact page link ("Contact us"): a softer next step
 *   Review sites = links or badges for B2B review sites (G2, Capterra,
 *                  TrustRadius, Clutch, GetApp, Software Advice, GoodFirms)
 *   Client logos = a client-list heading ("Trusted by", "Our customers")
 *                  followed by 3+ images, or a logo strip/wall of 3+ images
 *   Case studies = a link to case studies / customer stories
 *   First screen = the headline, a short line above it and the text after it: who it's for, a reason to pick them
 *   Shop         = a store's own ask: "Shop now", "Add to cart", a /shop or /collections link
 *   Site type    = service (the default), ecommerce or saas, from 2+ signals in the code
 *                  (Chris, 2026-10-16: an online store failed SGM's next step)
 * Homepage only: these all live in the nav, hero or footer. No server-only imports.
 * ─────────────────────────────────────────────────────────────────────── */

import { anchors, extractText, findJsonLdBlocks, topNodes, typesOf } from './proof-signals'
import { attrOf, readPageButtons, type PageItem } from './page-buttons'

export interface B2bSignals {
  /** The pricing page found, or null. */
  pricing: string | null
  /** The demo / trial / sales link's words ("Book a demo"), or null. */
  demo: string | null
  /** The contact page found ("Contact us" / /contact), or null. SGM scores it below a direct ask (Chris, 2026-10-07).
   *  Since 2026-11-20 also a phone or email link ("tel:…", "mailto:…") or a chat box ("chat:Intercom"): see contactKind. */
  contact: string | null
  /** What the contact is: a page, a phone link, an email link or a chat box; null with no contact. */
  contactKind: ContactKind | null
  /** The contact's own words ("Location & Contact", "724-260-0900", "Tidio chat"), or null. */
  contactWords: string | null
  /** Where the ask (demo) was found: a link or button in the page code, a lead form, the phone
   *  version of the page, a booking box, or the page as a browser shows it. null with no ask. */
  askFrom: AskFrom | null
  /** Chat and booking boxes found by their code (in the page, its Tag Manager container or the browser's requests). */
  widgets: Widget[]
  /** Google Tag Manager containers on the page ("GTM-ABC123"), for the route to read. */
  gtm: string[]
  /** The late reads that ran (2026-11-20): the phone page, the Tag Manager container, a real browser.
   *  SGM never says "nowhere to go next" when the browser read did not run. */
  checked: { phone: boolean; gtm: boolean; browser: boolean }
  /** B2B review sites linked or shown as a badge, by name. */
  reviewSites: string[]
  /** How many client logos the logo strip shows (0 = none found). */
  clientLogos: number
  /** The case studies / customer stories page found, or null. */
  caseStudies: string | null
  /** The homepage's first screen: headline, subline, who it's for, why pick them. */
  firstScreen: FirstScreen
  /** A store's own ask ("Shop now", "Add to cart"), or null. SGM counts it as the direct ask for an online store. */
  shop: string | null
  /** What kind of site this reads as; service unless 2+ store or software signals say otherwise. */
  siteType: SiteType
  /** Why, in plain words ("Built on Shopify", "Prices on the page"); empty for service. When
   *  siteType is unclear, the store or software signals found (siteType stays service). */
  typeSignals: string[]
  /** Reads the engine could not settle (2026-11-19): 'ask' = only weak hints of a direct ask
   *  (see askGuess), 'siteType' = some store / software signals but not enough (see typeGuess). */
  unclear: ('ask' | 'siteType')[]
  /** With unclear 'ask': the best guess's words ("Apply now"); null otherwise. */
  askGuess: string | null
  /** With unclear 'siteType': the type the signals lean to; null otherwise. */
  typeGuess: Exclude<SiteType, 'service'> | null
  /** A nonprofit's own ask ("Donate", "Volunteer", "Get involved"), or null. SGM counts it as the direct ask for a nonprofit (2026-11-19). */
  give: string | null
  /** The nonprofit equivalents of the proof checks, read on every site so SGM can score a visitor's
   *  "Nonprofit or public group" pick without a new read. proof = check ids they fill; scores = the
   *  E-E-A-T with them added (set by the API route, which has the authority read). */
  nonprofit: NonprofitProof
  /** Ad pixels found by their code (Meta, Google Ads, LinkedIn…), in the page, its Tag Manager container
   *  or the browser's requests (2026-11-22, for SGM's "To grow from here" pick). Never scored. */
  adPixels: Found[]
  /** A way to leave an email: a sign-up tool's code (Mailchimp, Klaviyo…), a newsletter form or link, an offer
   *  ("15% off", "free guide"), or any form with an email field, a contact form too (Chris 2026-11-22). Never scored. */
  emailSignup: Found | null
  /** Analytics found by their code (Google Analytics, Clarity…; a Shopify, Wix or Squarespace site has it built in). Never scored. */
  analytics: Found[]
  /** The blog or news section linked from the homepage, or null. Its newest post date is the Authority Check's `updated`. */
  blog: string | null
  /** Tag loaders other than Tag Manager on the page (Segment, Tealium, the Google tag, Shopify, Wix, Squarespace): they can add pixels a page read can't see. */
  tagLoaders: string[]
  /** true when "no ad pixel", "no email sign-up" and "no analytics" can be trusted: every Tag Manager container was
   *  read and, with another tag loader on the page, the browser read ran. false = unknown, never "none". */
  tagsRead: boolean
  /** The homepage's main call to action, picked by look and place, not words (2026-11-30, button-first CTA,
   *  RUBRIC.md "Main CTA"); clear = its words say what happens next. null = nothing works as a next step. */
  mainCta: MainCta | null
}

export type CtaGoes = 'form' | 'booking' | 'checkout' | 'shop' | 'signup' | 'locations' | 'call' | 'contact' | 'info' | 'other'
export interface MainCta {
  text: string
  goes: CtaGoes
  clear: boolean
  href: string | null
}

export interface Found {
  name: string
  where: Widget['where']
}

export type SiteType = 'service' | 'ecommerce' | 'saas' | 'nonprofit'
export type ContactKind = 'page' | 'phone' | 'email' | 'chat'
export type AskFrom = 'page' | 'form' | 'phone' | 'widget' | 'browser'
export interface Widget {
  name: string
  /** A booking box is a direct ask; a chat box is a contact (it waits for the buyer to start). */
  kind: 'chat' | 'booking'
  where: 'page' | 'gtm' | 'browser'
}

export interface NonprofitProof {
  /** Proof check ids the nonprofit signs fill: work (impact / annual report), track (impact numbers),
   *  reviews (funders, partners or stories), reviewSites (Candid, Charity Navigator…), credentials (grants, 501(c)(3)). */
  proof: ('work' | 'track' | 'reviews' | 'reviewSites' | 'credentials')[]
  /** The phrase behind each, in the Authority Check's evidence shape ("Found “…”: …"). */
  evidence: Partial<Record<NonprofitProof['proof'][number], string>>
  /** Impact numbers found: 2+ is a strong track record (10 points), 1 is 6. */
  trackLevel: 0 | 1 | 2
  /** Charity-rating sites linked (counts like review sites). */
  ratingSites: string[]
  /** E-E-A-T with these added; null until the route sets it. */
  scores?: unknown
}

// "/membership-pricing" counts; "/maintenance-plans" and "/payment-plans" don't (fixture test, 2026-10-06).
const PRICING_PATH_RE = /\/(?:(?:[\w-]*-)?(?:pricing|prices)|plans(?:-(?:and-)?pricing)?)(?:[\/.?#-]|$)/i
const PRICING_WORDS_RE = /^(?:see |view |our |compare )?(?:pricing|prices|plans(?: (?:and|&) pricing)?|pricing (?:and|&) plans)$/i

const DEMO_WORDS_RE =
  /\b(?:(?:book|request|get|schedule|see|watch|take|try) (?:a |the |your )?(?:free |live |product |personali[sz]ed )?(?:demo|tour)|(?:start|begin|get|try) (?:your |a |my )?(?:free |\d+[- ]day )+(?:trial|plan)|free trial|try (?:it |us )?(?:for )?free|(?:talk|speak|chat) (?:to|with) (?:a |an |our |one of our )?(?:sales|team|experts?|specialists?|strategists?|consultants?|advisors?|advisers?)|contact sales|get a (?:quote|proposal)|book a (?:call|meeting|consultation|strategy call)|start a (?:project|conversation)|let(?:'|’)?s talk|schedule a (?:call|meeting|consultation)|request a (?:quote|proposal|consultation)|get a free (?:quote|audit|consultation|proposal|assessment)|start here|start now|(?:claim|get|grab|request|start|try) (?:a |an |your |my )?(?:first )?free (?!shipping|returns|delivery)[a-z-]+|get (?:your |my )?first [a-z-]+ free)\b/i
// "Start here" added 2026-10-07 (Chris, t1dtips.com's "Just Diagnosed? Start Here." is its next step). "Get started" taken out
// 2026-12-07 (Chris, support review row 51): NN/g calls it vague, so it is an unclear ask (askGuess, half points).
// A service or local business's ask (2026-10-16: SGM's own "Tell us about your project" scored as a plain contact
// link while "Start a project" to the same page scored as a direct ask). Estimates, appointments, call-backs and
// "Call now" (a tel: link with call words; a bare phone number stays a contact detail, not an ask).
// "Order now" / "Order online" / "Place a special order" (2026-11-19, engine round 3): ordering is
// buying, for a bakery or a restaurant too, not only a store (a store's shop ask is read apart).
const SERVICE_ASK_RE =
  /\b(?:tell us about your (?:project|business|needs|goals)|order (?:now|online|today|ahead)|place (?:an? |your )?(?:special |custom )?order|(?:get|request) (?:a |your |an )?(?:free )?(?:quote|estimate|proposal|consultation|call ?back|call|appointment|assessment|inspection)|free (?:[a-z-]+ )?(?:estimate|quote|consultation|review|audit|assessment|evaluation|analysis)|(?:book|schedule|request|make) (?:an |your )?(?:appointment|visit|service|inspection)|book (?:now|online|today)|schedule (?:now|online|today)|call (?:now|us(?: now| today)?|today))\b/i
// Broad ask words (2026-11-18, Chris: "look for certain words broadly rather than exact phrasing"): a short
// button that starts with an action and names something on offer counts, however it's worded ("Claim my
// free post", "Book your strategy session", "Plan your project"). Lead magnets and shop perks stay out.
// 2026-11-30 (telltalestories.com's "Give a Life Story book" and "Start your story" were missed): buying and
// gift words. Verbs give / gift / send / order / create / build; offers book, story, gift, kit, box, bundle,
// subscription, membership. Gift cards stay out (a side shop, RUBRIC.md siteType).
const ASK_VERB_RE = /^(?:let(?:'|’)?s |please )?(?:book|schedule|request|get|claim|grab|start|try|apply|reserve|enrol{1,2}|hire|plan|arrange|unlock|give|gift|send|order|create|build)\b/i
const ASK_OFFER_RE = /\b(?:free|calls?|demos?|quotes?|consult(?:ation)?s?|proposals?|estimates?|trials?|samples?|audits?|assessments?|reviews?|appointments?|meetings?|sessions?|projects?|posts?|tours?|walkthroughs?|strateg(?:y|ies)|pricing|spots?|seats?|books?|stor(?:y|ies)|gifts?|kits?|box(?:es)?|bundles?|subscriptions?|memberships?)\b/i
const ASK_TALK_RE = /^(?:let(?:'|’)?s (?:talk|chat|connect)|(?:talk|speak|chat) (?:to|with) )/i
const NOT_AN_ASK_RE = /\b(?:shipping|returns|delivery|guides?|e-?books?|checklists?|templates?|tools?|newsletters?|webinars?|courses?|resources?|apps?|downloads?|directions|updates|gift ?cards?|gift certificates?)\b/i
export const broadAsk = (t: string): boolean =>
  t.length <= 50 && t.split(/\s+/).length <= 7 && !NOT_AN_ASK_RE.test(t) && (ASK_TALK_RE.test(t) || (ASK_VERB_RE.test(t) && ASK_OFFER_RE.test(t)))
const DEMO_PATH_RE = /\/(?:[\w-]*-)?(?:demo|request-demo|book-demo|free-trial|trial|signup|sign-up|contact-sales|talk-to-sales)(?:[\/.?#-]|$)/i
// "/contact", "/contact-us", "/get-in-touch"; not "/contact-sales" (that is a demo path, above).
// 2026-11-20 (sdecpas.com's "Location & Contact" → /location-contact was missed): any own path with a
// "contact" part ("/contact-info", "/location-contact"), not contact lenses.
const CONTACT_PATH_RE = /\/(?:(?:[\w-]+-)?contact(?!-?lens)(?:-[\w-]+)?|get-in-touch|reach-us)(?:[\/.?#]|$)/i
const CONTACT_WORDS_RE = /^(?:contact(?: us)?|get in touch|reach out)$/i
// A button that says "Get in touch" is a direct ask (2026-12-05, Chris: pontivaadvisory.com's "Get in Touch"
// hero + menu buttons read as "No button that names the next step"). Only a button or link whose words START
// with it; a sentence that holds the words stays out. It still sets the contact link too. "Contact us" stays
// the softer contact step.
const GET_IN_TOUCH_ASK_RE = /^(?:please |let(?:'|’)?s )?get in touch\b/i
// Short link words that lead to a contact page, wherever they sit ("Location & Contact", "Contact Us Today",
// "Call us" as a page link). Weaker than a direct ask (8 of 20), never nothing.
const CONTACT_LINK_RE = /\b(?:contact(?!\s*lens)|get in touch|reach (?:out|us)|request (?:more )?info(?:rmation)?|talk to us|email us|message us|send (?:us )?a message)\b/i
const CONTACT_LINK_MAX = 40
// A store's ask. Words: "Shop now", "Shop all", "Shop the collection", "Add to cart", "Buy now", "Order online".
const SHOP_WORDS_RE =
  /^(?:shop|buy|order)(?: (?:now|all|online|here|today|the (?:collection|range|sale)|best ?sellers|new arrivals|sale|(?:all|our) [\w-]+))?$|\b(?:add to (?:cart|bag|basket)|buy (?:it )?now|shop now|order (?:now|online|today)|shop (?:all|online|the collection|best ?sellers|new arrivals|the sale))\b/i
const SHOP_PATH_RE = /\/(?:shop|store|collections?|products?)(?:[\/.?#-]|$)/i
const CART_PATH_RE = /\/(?:cart|checkout|basket|bag)(?:[\/.?#]|$)/i
// A store's legal pages (2026-11-30): "/terms-of-sale", "/refunds-and-reprints", "/returns", "/shipping-policy".
const SALE_TERMS_PATH_RE = /\/(?:[\w-]*-)?(?:terms-of-sale|conditions-of-sale|sales-terms|refunds?|returns?|return-policy|refund-policy|shipping-(?:policy|and-returns|returns))(?:-[\w-]+)?(?:[\/.?#]|$)/i
const LOGIN_WORDS_RE = /^(?:log ?in|sign ?in|login|member login|customer login)$/i
const SIGNUP_WORDS_RE = /^(?:sign ?up(?: free| for free)?|create (?:an |your )?(?:free )?account|get started(?: free| for free)?|start (?:for )?free|try (?:it )?free|start (?:your |a )?free trial)$/i
const MEETING_HOST_RE = /(?:^|\.)(?:calendly\.com|cal\.com|chilipiper\.com|savvycal\.com)$|^meetings\.hubspot\.com$/i

/* ── Chat and booking boxes by their code (2026-11-20) ────────────────────
 * Many sites load them by script, often through Google Tag Manager seconds after the page
 * (Cloud 10's Agentz bot, 2026-10-29), so a page read never sees the box. Their code does
 * leave a trace: a script host or a known id. Read in the page, the GTM container and the
 * browser's request list. Hosts only, never prose: an article that names a tool doesn't match. */
const WIDGETS: [RegExp, string, Widget['kind']][] = [
  [/widget\.intercom\.io|js\.intercomcdn\.com/i, 'Intercom', 'chat'],
  [/js\.driftt\.com|js\.drift\.com/i, 'Drift', 'chat'],
  [/js\.usemessages\.com|hubspot-messages-iframe/i, 'HubSpot chat', 'chat'],
  [/cdn\.livechatinc\.com|cdn\.livechat-files\.com/i, 'LiveChat', 'chat'],
  [/code\.tidio\.co/i, 'Tidio', 'chat'],
  [/embed\.tawk\.to/i, 'Tawk.to', 'chat'],
  [/static\.zdassets\.com\/ekr\/snippet|v2\.zopim\.com/i, 'Zendesk chat', 'chat'],
  [/client\.crisp\.chat/i, 'Crisp', 'chat'],
  [/static\.olark\.com/i, 'Olark', 'chat'],
  [/connect\.podium\.com|podium-website-widget/i, 'Podium', 'chat'],
  [/birdeye\.com\/embed|birdeye-widget|widget\.birdeye\.com/i, 'Birdeye', 'chat'],
  [/widgets\.leadconnectorhq\.com|leadconnectorhq\.com\/loader|chat-widget[^"'\s]{0,40}msgsndr/i, 'LeadConnector chat', 'chat'],
  [/wchat\.freshchat\.com|\.freshchat\.com\/js\//i, 'Freshchat', 'chat'],
  [/code\.jivosite\.com|code\.jivo\.ru/i, 'Jivo', 'chat'],
  [/js\.qualified\.com/i, 'Qualified', 'chat'],
  [/xfbml\.customerchat|class=["']fb-customerchat/i, 'Messenger chat', 'chat'],
  [/apexchat\.(?:com|net)\/(?:scripts|pages)/i, 'ApexChat', 'chat'],
  [/smartsuppchat\.com|smartsupp\.com\/loader/i, 'Smartsupp', 'chat'],
  [/call\.chatra\.io/i, 'Chatra', 'chat'],
  [/userlike-cdn-widgets/i, 'Userlike', 'chat'],
  [/chat-assets\.frontapp\.com/i, 'Front chat', 'chat'],
  [/agentz\.ai/i, 'Agentz', 'chat'],
  // No Thryv or Hibu rule: their site builders name every part a "widget" (sliders, logos, CSS), so a
  // host rule hit 4 of 4 saved sites wrongly (2026-11-20). The browser read finds their chat boxes.
  [/assets\.calendly\.com|calendly-inline-widget|calendly-badge/i, 'Calendly', 'booking'],
  [/embed\.acuityscheduling\.com|acuityscheduling\.com\/schedule/i, 'Acuity', 'booking'],
  [/js\.chilipiper\.com/i, 'Chili Piper', 'booking'],
  [/static\.hsappstatic\.net\/MeetingsEmbed|meetings-iframe-container/i, 'HubSpot meetings', 'booking'],
  [/app\.cal\.com\/embed|cal\.com\/embed\.js/i, 'Cal.com', 'booking'],
  [/online-booking\.housecallpro\.com/i, 'Housecall Pro', 'booking'],
  [/static\.servicetitan\.com\/webscheduler|embed\.scheduler\.servicetitan/i, 'ServiceTitan scheduler', 'booking'],
  [/widgets\.mindbodyonline\.com|brandedweb\.mindbodyonline\.com/i, 'Mindbody', 'booking'],
  [/vagaro\.com\/resources\/WidgetEmbeddedLoader|vagaro\.com\/widget/i, 'Vagaro', 'booking'],
  [/booksy\.com\/widget/i, 'Booksy', 'booking'],
  [/my\.setmore\.com|setmore\.com\/(?:bookingpage|widget)/i, 'Setmore', 'booking'],
  [/simplybook\.(?:me|it|asia)\/v2\/widget|widget\.simplybook/i, 'SimplyBook', 'booking'],
  [/opentable\.com\/widget|ot-dtp-picker/i, 'OpenTable', 'booking'],
  [/widgets\.resy\.com/i, 'Resy', 'booking'],
  [/offsiteschedule\.zocdoc\.com|zocdoc\.com\/widget/i, 'Zocdoc', 'booking'],
  [/youcanbook\.me/i, 'YouCanBook.me', 'booking'],
  [/embed\.savvycal\.com|savvycal\.com\/embed/i, 'SavvyCal', 'booking'],
  [/clienthub\.getjobber\.com/i, 'Jobber', 'booking'],
  [/square\.site\/book|squareup\.com\/appointments/i, 'Square Appointments', 'booking'],
]

/** The chat and booking boxes whose code shows in a stretch of code or a list of URLs. */
export function widgetsIn(code: string, where: Widget['where']): Widget[] {
  // A Tag Manager container escapes its slashes ("https:\/\/code.tidio.co\/…").
  const s = code.replace(/\\\//g, '/')
  return WIDGETS.filter(([re]) => re.test(s)).map(([, name, kind]) => ({ name, kind, where }))
}

/* ── Ad pixels and email sign-ups by their code (2026-11-22) ─────────────
 * For SGM's service picks ("To grow from here": Paid Media when no ad pixel, Email Marketing when
 * no sign-up). Never scored. Like the chat boxes: script hosts, pixel calls and known ids, read in
 * the page, the GTM container and the browser's requests. Never prose: a plugin's settings that
 * list "mailchimp" among its options matched a bare-word rule on a saved site, so hosts only. */
const AD_PIXELS: [RegExp, string][] = [
  [/connect\.facebook\.net\/[\w-]+\/fbevents\.js|\bfbq\(\s*['"]init['"]|facebook\.com\/tr\/?\?id=|pixel_type\W{1,6}facebook_pixel/i, 'Meta Pixel'],
  [/\bAW-\d{9,11}\b|googleadservices\.com\/pagead\/conversion|googleads\.g\.doubleclick\.net\/pagead\/(?:viewthrough)?conversion|"function":"__(?:awct|sp)"/i, 'Google Ads'],
  [/fls\.doubleclick\.net|"function":"__fl[sc]"/i, 'Google Floodlight'],
  [/snap\.licdn\.com\/li\.lms-analytics|_linkedin_partner_id|px\.ads\.linkedin\.com/i, 'LinkedIn Insight'],
  [/analytics\.tiktok\.com\/i18n\/pixel|\bttq\.load\(/i, 'TikTok Pixel'],
  [/bat\.bing\.com\/(?:bat\.js|action)|"function":"__baut"/i, 'Microsoft Ads'],
  [/s\.pinimg\.com\/ct\/core\.js|ct\.pinterest\.com\/v3|\bpintrk\(\s*['"]load/i, 'Pinterest Tag'],
  [/static\.ads-twitter\.com\/uwt\.js|analytics\.twitter\.com\/i\/adsct|\btwq\(\s*['"]config/i, 'X Pixel'],
  [/redditstatic\.com\/ads\/pixel\.js|alb\.reddit\.com\/rp\.gif|\brdt\(\s*['"]init/i, 'Reddit Pixel'],
  [/sc-static\.net\/scevent\.min\.js|tr\.snapchat\.com\/p/i, 'Snap Pixel'],
]
const EMAIL_TOOLS: [RegExp, string][] = [
  [/list-manage\.com\/subscribe|\bmc-embedded-subscribe|chimpstatic\.com\/mcjs-connected/i, 'Mailchimp'],
  [/static\.klaviyo\.com\/onsite|klaviyo-form-/i, 'Klaviyo'],
  [/\.ck\.page\/|f\.convertkit\.com|convertkit\.com\/forms|\bdata-sv-form\b|kit\.com\/forms/i, 'Kit'],
  [/static\.ctctcdn\.com\/js\/signup-form|ctct-inline-form|constantcontactpages\.com\/s[ul]/i, 'Constant Contact'],
  [/assets\.mailerlite\.com\/js\/universal|\bml-embedded\b|ml-form-embed|groot\.mailerlite\.com/i, 'MailerLite'],
  [/sibforms\.com\/serve/i, 'Brevo'],
  [/\.activehosted\.com\/f\//i, 'ActiveCampaign'],
  [/omnisnippet1\.com|omnisrc\.com\/inShop/i, 'Omnisend'],
  [/widget\.privy\.com/i, 'Privy'],
  [/a\.omappapi\.com/i, 'OptinMonster'],
  [/cdn\.justuno\.com/i, 'Justuno'],
  [/assets\.flodesk\.com/i, 'Flodesk'],
  [/forms\.aweber\.com/i, 'AWeber'],
  [/embeds\.beehiiv\.com|subscribe-forms\.beehiiv\.com/i, 'beehiiv'],
  [/substack\.com\/embed/i, 'Substack'],
  [/tag\.getdrip\.com/i, 'Drip'],
  [/load\.sumo\.com/i, 'Sumo'],
  [/\bsqs-block-newsletter\b/i, 'Squarespace newsletter'],
]
// Analytics by their code (2026-11-22). Site builders count: Shopify, Wix and Squarespace have analytics built in.
const ANALYTICS: [RegExp, string][] = [
  [/googletagmanager\.com\/gtag\/js\?id=G-|\bgtag\(\s*['"]config['"]\s*,\s*['"]G-|"function":"__(?:googtag|gaawc|gaawe)"|google-analytics\.com\/(?:g\/collect|analytics\.js|ga\.js)|\bUA-\d{4,10}-\d{1,4}\b/i, 'Google Analytics'],
  [/clarity\.ms\/tag\//i, 'Microsoft Clarity'],
  [/static\.hotjar\.com|script\.hotjar\.com/i, 'Hotjar'],
  [/\/(?:matomo|piwik)\.(?:js|php)\b|cdn\.matomo\.cloud/i, 'Matomo'],
  [/plausible\.io\/js\//i, 'Plausible'],
  [/cdn\.usefathom\.com/i, 'Fathom'],
  [/scripts\.simpleanalyticscdn\.com/i, 'Simple Analytics'],
  [/static\.cloudflareinsights\.com\/beacon/i, 'Cloudflare Web Analytics'],
  [/\/_vercel\/insights\/script\.js/i, 'Vercel Analytics'],
  [/js\.hs-scripts\.com|js\.hs-analytics\.net/i, 'HubSpot'],
  [/cdn\.heapanalytics\.com/i, 'Heap'],
  [/cdn\.mxpnl\.com|cdn4\.mxpnl\.com/i, 'Mixpanel'],
  [/cdn\.amplitude\.com|api2\.amplitude\.com/i, 'Amplitude'],
  [/us\.i\.posthog\.com|eu\.i\.posthog\.com|app\.posthog\.com|posthog-js/i, 'PostHog'],
  [/assets\.adobedtm\.com|\.omtrdc\.net|AppMeasurement/i, 'Adobe Analytics'],
  [/cdn\.segment\.com\/analytics\.js/i, 'Segment'],
  [/cdn\.shopify\.com\/s\/|\bShopify\.theme\b/i, 'Shopify (built in)'],
  [/static\.wixstatic\.com|static\.parastorage\.com/i, 'Wix (built in)'],
  [/static1\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/i, 'Squarespace (built in)'],
]
export const analyticsIn = (code: string, where: Found['where']) => toolsIn(ANALYTICS, code, where)

// A blog or news section linked from the homepage (2026-11-22): its post dates are read apart (freshness.ts).
const BLOG_PATH_RE = /\/(?:blog|news|insights|articles|journal|stories|posts|resources|learn|updates)(?:[\/.?#-]|$)/i
const BLOG_WORDS_RE = /^(?:(?:our |the |read (?:our |the )?|latest |visit (?:our |the )?)?(?:blog|news|insights|articles|journal|stories|resources|news (?:&|and) (?:events|updates)))$/i

// Loaders that can add pixels the page code doesn't show. Tag Manager is read apart (its container).
// Shopify, Wix and Squarespace add pixels from their own settings (marketing apps, the store's
// pixel fields), so a page read alone can't say "none" there either (2026-11-22).
const TAG_LOADERS: [RegExp, string][] = [
  [/cdn\.shopify\.com\/s\/|\bShopify\.theme\b/i, 'Shopify'],
  [/static\.wixstatic\.com|static\.parastorage\.com/i, 'Wix'],
  [/static1\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/i, 'Squarespace'],
  [/cdn\.segment\.com\/analytics\.js|cdn\.segment\.com\/v1\/projects/i, 'Segment'],
  [/tags\.tiqcdn\.com/i, 'Tealium'],
  [/assets\.adobedtm\.com/i, 'Adobe Launch'],
  [/\/cdn-cgi\/zaraz\//i, 'Cloudflare Zaraz'],
  // A Google tag (G-…) can send to Google Ads from its own settings, unseen in the page.
  [/googletagmanager\.com\/gtag\/js/i, 'Google tag'],
  // Google's tag set up by hand (a consent default, a dataLayer) is loaded later by something else (monexglobal.com, 2026-11-22).
  [/\bgtag\(\s*['"](?:consent|js)['"]|window\.dataLayer\s*=/i, 'Google tag set-up'],
]
const SIGNUP_WORDS_ON_PAGE_RE =
  /\b(?:subscribe|newsletter|e-?news|mailing list|sign up for (?:our |the )?(?:emails?|newsletter|list|updates|offers)|join (?:our |the )?(?:mailing |email )?(?:list|newsletter|community|club)|(?:get|receive) (?:our |the )?(?:latest )?(?:emails?|updates|news|offers)|email (?:updates|list|offers)|stay (?:in the loop|up to date|updated|connected|informed)|in your inbox|first to (?:know|hear))\b/i
const NEWSLETTER_LINK_RE = /^(?:subscribe|newsletter|(?:join|sign up for) (?:our |the )?(?:newsletter|email list|mailing list|emails?))$/i
const NEWSLETTER_PATH_RE = /\/(?:newsletter|subscribe)(?:[\/.?#-]|$)/i
/** How far before a form its heading ("Join our list") is read. */
const SIGNUP_LEAD_IN = 400
/** A longer "form" is a page builder's wrapper, not a sign-up box. */
const SIGNUP_FORM_MAX = 20_000
// [^<>] stops at the next tag: an unclosed "<input " repeated can't make these scan to the page's end.
const EMAIL_INPUT_RE = /<input\b[^<>]*?\b(?:type\s*=\s*["']?email\b|name\s*=\s*["'][^"'<>]*e-?mail)[^<>]*>/i
const CONTACT_FIELD_RE = /<textarea\b|<input\b[^<>]*?\btype\s*=\s*["']?tel\b|<(?:input|select)\b[^<>]*?\bname\s*=\s*["'][^"'<>]*\b(?:phone|tel|message|comments?|question|inquiry|enquiry)\b/i

/** The tools in a stretch of code or a list of URLs (a Tag Manager container escapes its slashes). */
function toolsIn(list: [RegExp, string][], code: string, where: Found['where']): Found[] {
  const s = code.replace(/\\\//g, '/')
  return list.filter(([re]) => re.test(s)).map(([, name]) => ({ name, where }))
}
export const adPixelsIn = (code: string, where: Found['where']) => toolsIn(AD_PIXELS, code, where)
export const emailToolsIn = (code: string, where: Found['where']) => toolsIn(EMAIL_TOOLS, code, where)

/** Each <form>…</form> in source order, as /<form\b([^>]*)>([\s\S]*?)<\/form>/g reads them, in one forward
 *  pass: [^<>]* stops at the next tag and the close is found with indexOf. That regex took 2–4 s on a
 *  broken page of 20,000 unclosed forms (2026-11-22); this stays linear. */
function formsIn(html: string): { attrs: string; inner: string; at: number }[] {
  const lower = html.toLowerCase()
  const out: { attrs: string; inner: string; at: number }[] = []
  const open = /<form\b([^<>]*)>/gi
  for (let m = open.exec(html); m; m = open.exec(html)) {
    const start = m.index + m[0].length
    const close = lower.indexOf('</form>', start)
    if (close < 0) break
    out.push({ attrs: m[1], inner: html.slice(start, close), at: m.index })
    open.lastIndex = close + 7
  }
  return out
}

/** A way to leave an email on the homepage: a newsletter form or link, an offer, or any form with an email
 *  field (a contact form too); null without one. `pageText` = the page's words, for offers. */
function newsletterOnPage(html: string, pageText: string, pageUrl: string, pageHost: string): string | null {
  for (const { attrs, inner, at } of formsIn(html)) {
    if (inner.length > SIGNUP_FORM_MAX) continue
    const m = { index: at }
    // Shopify's newsletter form: a customer form tagged "newsletter".
    if (/name=["']?contact\[tags\]["']?[^<>]*value=["']?[^"'<>]*newsletter|value=["']?[^"'<>]*newsletter[^<>]*name=["']?contact\[tags\]/i.test(inner)) return 'Newsletter form'
    if (/\brole\s*=\s*["']?search|\btype\s*=\s*["']?(?:search|password)\b/i.test(attrs + inner)) continue
    // A contact form (a message, comments or phone field) is a lead form, even with a "subscribe me" box.
    if (!EMAIL_INPUT_RE.test(inner) || CONTACT_FIELD_RE.test(inner)) continue
    const near = words(html.slice(Math.max(0, m.index! - SIGNUP_LEAD_IN), m.index!)) + ' ' + words(inner) + ' ' + attrs
    if (SIGNUP_WORDS_ON_PAGE_RE.test(near)) return 'Newsletter form'
  }
  // An email box and a "Subscribe" button with no <form> around them (swiftgrowth.marketing's footer, 2026-11-22).
  for (const m of html.matchAll(new RegExp(EMAIL_INPUT_RE.source, 'gi'))) {
    const after = html.slice(m.index!, m.index! + SIGNUP_LEAD_IN)
    if (CONTACT_FIELD_RE.test(html.slice(m.index!, m.index! + 1_500))) continue
    if (SIGNUP_WORDS_ON_PAGE_RE.test(words(html.slice(Math.max(0, m.index! - SIGNUP_LEAD_IN), m.index!)) + ' ' + words(after))) return 'Newsletter form'
  }
  for (const a of anchors(html)) {
    const at = pathAndHost(a.href, pageUrl)
    if (!at) continue
    const own = at.host === pageHost || at.host.endsWith(`.${pageHost}`)
    const text = words(a.inner)
    if (NEWSLETTER_LINK_RE.test(text) || (own && NEWSLETTER_PATH_RE.test(at.path))) return 'Newsletter link'
  }
  // Any other way to leave an email (Chris, 2026-11-22: "a lot of people provide offers or use their
  // standard contact form"). 26 of 74 saved homepages read as "no sign-up" had one of these.
  const offer = pageText.match(OFFER_RE)
  if (offer) return `Offer: “${offer[0].trim()}”`
  for (const { attrs, inner } of formsIn(html)) {
    if (inner.length > SIGNUP_FORM_MAX || /\brole\s*=\s*["']?search|\btype\s*=\s*["']?(?:search|password)\b/i.test(attrs + inner)) continue
    if (EMAIL_INPUT_RE.test(inner)) return CONTACT_FIELD_RE.test(inner) ? 'Contact form' : 'Email form'
  }
  for (const m of html.matchAll(new RegExp(EMAIL_INPUT_RE.source, 'gi'))) {
    if (!/\btype\s*=\s*["']?password\b/i.test(html.slice(m.index!, m.index! + 1_500))) return 'Email form'
  }
  return null
}

/** An offer that trades for an email: a discount, a coupon, a free guide or class. Read in the page's words. */
const OFFER_RE =
  /\b(?:\d{1,2}\s?% off|coupons?|promo code|discount code|special offers?|free (?:guide|e-?book|checklist|report|download|template|toolkit|webinar|class|trial|sample|gift)|download (?:the |our |your |a )?(?:free )?(?:guide|e-?book|checklist|report|whitepaper|template|toolkit|brochure)|get (?:the |our |your )?(?:free )?(?:guide|e-?book|checklist|report|whitepaper)|claim (?:your |my |the )?(?:offer|discount|coupon|deal|gift))\b/i

/** Tag Manager containers named on the page, at most two (a site with more is rare and the first ones matter). */
export function gtmIdsIn(html: string): string[] {
  return [...new Set([...html.matchAll(/\bGTM-[A-Z0-9]{4,10}\b/g)].map((m) => m[0]))].slice(0, 2)
}

const REVIEW_SITES: [RegExp, string][] = [
  [/(?:^|\.)(?:g2\.com|g2crowd\.com)$/i, 'G2'],
  [/(?:^|\.)capterra\.[a-z.]+$/i, 'Capterra'],
  [/(?:^|\.)trustradius\.com$/i, 'TrustRadius'],
  [/(?:^|\.)clutch\.co$/i, 'Clutch'],
  [/(?:^|\.)getapp\.com$/i, 'GetApp'],
  [/(?:^|\.)softwareadvice\.com$/i, 'Software Advice'],
  [/(?:^|\.)goodfirms\.co$/i, 'GoodFirms'],
]

const CASE_PATH_RE = /\/(?:[\w-]*-)?(?:case-stud(?:y|ies)|customer-stories|customer-success|success-stories|customers)(?:[\/.?#-]|$)/i
const CASE_WORDS_RE = /^(?:see |view |read |explore |our )?(?:case stud(?:y|ies)|customer stories|success stories|customers)$/i

// A client-list heading or label: "Trusted by 2,000+ teams", "Our customers", "Brands we've worked with".
const LOGO_HEADING_RE =
  /\b(?:trusted by|used by|loved by|chosen by|relied on by|powering|our (?:clients|customers|partners)|(?:clients|customers|brands|companies|teams) (?:we(?:'|’)ve|who) (?:helped|worked with|served|trust us)|brands we(?:'|’)ve worked with|join (?:\d[\d,]*\+? )?(?:companies|teams|businesses))\b/i
// A logo strip by its class or id: "logo-cloud", "client-logos", "customer-logos", "logo-wall", "logos".
const LOGO_BLOCK_RE = /\b(?:class|id)\s*=\s*["']?[^"'>]*\b(?:logo[-_]?(?:cloud|wall|strip|grid|bar|carousel|marquee|list|row)|(?:client|customer|partner|brand|trust)[-_]?logos?|logos)\b/i
// How far past the heading the logos must start.
const LOGO_WINDOW = 6_000
const IMG_RE = /<(?:img|svg)\b/gi
// Very large windows of images are a gallery, not a logo strip; cap the count shown.
const MAX_LOGOS = 30

function pathAndHost(href: string, pageUrl: string): { host: string; path: string; url: string } | null {
  try {
    const u = new URL(href, pageUrl)
    if (!/^https?:$/.test(u.protocol)) return null
    return { host: u.hostname.replace(/^www\./, '').toLowerCase(), path: u.pathname, url: u.toString() }
  } catch {
    return null
  }
}

// Link words, without leftover character codes ("Schedule a Call &#x1f4c5;").
// "&amp;" kept as "&" ("Location &amp; Contact" read as "Location Contact", 2026-11-20).
const words = (inner: string) =>
  extractText(inner.replace(/&amp;|&#0?38;|&#x26;/gi, '&')).replace(/&#x?[0-9a-f]+;/gi, '').replace(/\s+/g, ' ').trim()

/** Images in the stretch of page code after `from`. */
function imagesAfter(html: string, from: number): number {
  return (html.slice(from, from + LOGO_WINDOW).match(IMG_RE) ?? []).length
}

/** The most logos any client-list heading or logo block is followed by. */
function countClientLogos(html: string): number {
  let best = 0
  // Headings and short labels (inside a tag's text, not attributes or scripts).
  for (const m of html.matchAll(/>([^<]{3,120})</g)) {
    if (!LOGO_HEADING_RE.test(m[1])) continue
    best = Math.max(best, imagesAfter(html, m.index! + m[0].length))
  }
  for (const m of html.matchAll(new RegExp(LOGO_BLOCK_RE.source, 'gi'))) {
    best = Math.max(best, imagesAfter(html, m.index!))
  }
  return best >= 3 ? Math.min(best, MAX_LOGOS) : 0
}

/* ── First screen: is it clear who it's for and why to pick you? ──────────
 * Free rules on the homepage's headline and the text right after it (the hero),
 * for SGM's "Is it fast and clear?" step (Chris, 2026-10-07: no AI reads, ever).
 * They look for signals, not meaning: a named audience and a concrete reason. */

// "for B2B teams", "for law firms", "to industrial and commercial businesses", "serving manufacturers":
// a lead word + up to three words ("and" allowed) + an audience noun. Widened 2026-10-07 (Chris:
// wheelingrubber.com's "to industrial and commercial businesses" was missed). "Trusted by …" is
// proof, not an audience, so it stays out.
const AUDIENCE_NOUNS =
  'teams|companies|businesses|brands|firms|founders|owners|leaders|marketers|agencies|caregivers|moms|dads|start-?ups|practices|clinics|hospitals|schools|colleges|universities|non-?profits|charities|families|homeowners|home owners|parents|kids|children|seniors|patients|pets|contractors|retailers|manufacturers|distributors|restaurants|lawyers|attorneys|dentists|doctors|physicians|accountants|investors|developers|engineers|creators|professionals|organi[sz]ations|enterprises|smbs|cmos|ceos|executives|buyers|landlords|property managers|builders|shops|stores|hotels|venues|churches|governments|municipalities|communities|athletes|students|employers|employees|nurses|therapists|realtors|agents|brokers|insurers|banks|lenders|farms|wineries|breweries'
const AUDIENCE_RE = new RegExp(
  // "to our clients" / "to our patients" talk about existing customers, not who it's for.
  `\\b(?:for|to|serv(?:e|es|ed|ing)|help(?:s|ed|ing)?|work(?:s|ing)? with|partner(?:s|ing)? with) (?!(?:our|us)\\b)(?:(?:your |the )?[a-z0-9&-]+,? (?:and |& )?){0,3}(?:${AUDIENCE_NOUNS})\\b`,
  'i',
)
// "B2B", "SaaS", "small business" name the audience on their own; so does "parent-to-parent help"
// (Chris 2026-10-07, t1dtips.com: it's for parents) and "founder-to-founder", "business-to-business".
const AUDIENCE_WORD_RE =
  /\b(?:b2b|b2c|saas|small[- ]business(?:es)?|mid-?market|enterprise (?:teams|companies|brands)|(parent|founder|owner|business|teacher|nurse|doctor|caregiver|veteran|mom|dad|family|patient|leader|marketer|seller|buyer|creator|peer)-to-\1)\b/i
// Two audience nouns side by side name the audience with no lead word: "the challenges business
// leaders and investors face" (speranzaconsulting.com, 2026-12-09: missed, so the report quoted
// "to help businesses" from lower on the page instead).
const AUDIENCE_PAIR_RE = new RegExp(`\\b(?:[a-z-]+ )?(?:${AUDIENCE_NOUNS}),? (?:and|&) (?:[a-z-]+ )?(?:${AUDIENCE_NOUNS})\\b`, 'i')
const audienceIn = (text: string) => text.match(AUDIENCE_RE)?.[0] ?? text.match(AUDIENCE_WORD_RE)?.[0] ?? text.match(AUDIENCE_PAIR_RE)?.[0] ?? null
// A concrete reason: a count, a date, a credential or a promise ("20 years", "since 2006", "Google Partner", "guaranteed").
// "The only … in/to" keeps up to 6 words after, to the sentence's end, so the quote is whole
// (bareskin-laser.com: "The only aesthetic practice in southwestern PA to carry NOON");
// "the first ones to change course" is a habit, not a claim (grazemarketing.com, 2026-10-08), so "one(s)" is skipped.
const REASON_RE =
  /\b(?:\d[\d,.]*\+?\s*(?:years?|yrs|clients|customers|companies|businesses|brands|projects|reviews|locations|countries|employees|users|members|homes|families|patients|students|installs|downloads)\b|(?:since|est\.?|established) (?:in )?(?:18|19|20)\d\d\b|award[- ]winning|award|certified|accredited|licensed (?:and|&) insured|guarantee[ds]?\b|top \d+ ?%|#1\b|no\. ?1\b|rated \d|[45](?:\.\d)? ?stars?\b|five[- ]star|the (?:only|first) (?!ones?\b)(?:[\w-]+ ){0,3}(?:to|in) (?!the\b)[\w'’&-]+(?: (?!and\b|but\b|or\b)[\w'’&-]+){0,5}|premier partner|(?:google|hubspot|shopify|meta|microsoft|aws|salesforce) (?:premier )?partner|family[- ]owned|veteran[- ]owned|woman[- ]owned|patent(?:ed)?\b|\d+ ?% (?:more|less|faster|fewer|higher|lower|increase|growth|savings?))/i

export interface FirstScreen {
  /** The page's main headline (first <h1>), or null. */
  headline: string | null
  /** The first sentence after it, up to 180 characters, or null. */
  subline: string | null
  /** The words that name who it's for ("for B2B teams"), or null. */
  audience: string | null
  /** The words that give a reason to pick them ("20 years"), or null. */
  reason: string | null
  /** Not in the first screen but further down the page (Chris 2026-10-07, amgindustries.com's
   *  "Why Choose AMG Industries?" section), so the report can say where they are. */
  later: { audience: string | null; reasons: string[] }
}

/** How much text after the headline counts as the first screen (the hero's subheading, lines and buttons). */
const FIRST_SCREEN_CHARS = 600

/** How far back from the h1 the hero's own start is looked for. */
const ABOVE_WINDOW = 4_000
/** A line above the headline longer than this is not an eyebrow (it is the nav or a banner). */
const ABOVE_MAX_CHARS = 160

/** The hero's short line above the headline ("Brand studio since 2007"): text from the hero's
 *  start (the last <section>, <main> or </header> before the h1) to the h1. Empty when there is no
 *  such start nearby or the text is too long to be an eyebrow (2026-10-16: SGM's own "since 2007"
 *  sat above its h1 and was missed). */
function textAboveHeadline(html: string, h1At: number): string {
  const from = Math.max(0, h1At - ABOVE_WINDOW)
  const before = html.slice(from, h1At)
  let start = -1
  for (const m of before.matchAll(/<section\b|<main\b|<\/header>/gi)) start = m.index!
  if (start < 0) return ''
  const text = extractText(before.slice(start)).replace(/\s+/g, ' ').trim()
  return text.length <= ABOVE_MAX_CHARS ? text : ''
}

export function readFirstScreen(html: string): FirstScreen {
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)
  const headline = h1 ? words(h1[1]).slice(0, 200) || null : null
  const after = h1 ? extractText(html.slice(h1.index! + h1[0].length, h1.index! + h1[0].length + 20_000)) : ''
  const near = after.slice(0, FIRST_SCREEN_CHARS)
  // No sentence end in reach: cut at the last whole word, never mid-word ("economi…", centralinaedd.org 2026-11-19).
  const subline = near.match(/^(.{20,180}?[.!?])(?:\s|$)/)?.[1] ?? (near ? (near.length > 180 ? near.slice(0, 181).replace(/\s+\S*$/, '') : near).trim() || null : null)
  // No h1 at all: fall back to the page title, which is still what a buyer reads first in the tab and the search result.
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
  const above = h1 ? textAboveHeadline(html, h1.index!) : ''
  const screen = h1 ? `${above} ${headline} ${near}` : `${title ? words(title) : ''} ${extractText(html).slice(0, FIRST_SCREEN_CHARS)}`
  const audience = audienceIn(screen)
  const reason = screen.match(REASON_RE)?.[0] ?? null
  // The rest of the page, for what the first screen is missing.
  const rest = h1 ? after.slice(FIRST_SCREEN_CHARS) : extractText(html).slice(FIRST_SCREEN_CHARS)
  const laterAudience = audience ? null : audienceIn(rest)
  const reasons: string[] = []
  if (!reason) {
    for (const m of rest.matchAll(new RegExp(REASON_RE.source, 'gi'))) {
      // Keep the word just before it only when it's part of the claim ("ISO-9001 Certified", "Over 120 Years").
      const before = rest.slice(Math.max(0, m.index! - 24), m.index!).match(/([A-Za-z0-9][\w-]*)\s*$/)?.[1]
      const named = before && (/\d/.test(before) || /^(over|fortune|top)$/i.test(before))
      const phrase = (named ? `${before} ${m[0]}` : m[0]).trim()
      if (!reasons.some((r) => r.toLowerCase() === phrase.toLowerCase())) reasons.push(phrase)
      if (reasons.length === 2) break
    }
  }
  return {
    headline,
    subline,
    audience: audience?.trim() ?? null,
    reason: reason?.trim() ?? null,
    later: { audience: laterAudience?.trim() ?? null, reasons },
  }
}

/* ── Site type: rules on the homepage's code, never AI. SGM lets the visitor change it.
 * Weighted signals (2026-11-19, research #8, after Wappalyzer's implies / excludes / requires):
 * a store REQUIRES one strong signal of selling on the page (product schema, prices, a real
 * add-to-cart button), weak ones add up (a platform, a cart link or icon, a shop link), and a
 * service business's own ask anywhere on the page (book, quote, consultation) counts AGAINST it:
 * store points minus 2 must reach 4. Shop code or a cart
 * icon alone is a theme, not a store (group8a.com: an agency on Shopify; black13tattoo.com: a
 * merch cart). Too little to decide = unclear: siteType stays service, typeGuess says the lean.
 * Software keeps its old rule (2+ signals): no software site is labelled yet to tune it on. */
const STORE_STRONG = 3
const STORE_WIN = 4
const SERVICE_ASK_WEIGHT = 2
// The asks a store or an app makes too; any other direct ask is a service business's.
// Gift and story words (2026-11-30): "Give a Life Story book", "Start your story" sell a product, not a service.
// "Get in touch" (2026-12-05) is an ask, but any kind of site says it, so it says nothing about the type.
const NOT_SERVICE_ASK_RE = /\b(?:get in touch|demo|trial|sign ?up|free plan|start (?:for )?free|try (?:it |us )?(?:for )?free|get started|shop|buy|order|cart|give|gift|send|stor(?:y|ies))\b/i
// An ask that buys a thing (a store signal, weak): "Give a Life Story book", "Send a gift box", "Buy the kit".
const BUY_ASK_RE = /^(?:give|gift|send|buy|order)\b/i

/** An app's page in Apple's App Store or Google Play. */
const APP_STORE_RE = /^https?:\/\/(?:apps|itunes)\.apple\.com\/(?:[a-z]{2}\/)?app\/|^https?:\/\/play\.google\.com\/store\/apps\/details/i

function siteTypeOf(
  html: string,
  f: { cart: boolean; addToCart: boolean; login: boolean; signup: boolean; appLink: boolean; storeApp: boolean; appDomain: boolean; pricing: boolean; shop: boolean; serviceAsk: boolean; buyAsk: boolean; saleTerms: boolean; nonprofit: { signals: [string, number][]; onPage: boolean } },
): { siteType: SiteType; typeSignals: string[]; typeGuess: Exclude<SiteType, 'service'> | null } {
  const store: [string, number][] = []
  const soft: string[] = []
  if (/"@type"\s*:\s*"(?:Product|ProductGroup|Offer|AggregateOffer)"/.test(html)) store.push(['Product details in the code (schema.org Product)', STORE_STRONG])
  // Named platforms, as a bonus label when we recognize one — never the only way in.
  // There will always be another cart system we haven't named (Squarespace Commerce,
  // Wix, Big Cartel, Faire, Gumroad, Square, Ecwid, a custom build...), so the signals
  // below this read what the PAGE DOES (a cart control, a product grid, prices),
  // not which platform built it (Chris, 2026-10-16: platform-only detection is too narrow).
  if (/cdn\.shopify\.com|Shopify\.theme|\.myshopify\.com/i.test(html)) store.push(['Built on Shopify', 1])
  else if (/\bwoocommerce\b/i.test(html)) store.push(['Built on WooCommerce', 1])
  else if (/cdn\d*\.bigcommerce\.com/i.test(html)) store.push(['Built on BigCommerce', 1])
  else if (/etsystatic\.com|Etsy\.Context|\bEtsyApp\b/i.test(html)) store.push(['Built on Etsy', 1])
  if (f.cart) store.push(['A cart or checkout link', 1])
  // A cart/checkout/bag CONTROL by its class, id or data-attribute — platform-agnostic,
  // so a JS-triggered cart (href="#", no real /cart URL — e.g. Etsy's "cart-trigger") still
  // counts. Scoped to attribute values, not free text, to skip "cartoon"-style false hits.
  const hasCartControl = /\b(?:class|id|data-module|data-action|data-testid|aria-label)\s*=\s*["'][^"']*\b(?:cart|checkout|mini-cart|shopping-bag|basket)\b[^"']*["']/i.test(html)
  if (hasCartControl) store.push(['A cart or checkout control', 1])
  // A real add-to-cart button (link words, a button, or a cart form) is strong; the words only in the
  // theme's code ("Item added to your cart" notices, script strings) are weak.
  if (f.addToCart || /<button\b[^<>]*>\s*(?:<[^<>]+>\s*){0,3}add to (?:cart|bag|basket)\b|action\s*=\s*["'][^"']*\/cart\/add/i.test(html)) store.push(['Add-to-cart buttons', STORE_STRONG])
  else if (/\badd[-_ ]to[-_ ](?:cart|bag|basket)\b/i.test(html)) store.push(['Add-to-cart code', 1])
  const text = extractText(html)
  if ((text.match(/(?:[$£€]\s?\d{1,5}[.,]\d{2}|\d{1,5}[.,]\d{2}\s?(?:USD|EUR|GBP|€))(?!\d)/g) ?? []).length >= 3) store.push(['Prices on the page', STORE_STRONG])
  // 2026-11-30 (telltalestories.com: "$80, was $99", no cents, on a custom build): a sale price is selling.
  else if (/\b(?:was|reg(?:ular(?:ly)?)?\.?|originally|compare at)\s*[$£€]\s?\d/i.test(text) || /<(?:s|del|strike)\b[^<>]*>\s*(?:<[^<>]+>\s*){0,2}[$£€]\s?\d/i.test(html))
    store.push(['Sale prices on the page', STORE_STRONG])
  else if ((text.match(/[$£€]\s?\d{1,4}(?![\d.,]*\d)/g) ?? []).length >= 3) store.push(['Prices on the page (whole dollars)', 1])
  if (f.saleTerms) store.push(['A terms-of-sale, refunds or returns page', 1])
  if (f.buyAsk) store.push(['A buy or gift button', 1])
  if (f.shop) store.push(['A shop link', 1])
  if (/"@type"\s*:\s*"(?:SoftwareApplication|WebApplication|MobileApplication)"/.test(html)) soft.push('App details in the code (schema.org SoftwareApplication)')
  if (f.login && f.signup) soft.push('Log in and sign-up links')
  if (f.appLink) soft.push('Links to the app')
  // Phone apps (2026-12-08). One alone never decides it (a restaurant links its ordering app); 2+ signals still rule.
  if (f.storeApp) soft.push('Links to its app in the App Store or Google Play')
  if (f.appDomain) soft.push('A .app web address')
  if (f.pricing && /\b(?:per (?:month|user|seat)|\/\s?(?:mo|month|user)\b|billed (?:monthly|annually|yearly))/i.test(text)) soft.push('Monthly plans')

  const storeScore = store.reduce((t, [, w]) => t + w, 0)
  const strong = store.some(([, w]) => w >= STORE_STRONG)
  const serviceScore = f.serviceAsk ? SERVICE_ASK_WEIGHT : 0
  const storeSignals = store.map(([s]) => s)
  // The win is net of the service ask: 4 store points and a booking ask is not enough (monexglobal.com).
  const storeWins = strong && storeScore - serviceScore >= STORE_WIN
  // A nonprofit or public group first: one that also sells merch or offers services is still one (2026-11-19).
  // Words alone never decide it: an agency that writes "we serve 501(c)(3) organizations" and "our mission"
  // is not a nonprofit. One sign must be the page's own build: a Donate link, a .org / .gov address, a Board page…
  const np = f.nonprofit.signals
  const npScore = np.reduce((t, [, w]) => t + w, 0)
  const npSignals = np.map(([s]) => s)
  if (f.nonprofit.onPage && np.length >= 2 && np.some(([, w]) => w >= NP_STRONG) && npScore >= NP_WIN) return { siteType: 'nonprofit', typeSignals: npSignals, typeGuess: null }
  const npLean = f.nonprofit.onPage && np.length >= 2 && npScore >= NP_UNCLEAR && !storeWins && soft.length < 2
  // Software: 2+ signals, as before; a store that wins and has more signals stays a store.
  if (storeWins && store.length >= soft.length) return { siteType: 'ecommerce', typeSignals: storeSignals, typeGuess: null }
  if (soft.length >= 2) return { siteType: 'saas', typeSignals: soft, typeGuess: null }
  if (storeWins) return { siteType: 'ecommerce', typeSignals: storeSignals, typeGuess: null }
  // Something store-like but not enough: a strong signal that lost on points, or many weak ones and no service ask.
  const storeLean = storeScore >= STORE_WIN && (strong || !serviceScore)
  if (npLean && (!storeLean || npScore >= storeScore)) return { siteType: 'service', typeSignals: npSignals, typeGuess: 'nonprofit' }
  if (storeLean) return { siteType: 'service', typeSignals: storeSignals, typeGuess: 'ecommerce' }
  return { siteType: 'service', typeSignals: [], typeGuess: null }
}

/* ── Nonprofit or public group (2026-11-19, Chris: centralinaedd.org was graded as a business) ──
 * Rules on the homepage, never AI, weighted like the store read. Strong (3): nonprofit or government
 * schema, "501(c)(3)" / "tax-deductible", a Donate / Give link or a donation tool (Donorbox, Givebutter…),
 * a charity-rating link (Candid, Charity Navigator), a .gov address. Weak (1): a .org address, a Board /
 * governance page, an annual report, a volunteer link, "our mission", member or local governments
 * named, a grant received. A nonprofit needs 2+ signals, one strong, 4+ points; 2+ signals and 3+
 * points without that = unclear (SGM opens the type picker). A single "501(c)(3)" on an agency
 * that serves nonprofits is one signal: nothing. */
const NP_STRONG = 3
const NP_WIN = 4
const NP_UNCLEAR = 3
// Top-level schema entries only: a firm's "recognizedBy": {"@type": "GovernmentOrganization"} (the SEC) is not the firm (confluencefp.com).
const NP_TYPE_RE = /^(?:NGO|NonprofitOrganization|GovernmentOrganization|GovernmentOffice)$/
const npSchema = (html: string) =>
  (findJsonLdBlocks(html) ?? []).some((b) => (topNodes(b) ?? []).some((n) => typesOf(n).some((t) => NP_TYPE_RE.test(t)) || 'nonprofitStatus' in n))
const NP_STATUS_RE = /\b(?:501\s?\(?c\)?\s?\(?3\)?|tax[- ]deductible|tax[- ]exempt (?:organi[sz]ation|charity|nonprofit))/i
// A nonprofit's own ask: give, volunteer, join, apply for help. Short link or button words.
const GIVE_WORDS_RE =
  /^(?:donate(?: now| today| here| online)?|give(?: now| today| online| monthly)?|make a (?:gift|donation)|ways to give|support (?:us|our (?:work|mission|cause))|volunteer(?: with us| today| now)?|get involved|become a (?:member|partner|sponsor|volunteer|donor|mentor|foster(?: parent)?)|join (?:us|today|now)|partner with us|request (?:assistance|help|technical assistance)|apply for (?:a |an )?(?:grant|loan|program|assistance|funding|help))$/i
const DONATE_WORDS_RE = /^(?:donate\b|give(?: now| today| online| monthly)?$|make a (?:gift|donation)|ways to give)/i
const DONATION_HOST_RE =
  /(?:^|\.)(?:donorbox\.org|givebutter\.com|givelively\.org|classy\.org|networkforgood\.com|bloomerang\.co|every\.org|zeffy\.com|qgiv\.com|kindful\.com|fundraiseup\.com|donordrive\.com|onecause\.com|blackbaud\.com|bbms\.blackbaud\.com|flipcause\.com|givesmart\.com|pledge\.to)$/i
const CHARITY_RATING: [RegExp, string][] = [
  [/(?:^|\.)(?:candid\.org|guidestar\.org)$/i, 'Candid'],
  [/(?:^|\.)charitynavigator\.org$/i, 'Charity Navigator'],
  [/(?:^|\.)greatnonprofits\.org$/i, 'GreatNonprofits'],
  [/(?:^|\.)give\.org$/i, 'BBB Wise Giving'],
]
const BOARD_PATH_RE = /\/(?:[\w-]*-)?(?:board(?:-of-(?:directors|trustees|commissioners))?|governance|trustees)(?:[\/.?#-]|$)/i
const REPORT_PATH_RE = /\/(?:[\w-]*-)?(?:annual-reports?|impact(?:-reports?)?|our-impact|financials?|form-990|990s?|success-stories|stories-of-[\w-]+)(?:[\/.?#-]|$)/i
const REPORT_WORDS_RE = /^(?:(?:read |see |view |our )?(?:annual reports?|impact reports?|our impact|impact|financials|form 990|success stories))$/i
const VOLUNTEER_RE = /^(?:volunteer\b|get involved)/i
const MISSION_RE = /\bour mission\b|\bmission is to\b/i
const PUBLIC_RE = /\b(?:local governments|member (?:governments|counties|municipalities|jurisdictions)|units of local government|(?:city|county|state|federal) (?:agencies|partners))\b/i
// Money received: "$400,000 EDA Award", "awarded a $2 million grant", "received $50K in funding".
const GRANT_RE =
  /\$\s?[\d,.]+\s?(?:[kKmM]\b|million|billion|thousand)?\s(?:[A-Za-z&-]+\s){0,3}(?:grants?|awards?|in (?:funding|grants))\b|\b(?:received|awarded|wins?|won|secures?|secured)\s(?:an?\s)?(?:[A-Za-z&$\d,.-]+\s){0,4}(?:grants?|award)\b/i
// Impact numbers: "1,200 families served", "$4 million invested", "350 jobs created".
const IMPACT_RE =
  /\b\d[\d,.]*\+?\s?(?:million|billion|thousand|k)?\s(?:people|individuals|families|children|kids|youth|students|veterans|seniors|neighbors|residents|meals|homes|houses|jobs|businesses|communities|counties|volunteers|members|projects|grants|households|patients|animals|trees|acres|clients)\s(?:have been\s|were\s)?(?:served|helped|fed|housed|created|supported|reached|funded|trained|placed|assisted|built|rescued|planted|preserved|retained|protected|impacted)\b|\$\s?[\d,.]+\s?(?:million|billion|thousand|[kKmM]\b)?\s(?:invested|raised|awarded|leveraged|distributed|granted|in (?:grants|funding|investment|loans))\b/gi
// A funders / partners section: a heading, then 3+ logos (countClientLogos' window).
const FUNDER_HEADING_RE =
  /\b(?:our (?:funders|sponsors|supporters|partners|community partners|funding partners)|(?:thank you to|thanks to) our (?:sponsors|funders|supporters|partners)|supported by|funded by|made possible by|in partnership with|partner organi[sz]ations)\b/i
const STORY_RE = /\b(?:stories of (?:hope|impact|change)|(?:client|family|member|student|community) stories|(?:her|his|their) story|meet (?:\w+,? )?(?:one of )?(?:our|the) (?:families|clients|students|neighbors|participants))\b/i

interface NonprofitRead { signals: [string, number][]; onPage: boolean; give: string | null; proof: NonprofitProof }

function readNonprofit(html: string, text: string, pageUrl: string, pageHost: string): NonprofitRead {
  const signals: [string, number][] = []
  let onPage = false
  // text = true for signs read from the words alone (status, mission, local governments, a grant).
  const add = (s: string, w: number, text = false) => { if (!text) onPage = true; if (!signals.some(([x]) => x === s)) signals.push([s, w]) }
  if (npSchema(html)) add('Nonprofit or government details in the code (schema.org)', NP_STRONG)
  const status = text.match(NP_STATUS_RE)
  if (status) add(`“${status[0]}” on the page`, NP_STRONG, true)
  if (/\.gov$/i.test(pageHost)) add('A .gov address', NP_STRONG)
  else if (/\.org$/i.test(pageHost)) add('A .org address', 1)
  if (MISSION_RE.test(text)) add('A mission statement', 1, true)
  if (PUBLIC_RE.test(text)) add('Works with local governments', 1, true)
  const grant = text.match(GRANT_RE)
  if (grant) add('A grant received', 1, true)

  let give: string | null = null
  let report: { url: string; words: string } | null = null
  const ratings = new Set<string>()
  for (const a of anchors(html)) {
    const at = pathAndHost(a.href, pageUrl)
    if (!at) continue
    const w = words(a.inner)
    const own = at.host === pageHost || at.host.endsWith(`.${pageHost}`)
    if (DONATION_HOST_RE.test(at.host) || (/(?:^|\.)paypal\.com$/i.test(at.host) && /\/donate/i.test(at.path))) add('A donation link', NP_STRONG)
    for (const [re, name] of CHARITY_RATING) if (re.test(at.host)) { ratings.add(name); add(`A ${name} link`, NP_STRONG) }
    if (w && w.length <= 40 && GIVE_WORDS_RE.test(w)) {
      give ??= w
      if (DONATE_WORDS_RE.test(w)) add('A Donate link', NP_STRONG)
      else if (VOLUNTEER_RE.test(w)) add('A Volunteer link', 1)
    }
    if (own && BOARD_PATH_RE.test(at.path)) add('A Board or governance page', 1)
    if (own && !report && (REPORT_PATH_RE.test(at.path) || (w && REPORT_WORDS_RE.test(w)))) report = { url: at.url, words: w || at.path }
  }
  // Buttons too ("Donate" as a <button> that opens a form).
  // [^<>]* and a short body keep broken pages linear (engine pin: "stay fast on unclosed tags").
  if (!give) for (const m of html.matchAll(/<button\b[^<>]*>((?:[^<]|<(?!\/button>)){0,200}?)<\/button>/gi)) {
    const w = words(m[1])
    if (w && w.length <= 40 && GIVE_WORDS_RE.test(w)) { give = w; if (DONATE_WORDS_RE.test(w)) add('A Donate button', NP_STRONG); break }
  }
  // Charity seals are often images only (Candid's Seal of Transparency).
  for (const m of html.matchAll(/<img\b[^<>]*>/gi)) {
    const tag = m[0]
    if (/candid|guidestar|seal[-_ ]of[-_ ]transparency/i.test(tag)) { ratings.add('Candid'); add('A Candid seal', NP_STRONG) }
    if (/charity[-_ ]?navigator/i.test(tag)) { ratings.add('Charity Navigator'); add('A Charity Navigator badge', NP_STRONG) }
  }
  if (report) add('An annual or impact report', 1)

  const proof: NonprofitProof = { proof: [], evidence: {}, trackLevel: 0, ratingSites: [...ratings] }
  const found = (s: string, at: number) => {
    const start = Math.max(0, at - 40)
    const snip = text.slice(start, at + s.length + 40).replace(/^\S*\s/, '').replace(/\s\S*$/, '').trim()
    return `Found “${s.trim()}”: …${snip}…`
  }
  if (report) { proof.proof.push('work'); proof.evidence.work = `Found “${report.words}”: a link to ${pathAndHost(report.url, pageUrl)?.path ?? report.url}` }
  const impacts = [...text.matchAll(IMPACT_RE)]
  if (impacts.length) {
    proof.proof.push('track')
    proof.trackLevel = new Set(impacts.map((m) => m[0].toLowerCase())).size >= 2 ? 2 : 1
    proof.evidence.track = found(impacts[0][0], impacts[0].index!)
  }
  // Funders or partners named with 3+ logos, or stories of people helped: the nonprofit's reviews.
  let funders = 0
  for (const m of html.matchAll(/>([^<]{3,120})</g)) {
    if (!FUNDER_HEADING_RE.test(m[1])) continue
    funders = Math.max(funders, (html.slice(m.index! + m[0].length, m.index! + m[0].length + 6_000).match(/<(?:img|svg)\b/gi) ?? []).length)
  }
  const story = text.match(STORY_RE)
  if (funders >= 3) { proof.proof.push('reviews'); proof.evidence.reviews = `Found “${FUNDER_HEADING_RE.exec(text)?.[0] ?? 'Our partners'}”: ${Math.min(funders, 30)} logos` }
  else if (story) { proof.proof.push('reviews'); proof.evidence.reviews = found(story[0], story.index!) }
  if (ratings.size) { proof.proof.push('reviewSites'); proof.evidence.reviewSites = `Links to your ${[...ratings].join(', ')} profile${ratings.size > 1 ? 's' : ''}` }
  if (grant) { proof.proof.push('credentials'); proof.evidence.credentials = found(grant[0], grant.index!) }
  else if (status) { proof.proof.push('credentials'); proof.evidence.credentials = found(status[0], status.index!) }
  return { signals, onPage, give, proof }
}

/** How far before a form its heading ("Get your free quote") is looked for. */
const FORM_LEAD_IN = 1_500
const FORM_ASK_MAX_CHARS = 120

/** A lead form's ask words (from the lines just above it, or inside it), or null.
 *  A lead form asks for more than an email: a phone, a message or a name. Search, log-in and
 *  email-only newsletter forms don't count. */
function readLeadFormAsk(html: string): string | null {
  for (const { attrs, inner, at } of formsIn(html)) {
    const m = { index: at }
    if (/\brole\s*=\s*["']?search|\btype\s*=\s*["']?(?:search|password)\b/i.test(attrs + inner)) continue
    const lead =
      /<textarea\b|\btype\s*=\s*["']?tel\b/i.test(inner) ||
      /<(?:input|select)\b[^>]*\b(?:name|id|placeholder|autocomplete)\s*=\s*["'][^"']*\b(?:phone|tel|message|company|first[-_ ]?name|last[-_ ]?name|full[-_ ]?name|your[-_ ]?name|name)\b/i.test(inner)
    if (!lead) continue
    const before = [...html.slice(Math.max(0, m.index! - FORM_LEAD_IN), m.index!).matchAll(/>([^<]+)</g)]
      .map((t) => words(t[1]))
      .filter(Boolean)
      .slice(-3)
      .reverse()
    const within = [
      ...[...inner.matchAll(/>([^<]+)</g)].map((t) => words(t[1])),
      ...[...inner.matchAll(/<(?:input|button)\b[^>]*\bvalue\s*=\s*["']([^"']+)["']/gi)].map((t) => words(t[1])),
    ]
    const ask = [...before, ...within].find(
      (t) => t && t.length <= FORM_ASK_MAX_CHARS && (DEMO_WORDS_RE.test(t) || SERVICE_ASK_RE.test(t) || broadAsk(t)),
    )
    if (ask) return ask
  }
  return null
}

/* ── The ask: score every candidate (2026-11-19, research #4) ─────────────
 * Every link, <button>, role="button" and submit input is a candidate, not
 * first match wins. Points:
 *   ask words (DEMO_WORDS_RE, SERVICE_ASK_RE, broadAsk) ............. 3, strong
 *   a demo / sign-up page or a meeting host (Calendly…) .............. 3, strong
 *   a tel: link with booking words ("Call to Schedule") .............. 3, strong
 *   starts with an action word, short ("Apply now", "Join today") .... 1
 *   goes to a booking-like page (/book, /quote, /appointment…) ....... 1
 *   looks like a button by class or id (btn, button, cta, primary) .. 1
 *   in the header or first screen (by source order, no pixels) ...... 1
 *   the same words twice or more on the page ......................... 1
 * Lead magnets, shop perks, log in and "Learn more" never count. The best
 * strong candidate is the ask (most points, then first on the page). With no
 * strong one, an action word plus weak points of 3+ make the ask UNCLEAR
 * (askGuess): a guess is never a pass. Contact words stay the contact link. The lead form's ask stays the fallback. */
// "Get started" is an ask, but a vague one (Chris, 2026-12-07, support review row 51; NN/g "Get Started"):
// never a direct ask, always at least a guess, so the report asks for words that say what happens (half points).
const GET_STARTED_RE = /^(?:let(?:'|’)?s )?get started\b/i
const ASK_STRONG = 3
const ASK_UNCLEAR = 3
const ASK_PATH_RE = /\/(?:[\w-]*-)?(?:book(?:ing)?|schedule|appointments?|quote|estimate|consult(?:ation)?|get-started|start-a-project|request(?:-[\w-]+)?|give|gift|order|checkout)(?:[\/.?#-]|$)/i
// A class or id with btn / button / cta as its own word or a camelCase part: "btn-primary", "hero_cta",
// "holiday_giftButton__WNSrC" (CSS modules), "ctaPrimary". Not "selectable" or "spectacular".
const BUTTONISH_RE = /\b(?:class|id)\s*=\s*["']?[^"'>]*(?:(?<![a-z])(?:[bB]tn|[bB]utton|[cC]ta|CTA)|(?<=[a-z])(?:Btn|Button|Cta|CTA)|\bprimary\b)/
// The site's own mark for its call to action: data-cta, data-visit-cta="give-gift", or cta in the class or id.
const SITE_CTA_RE = /\bdata-(?:[\w-]*-)?cta(?:-[\w-]*)?\s*=|\b(?:class|id)\s*=\s*["']?[^"'>]*(?:(?<![a-z])(?:[cC]ta|CTA)|(?<=[a-z])(?:Cta|CTA))/
const TEL_BOOK_RE = /\b(?:schedule|book|appointment|estimate|quote|consult(?:ation)?)\b/i
const NOT_A_BUTTON_RE = /^(?:(?:learn|read|see|view|find out|discover|explore) more|more|menu|close|open|submit|send|search|next|previous|back)\b/i
/** How far past the headline the first screen reaches, for placing a candidate. */
const ASK_FIRST_SCREEN = 3_000

interface AskPick { ask: string | null; guess: string | null; serviceAsk: boolean }

/** A button's words. A two-line button ("Give a Life Story book" over "For a mom or dad", 2026-11-30
 *  telltalestories.com) is read by its first line when the whole is too long to be one ask. */
function mainLine(inner: string): string {
  const all = words(inner)
  if (all.split(/\s+/).length <= 7) return all
  const first = inner.match(/>\s*([^<>]*?\S[^<>]*?)\s*</)?.[1] ?? inner.match(/^\s*([^<>]*?\S[^<>]*?)\s*</)?.[1]
  const line = first ? words(first) : ''
  return line && line.split(/\s+/).length <= 7 ? line : all
}

/** A clear ask by its words or where it goes: the same test for the page code and the browser read. */
function isStrongAsk(t: string, href: string | null, pageUrl: string, pageHost: string): boolean {
  if (href && /^\s*tel:/i.test(href)) return SERVICE_ASK_RE.test(t) || TEL_BOOK_RE.test(t.replace(/[\d()+.\s-]{7,}/g, ' '))
  if (t && (DEMO_WORDS_RE.test(t) || SERVICE_ASK_RE.test(t) || broadAsk(t) || (t.length <= CONTACT_LINK_MAX && GET_IN_TOUCH_ASK_RE.test(t)))) return true
  const at = href ? pathAndHost(href, pageUrl) : null
  const own = !!at && (at.host === pageHost || at.host.endsWith(`.${pageHost}`))
  return !!at && ((own && DEMO_PATH_RE.test(at.path)) || MEETING_HOST_RE.test(at.host))
}

function bestAsk(html: string, pageUrl: string, pageHost: string): AskPick {
  const h1End = html.search(/<\/h1>/i)
  const headerEnd = html.search(/<\/header>/i)
  const topEnd = Math.max(h1End, headerEnd) + ASK_FIRST_SCREEN
  const found: { text: string; at: number; tag: string; href: string | null }[] = []
  // One forward pass over opening tags ([^<>]* cannot run past the next tag, so broken pages stay
  // linear); a tag's words run to its closing tag, found with indexOf.
  const lower = html.toLowerCase()
  // The next closing tag after a point, per tag name; tags only move forward, so each is searched once.
  const nextClose = new Map<string, number>()
  for (const m of html.matchAll(/<(a|button|input|[a-z][a-z0-9]*)\b([^<>]*)>/gi)) {
    const name = m[1].toLowerCase()
    const attrs = m[2]
    const end = m.index! + m[0].length
    const until = (close: string, max: number) => {
      let i = nextClose.get(close)
      if (i === undefined || (i >= 0 && i < end)) nextClose.set(close, (i = lower.indexOf(close, end)))
      return i < 0 || i - end > max ? null : html.slice(end, i)
    }
    if (name === 'a') {
      const href = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i)
      const inner = href ? until('</a>', 4_000) : null
      if (href && inner !== null) found.push({ text: mainLine(inner), at: m.index!, tag: m[0], href: (href[1] ?? href[2] ?? href[3]).replace(/&amp;/g, '&').trim() })
    } else if (name === 'input') {
      const v = /\btype\s*=\s*["']?submit\b/i.test(attrs) && attrs.match(/\bvalue\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
      if (v) found.push({ text: words(v[1] ?? v[2]), at: m.index!, tag: m[0], href: null })
    } else if (name === 'button' || /\brole\s*=\s*["']?button\b/i.test(attrs)) {
      const inner = until(name === 'button' ? '</button>' : `</${name}>`, 400)
      if (inner !== null) found.push({ text: mainLine(inner), at: m.index!, tag: m[0], href: null })
    }
  }
  const count = new Map<string, number>()
  for (const c of found) if (c.text) count.set(c.text.toLowerCase(), (count.get(c.text.toLowerCase()) ?? 0) + 1)
  // The site's own marked CTA (2026-11-30, Chris: "trust repeats"): a link the page marks as its call to
  // action (SITE_CTA_RE), to the same own page 2+ times, once in the first screen, is the ask whatever its
  // verb. Keyed by the own page's path and query; the homepage and bare anchors never count.
  const ctaKey = (c: (typeof found)[number]) => {
    if (!c.href || !SITE_CTA_RE.test(c.tag)) return null
    const at = pathAndHost(c.href, pageUrl)
    if (!at || !(at.host === pageHost || at.host.endsWith(`.${pageHost}`))) return null
    const u = new URL(at.url)
    const key = u.pathname.replace(/\/+$/, '') + u.search
    return key ? key.toLowerCase() : null
  }
  const ctaRuns = new Map<string, { n: number; top: boolean }>()
  for (const c of found) {
    const k = ctaKey(c)
    if (!k) continue
    const r = ctaRuns.get(k) ?? { n: 0, top: false }
    ctaRuns.set(k, { n: r.n + 1, top: r.top || c.at <= topEnd })
  }

  let best: { text: string; score: number; at: number } | null = null
  let guess: { text: string; score: number; at: number } | null = null
  let serviceAsk = false
  for (const c of found) {
    const t = c.text
    if (t.length > 60) continue
    const tel = !!c.href && /^\s*tel:/i.test(c.href)
    const at = c.href && !tel ? pathAndHost(c.href, pageUrl) : null
    const own = !!at && (at.host === pageHost || at.host.endsWith(`.${pageHost}`))
    const run = ctaRuns.get(ctaKey(c) ?? '')
    const marked =
      !!run && run.n >= 2 && run.top && !!t && t.split(/\s+/).length <= 7 &&
      !(NOT_AN_ASK_RE.test(t) || NOT_A_BUTTON_RE.test(t) || LOGIN_WORDS_RE.test(t) || CONTACT_WORDS_RE.test(t) || CONTACT_LINK_RE.test(t) || GET_STARTED_RE.test(t))
    const byWords = isStrongAsk(t, c.href, pageUrl, pageHost)
    const strong = byWords || marked
    if (!strong && (!t || NOT_AN_ASK_RE.test(t) || NOT_A_BUTTON_RE.test(t) || LOGIN_WORDS_RE.test(t) || SHOP_WORDS_RE.test(t) || CONTACT_WORDS_RE.test(t) || CONTACT_LINK_RE.test(t) || tel)) continue
    const action = !!t && ASK_VERB_RE.test(t) && t.split(/\s+/).length <= 5
    // A guess needs an action word: button looks, place and repeats alone are any link ("Class Schedule").
    if (!strong && !action) continue
    // Only ask words say "service business"; a marked button with other words says nothing about the type.
    if (byWords && t && !NOT_SERVICE_ASK_RE.test(t)) serviceAsk = true
    let score = strong ? ASK_STRONG : 0
    if (action) score++
    if (own && at && ASK_PATH_RE.test(at.path)) score++
    if (BUTTONISH_RE.test(c.tag)) score++
    if (c.at <= topEnd) score++
    if ((count.get(t.toLowerCase()) ?? 0) >= 2) score++
    const pick = { text: t || 'Demo link', score, at: c.at }
    if (strong) {
      if (!best || score > best.score) best = pick
    } else if ((score >= ASK_UNCLEAR || GET_STARTED_RE.test(t)) && (!guess || score > guess.score)) guess = pick
  }
  return { ask: best?.text ?? null, guess: best ? null : guess?.text ?? null, serviceAsk }
}

/* ── The main CTA, button first (2026-11-30, RUBRIC.md "Main CTA") ─────────
 * The one button a first-time visitor reads as the next step, picked by how
 * it looks and where it sits; words only say whether it is clear.
 *   1. Chrome out: footer, plain menu links, log in, cart, social, legal,
 *      cookie, skip, carousel and accordion controls.
 *   2. Buttons first (button tag, submit, role=button, btn / button / cta
 *      class, data-*cta*, a painted fill). A plain link only with no button.
 *   3. Points: hero 4 (header button 2: hero beats header) · goes toward
 *      buying 2 (call / contact 1) · repeats 1–2 · a size hint 1. First wins a tie.
 *   4. A location picker (4+ own city / store links in the first screen) is the CTA.
 * ─────────────────────────────────────────────────────────────────────── */
const CTA_HERO = 4
const CTA_HEADER = 2
const CTA_NEAR = 1
const CTA_GOES_FAR = 2
const CTA_GOES_NEAR = 1
const CTA_SIZE = 1
const CTA_CLEAR = 1
/** A header or menu class list shared by this many items is the menu itself. */
const CTA_MENU_LOOKALIKES = 5
/** A place name: one to three capitalised words ("Boston", "Cleveland/Akron", "St. Louis"). */
const CTA_PLACE_RE = /^[A-Z][a-z.]+(?:[ /-][A-Z][a-z.]+){0,2}$/
const CTA_NOT_PLACE_RE = /^(?:home|about|services?|contact|blog|news|shop|store|team|careers|faq|gallery|reviews|menu|pricing|work|portfolio|events|resources|login|cart|locations?)$/i

/** Visible characters past the headline that still count as the hero; with no <h1>, from the top. */
const CTA_HERO_CHARS = 500
const CTA_NO_H1_HERO = 700
const CTA_NEAR_CHARS = 1_500
const CTA_CHROME_RE =
  /^(?:(?:skip|jump) to\b|(?:accept|reject|decline|allow|deny)(?: all)?(?: cookies)?$|cookie|got it$|dismiss$|close$|menu$|toggle|search$|(?:open|close) (?:menu|search|navigation)|previous|next$|prev$|play$|pause$|go to slide|slide \d|\d+$|my account$|account$|cart$|view cart|bag$|privacy|terms|accessibility|sitemap|back to top)/i
const CTA_CONTROL_CLASS_RE = /(?:^|[\s_-])(?:accordion|toggle|toggler|tab|tabs|slick|swiper|carousel|slider|arrow|close|dropdown|hamburger|search|burger|dot|dots|pagination|modal-close|lightbox|play|video)(?:[\s_-]|$)/i
const SOCIAL_HOST_RE = /(?:^|\.)(?:facebook|instagram|twitter|x|linkedin|youtube|tiktok|pinterest|yelp|threads|snapchat|vimeo|wa\.me|whatsapp)\.(?:com|me|net)$/i
const CTA_SIZE_RE = /(?:^|[\s_-])(?:lg|large|xl|big|hero|primary|main|jumbo)(?:[\s_-]|$)|--(?:lg|large|xl|primary)\b/i
const BOOKING_HOST_RE =
  /(?:^|\.)(?:calendly\.com|cal\.com|chilipiper\.com|savvycal\.com|acuityscheduling\.com|as\.me|vagaro\.com|mindbodyonline\.com|mindbody\.io|booksy\.com|schedulicity\.com|setmore\.com|zocdoc\.com|opentable\.com|resy\.com|square\.site|squareup\.com|glossgenius\.com|fresha\.com|janeapp\.com|clients\.mindbody|zenoti\.com|boulevard\.io|joinblvd\.com|tockhq\.com|exploretock\.com|housecallpro\.com|servicetitan\.com|jobber\.com|getjobber\.com)$|^meetings\.hubspot\.com$/i
const ORDER_HOST_RE = /(?:^|\.)(?:toasttab\.com|doordash\.com|grubhub\.com|ubereats\.com|chownow\.com|order\.online|slicelife\.com|clover\.com|shopify\.com|etsy\.com|amazon\.com)$/i
const LOCATION_PATH_RE = /\/(?:locations?|stores?|find-a-store|store-locator|offices?)\/[\w-]+/i
const LOCATION_WORDS_RE = /\b(?:select|choose|pick|find) (?:your |a |the )?(?:nearest |closest |local )?(?:location|store|studio|office|clinic|branch)\b/i
const CALL_WORDS_RE = /\bcall\b/i

/** Where a CTA leads, from its link (and, for "#form", the form on the page it points at). */
function ctaGoesOf(href: string | null, pageUrl: string, pageHost: string, b: ReturnType<typeof readPageButtons>, it: PageItem): CtaGoes {
  if (!href) return it.inForm ? 'form' : 'other'
  const h = href.replace(/&colon;/gi, ':').replace(/&amp;/gi, '&').trim()
  if (/^tel:/i.test(h)) return 'call'
  if (/^mailto:/i.test(h)) return 'contact'
  if (/^(?:javascript:|#$)/i.test(h)) return 'other'
  if (h.startsWith('#')) {
    const id = decodeURIComponent(h.slice(1))
    const at = b.ids.get(id)
    if (/form|quote|estimate|contact|book|schedul|appoint/i.test(id)) return /book|schedul|appoint/i.test(id) ? 'booking' : 'form'
    if (at !== undefined && b.items.some((x) => x.kind === 'form' && x.at >= at && x.at <= at + 1_200 && x.fields.length >= 2)) return 'form'
    return 'other'
  }
  const at = pathAndHost(h, pageUrl)
  if (!at) return 'other'
  const own = at.host === pageHost || at.host.endsWith(`.${pageHost}`)
  if (BOOKING_HOST_RE.test(at.host) || MEETING_HOST_RE.test(at.host)) return 'booking'
  if (!own) return ORDER_HOST_RE.test(at.host) ? 'shop' : 'other'
  const p = at.path
  // An order link ("/locations/?ordering=1", aladdinseatery.com) starts buying.
  if (/[?&/](?:order(?:ing)?|order-online)\b/i.test(h.replace(/^https?:\/\/[^/]+/i, ''))) return 'shop'
  if (CART_PATH_RE.test(p) || /\/(?:give|gift|buy|order)(?:[\/.?#-]|$)/i.test(p)) return 'checkout'
  if (/\/(?:[\w-]*-)?(?:book(?:ing)?|schedule|appointments?|reserv(?:e|ations?))(?:[\/.?#-]|$)/i.test(p)) return 'booking'
  if (DEMO_PATH_RE.test(p) || /\/(?:register|join|enrol{1,2}|membership|apply|get-started|start|create-?(?:account|enrol{1,2}))(?:[\/.?#-]|$)/i.test(p)) return 'signup'
  if (/\/(?:[\w-]*-)?(?:quote|estimate|consult(?:ation)?|request(?:-[\w-]+)?|start-a-project|free-[\w-]+|inquir[\w-]*|enquir[\w-]*)(?:[\/.?#-]|$)/i.test(p)) return 'form'
  if (SHOP_PATH_RE.test(p) || /\/(?:menu|order-online)(?:[\/.?#-]|$)/i.test(p)) return 'shop'
  if (LOCATION_PATH_RE.test(p) || /\/locations?\/?$/i.test(p)) return 'locations'
  if (CONTACT_PATH_RE.test(p)) return 'contact'
  return 'info'
}

// Vague words (Chris's labels, 2026-11-30): "Get Started", "Let's Talk", "Work with us" do not say what happens next.
const CTA_VAGUE_RE =
  /^(?:let(?:'|’)?s (?:talk|chat|connect|go|do (?:this|it)|get started|work together|begin)|lets (?:talk|chat|connect)|get started(?: now| today| here)?|start (?:here|now|today)|work with (?:us|me|[a-z]+)|partner with us|explore\b|discover\b|click here|view\b|see\b|our services|services|learn\b|find out|read\b|more\b|go\b|enter\b|begin\b)/i
// The action comes first ("Request A Meeting", "Join Now", "Free Inspection"); a noun phrase is not a step
// ("Class Schedule", engine pin). "Apply now" stays a guess (engine pin: a guess is never a pass).
const CTA_CLEAR_RE =
  /^(?:please |let(?:'|’)?s )?(?:contact|get in touch|reach out|call|email|message|text|book|schedule|request|reserve|order|shop|buy|join|sign ?up|register|enrol{1,2}|subscribe|free)\b/i

/** Clear = the words say what happens next for a buyer. Only words decide this. */
function ctaClearOf(t: string, goes: CtaGoes): boolean {
  if (goes === 'locations') return true
  if (!t || CTA_VAGUE_RE.test(t) || NOT_A_BUTTON_RE.test(t)) return false
  if (/^[\d\s()+.-]{7,}$/.test(t)) return goes === 'call'
  return CTA_CLEAR_RE.test(t) || DEMO_WORDS_RE.test(t) || SERVICE_ASK_RE.test(t) || broadAsk(t) || SHOP_WORDS_RE.test(t) || SIGNUP_WORDS_RE.test(t)
}

const PHONE_OR_EMAIL_TEXT_RE = /^(?:[+\d\s().-]{7,}|[^\s@]+@[^\s@]+\.[a-z]{2,})$/i
const CTA_FAR_GOES: CtaGoes[] = ['form', 'booking', 'checkout', 'signup', 'shop', 'locations']

export interface CtaCandidate extends MainCta { score: number; why: string[] }

/* ── The browser's look (2026-11-30, Chris: "browser look", 5 misses visited once on his OK) ──
 * With a browser read that has boxes (page-render since 2026-11-30), the page code's candidates are
 * checked against what a 1366×900 screen showed:
 *   - not on screen at all (a closed mega menu: victorious.com's "Get pricing") = out;
 *   - painted buttons first: when any candidate is a colored or outlined box, plain words drop out
 *     (nogood.io's "Contact us" has a btn class but shows as text);
 *   - the biggest colored box in the first screen +2 (frewplumbing.com's "Request callback" over the
 *     smaller header "Call now").
 * No boxes (an older read, or none) = the code-only ranking, unchanged. */
type SeenClick = RenderedRead['clicks'][number]
const LOOK_FOLD = 900
const CTA_BIG_FILL = 2
/** The browser lists at most this many clicks; past it, "not seen" proves nothing. */
const LOOK_MAX_CLICKS = 300
const lookKey = (s: string) => s.toLowerCase().replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|[’']/g, '').replace(/&[a-z#0-9]+;/g, ' ').replace(/[^a-z0-9&]+/g, ' ').trim()

/** The browser clicks that show this candidate's words (the same words, or they start the click's text). */
function seenAs(t: string, clicks: SeenClick[]): SeenClick[] {
  const ck = lookKey(t)
  if (!ck) return []
  return clicks.filter((c) => {
    const rk = lookKey(c.text)
    return rk === ck || (ck.length >= 4 && rk.startsWith(`${ck} `)) || (rk.length >= 4 && ck.startsWith(`${rk} `))
  })
}

/** Every main-CTA candidate with its points, best first (the debug view: ac-fixtures.mts cta <domain>).
 * `seen` = the browser read's clicks, when there was one (see "The browser's look" above). */
export function rankMainCta(html: string, pageUrl: string, seen?: SeenClick[] | null): CtaCandidate[] {
  const pageHost = pathAndHost(pageUrl, pageUrl)?.host ?? ''
  const b = readPageButtons(html)
  const heroEnd = b.h1 ? Math.max(b.h1.end + CTA_HERO_CHARS, CTA_NO_H1_HERO) : CTA_NO_H1_HERO
  const clickables = b.items.filter((it) => it.kind !== 'form')
  const own = (host: string) => host === pageHost || host.endsWith(`.${pageHost}`)
  const isChrome = (it: PageItem, t: string) => {
    if (it.zone === 'footer') return true
    if (!t || t.length > 60 || /^\[img/.test(t)) return true
    // A bare phone number or email is a contact detail, not a button's ask (RUBRIC "ask": a bare phone number).
    if (PHONE_OR_EMAIL_TEXT_RE.test(t)) return true
    if (CTA_CHROME_RE.test(t) || LOGIN_WORDS_RE.test(t) || /\?$/.test(t)) return true
    // Lead magnets and side links are never the main step: downloads, guides, gift cards, support, bills.
    if (/\b(?:download|e-?book|guide|webinar|gift ?cards?|support|pay (?:your |my )?bill|pay invoice|make a payment|pay online|patient portal|client portal|careers?)\b/i.test(t)) return true
    // Cart drawers, expanders and template code left in the page.
    if (/^(?:expand|collapse|check ?out|continue shopping|view all|show (?:more|all)|load more|more options|button$)\b|\{\{|\}\}|^\(\d+\)|\bcart\b/i.test(t)) return true
    // Menu, tab and slider controls; a button that opens a pop-up form (data-bs-toggle="modal") stays.
    if (/\baria-expanded\s*=|\bdata-(?:bs-)?toggle\s*=\s*["']?(?:collapse|dropdown|tab|pill|offcanvas|button)\b|\bdata-slide(?:-to)?\s*=/i.test(it.open)) return true
    if (CTA_CONTROL_CLASS_RE.test(it.cls)) return true
    const href = it.href.trim()
    if (href) {
      const at = pathAndHost(href, pageUrl)
      if (at && SOCIAL_HOST_RE.test(at.host)) return true
      // Account pages are chrome, but "create an account" is a sign-up (the flower shops' "Join Now", 2026-11-30).
      // "/customer/account/createEnroll/" (BloomNation) is a sign-up too.
      if (at && own(at.host) && !/\/(?:create\w*|register|sign-?up|join)\b/i.test(at.path) && /\/(?:cart|account|login|log-in|signin|sign-in|my-account|privacy|terms|policies|wishlist)(?:[\/.?#-]|$)/i.test(at.path)) return true
      // A link back to the homepage is the logo or "Home", not a step.
      if (at && own(at.host) && at.path.replace(/\/+$/, '') === '' && !/[?#]/.test(href)) return true
    }
    // A <button> outside a form with no link is a script control (slider, accordion, menu), unless styled as a CTA.
    // An id or class that says submit / cta / book (thriveagency.com's hero "email-submit") keeps it.
    if (
      it.open.startsWith('<button') && !it.inForm &&
      !it.marks.some((m) => m === 'btn-class' || m === 'data-cta' || m === 'css-fill' || m === 'utility-fill') &&
      !/submit|cta|book|quote|schedul|consult/i.test(`${it.cls} ${attrOf(it.open, 'id')}`)
    )
      return true
    return false
  }
  const textOf = (it: PageItem) => (it.open.startsWith('<input') ? it.text : mainLine(it.inner) || it.text).replace(/\s+/g, ' ').trim()
  // A theme's "header" box often holds the hero too (thriveagency.com): past the headline's start, it is the hero.
  const zoneOf = (it: PageItem) => (it.zone === 'header' && b.h1 && it.at >= b.h1.start ? 'body' : it.zone)
  // A body button above a first-screen headline is a top bar (confluencefp.com's "Get Started Now"), not the hero.
  const topBar = (it: PageItem) => zoneOf(it) === 'body' && !!b.h1 && b.h1.start <= CTA_NO_H1_HERO && it.at < b.h1.start
  // A menu item that looks like many other menu items is the menu, not a pill (a mega menu's
  // btn-classed links: victoriousseo.com). Keyed by the class list; the same button copied for
  // desktop, phone and sticky header (allandalevetclinic.com) is one button, so count different words.
  const topClass = new Map<string, Set<string>>()
  for (const it of clickables)
    if ((zoneOf(it) === 'nav' || zoneOf(it) === 'header') && it.cls) topClass.set(it.cls, (topClass.get(it.cls) ?? new Set()).add(textOf(it).toLowerCase()))
  const standsOut = (it: PageItem) => !(zoneOf(it) === 'nav' || zoneOf(it) === 'header') || !it.cls || (topClass.get(it.cls)?.size ?? 0) < CTA_MENU_LOOKALIKES

  // A location picker: 4+ own links to location pages in the first screen, or picker words.
  const firstScreen = clickables.filter((it) => it.zone !== 'footer' && it.at <= Math.max(heroEnd, CTA_NEAR_CHARS))
  const locLinks = firstScreen.filter((it) => {
    const at = it.href ? pathAndHost(it.href, pageUrl) : null
    return !!at && it.zone !== 'nav' && LOCATION_PATH_RE.test(at.path)
  })
  const pickerWords = firstScreen.find((it) => LOCATION_WORDS_RE.test(it.text) && it.zone !== 'nav')
  // Or, with no button on the page, a run of 4+ place names as links to their own pages (binbath.com: Boston, Detroit, Omaha…).
  const anyButton = clickables.some((it) => it.zone !== 'footer' && it.marks.some((m) => m !== 'button-tag'))
  let placeRun = 0
  for (const it of firstScreen) {
    if (it.zone !== 'body') continue
    const at = it.href ? pathAndHost(it.href, pageUrl) : null
    const place = !!at && own(at.host) && /^\/[\w-]+\/?$/.test(at.path) && CTA_PLACE_RE.test(it.text) && !CTA_NOT_PLACE_RE.test(it.text)
    placeRun = place ? placeRun + 1 : 0
    if (placeRun >= 4) break
  }
  if (!anyButton && placeRun >= 4) return [{ text: 'Pick a location', goes: 'locations', clear: true, href: null, score: 99, why: ['place-name links'] }]
  if (locLinks.length >= 4 || pickerWords) {
    const words = pickerWords ? textOf(pickerWords) : 'Pick a location'
    return [{ text: words, goes: 'locations', clear: true, href: pickerWords?.href || locLinks[0]?.href || null, score: 99, why: [`location picker (${locLinks.length} links)`] }]
  }

  const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const wordCount = new Map<string, number>()
  const hrefCount = new Map<string, number>()
  const cands: { it: PageItem; t: string }[] = []
  for (const it of clickables) {
    const t = textOf(it)
    if (isChrome(it, t)) continue
    cands.push({ it, t })
    wordCount.set(key(t), (wordCount.get(key(t)) ?? 0) + 1)
    const h = it.href.trim()
    if (h && !h.startsWith('#')) hrefCount.set(h, (hrefCount.get(h) ?? 0) + 1)
  }
  // A menu item counts only with a real button mark (a "Book now" pill), not a bare <button> toggle.
  const buttons = cands.filter((c) => c.it.marks.length > 0 && standsOut(c.it) && (c.it.zone !== 'nav' || c.it.marks.some((m) => m !== 'button-tag')))
  // No button: a plain link in the body's first screen (never the menu or a header text link).
  // The link must work as a next step (RUBRIC "Main CTA": null when no text link does): it goes somewhere
  // that starts buying or reaches the business, or its words say what happens ("Yoga Schedule" does neither).
  const worksAsStep = (c: (typeof cands)[number]) => {
    const goes = ctaGoesOf(c.it.href.trim() || null, pageUrl, pageHost, b, c.it)
    return CTA_FAR_GOES.includes(goes) || goes === 'call' || goes === 'contact' || ctaClearOf(c.t, goes)
  }
  let pool = buttons.length ? buttons : cands.filter((c) => c.it.zone === 'body' && c.it.at <= heroEnd + CTA_NEAR_CHARS && worksAsStep(c))
  // The browser's look, when the read has boxes.
  const looks = seen?.some((c) => c.look) ? seen.filter((c) => c.look) : null
  const lookOf = new Map<(typeof cands)[number], { painted: boolean; fillTop: number | null }>()
  if (looks) {
    const complete = seen!.length < LOOK_MAX_CLICKS
    for (const c of cands) {
      const m = seenAs(c.t, looks)
      if (!m.length) continue
      // A plain link to the same place shares the words of a button elsewhere; a same-link match is the better one.
      const href = c.it.href.trim() ? pathAndHost(c.it.href.trim(), pageUrl)?.url ?? null : null
      const near = href ? m.filter((x) => x.href && x.href.replace(/\/+$/, '') === href.replace(/\/+$/, '')) : []
      const use = near.length ? near : m
      const fills = use.filter((x) => x.look === 'fill' && (x.y ?? Infinity) < LOOK_FOLD)
      lookOf.set(c, {
        painted: use.some((x) => x.look === 'fill' || x.look === 'line'),
        fillTop: fills.length ? Math.max(...fills.map((x) => (x.w ?? 0) * (x.h ?? 0))) : null,
      })
    }
    const shown = (c: (typeof cands)[number]) => !complete || lookOf.has(c)
    const painted = cands.filter((c) => lookOf.get(c)?.painted && standsOut(c.it) && c.it.zone !== 'footer')
    if (painted.length) pool = painted
    else if (pool.some(shown)) pool = pool.filter(shown)
  }
  // The biggest colored box in the browser's first screen.
  const bigArea = Math.max(0, ...pool.map((c) => lookOf.get(c)?.fillTop ?? 0))
  const out: CtaCandidate[] = []
  for (const c of pool) {
    const href = c.it.href.trim() || null
    const goes = ctaGoesOf(href, pageUrl, pageHost, b, c.it)
    const clear = ctaClearOf(c.t, goes)
    const why: string[] = []
    let score = 0
    const add = (n: number, w: string) => {
      score += n
      why.push(`${w} +${n}`)
    }
    if (zoneOf(c.it) === 'header' || zoneOf(c.it) === 'nav' || topBar(c.it)) add(CTA_HEADER, topBar(c.it) ? 'top bar' : 'header')
    else if (c.it.at <= heroEnd) add(CTA_HERO, 'hero')
    else if (c.it.at <= heroEnd + CTA_NEAR_CHARS) add(CTA_NEAR, 'near top')
    if (CTA_FAR_GOES.includes(goes)) add(CTA_GOES_FAR, goes)
    else if (goes === 'call' || goes === 'contact') add(CTA_GOES_NEAR, goes)
    const reps = Math.max(wordCount.get(key(c.t)) ?? 0, href && !href.startsWith('#') ? hrefCount.get(href) ?? 0 : 0)
    if (reps >= 2) add(Math.min(2, reps - 1), `repeats x${reps}`)
    if (CTA_SIZE_RE.test(c.it.cls)) add(CTA_SIZE, 'size class')
    if (bigArea > 0 && lookOf.get(c)?.fillTop === bigArea) add(CTA_BIG_FILL, 'biggest colored box, first screen')
    // Biggest and clearest wins (Chris, 2026-11-30): on equal points a clear step beats a vague one.
    if (clear) add(CTA_CLEAR, 'clear words')
    const lk = lookOf.get(c)
    const seenWhy = looks ? (lk ? (lk.painted ? ' browser: box' : ' browser: words') : ' browser: not seen') : ''
    out.push({ text: c.t, goes, clear, href, score, why: [`@${c.it.at}c ${zoneOf(c.it)} [${c.it.marks.join(',') || 'link'}]${seenWhy}`, ...why] })
  }
  // Best first; the first on the page wins a tie (the array is in page order and sort is stable).
  // On equal points a clear step beats a vague one, then the first on the page (sort is stable).
  return out.sort((x, y) => y.score - x.score || Number(y.clear) - Number(x.clear))
}

/** Where a clear main CTA counts as a direct ask (RUBRIC "ask"): it starts buying, or calls with call words. */
const CTA_ASK_GOES: CtaGoes[] = ['form', 'booking', 'checkout', 'signup', 'shop', 'call']
/** "Contact us", "Get in touch", a contact page: the softer next step, scored apart from the ask. */
const isContactStep = (c: MainCta) => c.goes === 'contact' || CONTACT_WORDS_RE.test(c.text) || (c.text.length <= CONTACT_LINK_MAX && CONTACT_LINK_RE.test(c.text))

function pickMainCta(html: string, pageUrl: string, seen?: SeenClick[] | null): MainCta | null {
  const top = rankMainCta(html, pageUrl, seen)[0]
  return top ? { text: top.text, goes: top.goes, clear: top.clear, href: top.href } : null
}

/** What the main CTA adds to the ask when the words found none: a clear main button that starts buying is
 * the ask; one with an action word that is not clear ("Apply now") is half points (a guess), as the engine
 * pins ask. A plain contact step stays the contact; a location picker is a step, not an ask. */
function askOfMainCta(mainCta: MainCta | null, pageUrl: string, pageHost: string): { ask: string | null; guess: string | null } {
  if (!mainCta || isContactStep(mainCta)) return { ask: null, guess: null }
  // A button with no link (a script opens the form: disruptiveadvertising.com) counts by its ask words.
  if (mainCta.clear && (CTA_ASK_GOES.includes(mainCta.goes) || isStrongAsk(mainCta.text, mainCta.href, pageUrl, pageHost))) return { ask: mainCta.text, guess: null }
  if (mainCta.goes !== 'locations' && ASK_VERB_RE.test(mainCta.text) && mainCta.text.split(/\s+/).length <= 5) return { ask: null, guess: mainCta.text }
  return { ask: null, guess: null }
}

export function readB2bSignals(html: string, pageUrl: string): B2bSignals {
  const pageHost = pathAndHost(pageUrl, pageUrl)?.host ?? ''
  let pricing: string | null = null
  let demo: string | null
  let contact: string | null = null
  let contactWords: string | null = null
  let caseStudies: string | null = null
  let blog: string | null = null
  let shop: string | null = null
  const seen = { cart: false, addToCart: false, login: false, signup: false, appLink: false, storeApp: false, saleTerms: false }
  const reviewSites = new Set<string>()

  for (const a of anchors(html)) {
    const at = pathAndHost(a.href, pageUrl)
    if (!at) continue
    const text = words(a.inner)
    const own = at.host === pageHost || at.host.endsWith(`.${pageHost}`)
    // A "Pricing" menu toggle that links to "#" or the homepage itself is not a pricing page.
    const goesSomewhere = !own || at.path.replace(/\/+$/, '') !== '' || /^#.+/.test(new URL(at.url).hash)

    for (const [re, name] of REVIEW_SITES) if (re.test(at.host)) reviewSites.add(name)

    if (!pricing && own && goesSomewhere && (PRICING_PATH_RE.test(at.path) || PRICING_WORDS_RE.test(text))) pricing = at.url
    if (!caseStudies && own && goesSomewhere && (CASE_PATH_RE.test(at.path) || CASE_WORDS_RE.test(text))) caseStudies = at.url
    // A blog on its own subdomain (blog.acme.com) counts; a news site's article link does not (own site only).
    if (!blog && own && (goesSomewhere || /^blog\./.test(at.host)) && (BLOG_PATH_RE.test(at.path) || BLOG_WORDS_RE.test(text) || /^(?:blog|news)\./.test(at.host))) blog = at.url
    if (!contact && own && goesSomewhere && (CONTACT_PATH_RE.test(at.path) || CONTACT_WORDS_RE.test(text) || (text.length <= CONTACT_LINK_MAX && CONTACT_LINK_RE.test(text)))) {
      contact = at.url
      contactWords = text || null
    }
    if (!shop && text && text.length <= 40 && (SHOP_WORDS_RE.test(text) || (own && goesSomewhere && SHOP_PATH_RE.test(at.path)))) shop = text
    if (own && CART_PATH_RE.test(at.path)) seen.cart = true
    if (own && SALE_TERMS_PATH_RE.test(at.path)) seen.saleTerms = true
    if (/^add to (?:cart|bag|basket)$/i.test(text)) seen.addToCart = true
    if (LOGIN_WORDS_RE.test(text)) seen.login = true
    if (SIGNUP_WORDS_RE.test(text) || (own && /\/(?:signup|sign-up|register)(?:[\/.?#]|$)/i.test(at.path))) seen.signup = true
    if (at.host !== pageHost && /^(?:app|dashboard|portal|console)\./.test(at.host) && at.host.endsWith(`.${pageHost}`)) seen.appLink = true
    // A phone app's store page (2026-12-08: an app's homepage was read as a service business; nothing counted its store links).
    if (APP_STORE_RE.test(at.url)) seen.storeApp = true
  }

  // Review-site badges are often images only (G2's badges are served from g2.com / g2crowd.com).
  for (const m of html.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) {
    const at = pathAndHost(m[1], pageUrl)
    if (!at) continue
    for (const [re, name] of REVIEW_SITES) if (re.test(at.host)) reviewSites.add(name)
  }

  const pick = bestAsk(html, pageUrl, pageHost)
  demo = pick.ask
  let askFrom: AskFrom | null = demo ? 'page' : null
  // A lead form is a next step too (2026-10-19: sbmarketinginc.com's "Contact us today for a free marketing
  // review!" sat above its form, not in a link). Only a form with ask words counts.
  if (!demo) {
    demo = readLeadFormAsk(html)
    if (demo) askFrom = 'form'
  }
  const widgets = widgetsIn(html, 'page')
  // A booking box on the page is a direct ask, even when no link names it (2026-11-20).
  const booking = widgets.find((w) => w.kind === 'booking')
  if (!demo && booking) {
    demo = `${booking.name} booking`
    askFrom = 'widget'
  }
  let askGuess = demo ? null : pick.guess
  // No contact page: a phone or email link, then a chat box, still gives the buyer somewhere to go (2026-11-20).
  let contactKind: ContactKind | null = contact ? 'page' : null
  if (!contact) {
    const reach = phoneOrEmail(html)
    const chat = widgets.find((w) => w.kind === 'chat')
    if (reach) ({ contact, contactWords, contactKind } = reach)
    else if (chat) ({ contact, contactWords, contactKind } = chatContact(chat))
  }

  const pageText = extractText(html).replace(/\s+/g, ' ')
  const np = readNonprofit(html, pageText, pageUrl, pageHost)
  const type = siteTypeOf(html, { ...seen, appDomain: /\.app$/i.test(pageHost), pricing: !!pricing, shop: !!shop, serviceAsk: pick.serviceAsk || (!!demo && askFrom !== 'page' && !NOT_SERVICE_ASK_RE.test(demo)), buyAsk: !!demo && BUY_ASK_RE.test(demo), nonprofit: { signals: np.signals, onPage: np.onPage } })
  // The main CTA, button first (2026-11-30, Chris picked "wire it in now"). Read after the site type, so the
  // type keeps its own evidence. With no ask from the words, the main CTA can give one (askOfMainCta).
  const mainCta = pickMainCta(html, pageUrl)
  if (!demo) {
    const fromCta = askOfMainCta(mainCta, pageUrl, pageHost)
    if (fromCta.ask) {
      demo = fromCta.ask
      askFrom = 'page'
      askGuess = null
    } else if (fromCta.guess) askGuess ??= fromCta.guess
  }
  // A nonprofit's ask is its own: with one, the guess at a business ask doesn't make it unclear.
  const unclear: B2bSignals['unclear'] = [...(askGuess && !(type.siteType === 'nonprofit' && np.give) ? (['ask'] as const) : []), ...(type.typeGuess ? (['siteType'] as const) : [])]
  const gtm = gtmIdsIn(html)
  const tagLoaders = toolsIn(TAG_LOADERS, html, 'page').map((t) => t.name)
  const newsletter = newsletterOnPage(html, pageText, pageUrl, pageHost)
  return {
    pricing, demo, contact, contactKind, contactWords, askFrom, widgets, gtm,
    checked: { phone: false, gtm: false, browser: false },
    reviewSites: [...reviewSites], clientLogos: countClientLogos(html), caseStudies, firstScreen: readFirstScreen(html), shop, ...type, unclear, askGuess, give: np.give, nonprofit: np.proof,
    adPixels: adPixelsIn(html, 'page'),
    emailSignup: emailToolsIn(html, 'page')[0] ?? (newsletter ? { name: newsletter, where: 'page' } : null),
    analytics: analyticsIn(html, 'page'),
    blog,
    tagLoaders,
    tagsRead: tagsReadOf(gtm, tagLoaders, { gtm: false, browser: false }),
    mainCta,
  }
}

/** "None found" holds only when every Tag Manager container was read and, with another loader, a browser ran. */
const tagsReadOf = (gtm: string[], loaders: string[], checked: { gtm: boolean; browser: boolean }) =>
  (gtm.length === 0 || checked.gtm) && (loaders.length === 0 || checked.browser)

/** The first phone link, else the first email link, as a contact. */
function phoneOrEmail(html: string): { contact: string; contactWords: string; contactKind: ContactKind } | null {
  let email: { contact: string; contactWords: string; contactKind: ContactKind } | null = null
  for (const a of anchors(html)) {
    const href = a.href.trim()
    const kind = /^tel:/i.test(href) ? 'phone' : /^mailto:/i.test(href) ? 'email' : null
    if (!kind) continue
    const value = href.replace(/^(?:tel|mailto):/i, '').split('?')[0]
    if (!/[\d@]/.test(value)) continue
    const said = words(a.inner)
    const hit = { contact: href, contactWords: said && said.length <= 60 ? said : decodeURIComponent(value), contactKind: kind as ContactKind }
    if (kind === 'phone') return hit
    email ??= hit
  }
  if (email) return email
  // Builders that wire their buttons by script keep the link in a config string, not an <a>
  // (millersace.com's Divi header: {"url":"tel:7249417970"}, 2026-11-20). A tel: value in quotes still counts.
  const tel = html.replace(/\\\//g, '/').match(/["'](tel:\+?[\d().\s-]{7,20})["']/i)?.[1]
  return tel ? { contact: tel, contactWords: tel.slice(4).trim(), contactKind: 'phone' } : null
}

const chatContact = (w: Widget): { contact: string; contactWords: string; contactKind: ContactKind } => ({
  contact: `chat:${w.name}`,
  contactWords: /chat$/i.test(w.name) ? w.name : `${w.name} chat`,
  contactKind: 'chat',
})

/* ── Late reads (2026-11-20, sdecpas.com scored "Nowhere to go next" with a "Let's talk" box) ──
 * The page code is only the start. The route adds, when it can: the phone version of the page
 * (some builders send phones different code), the Tag Manager container (boxes loaded by GTM),
 * and a real browser's view (what is on screen after the scripts ran, fixed boxes included).
 * Each fills only what the page code left empty: a found ask is never replaced. */
export interface RenderedRead {
  /** Visible links and buttons once the page settled, with their words and link; fixed = stays on screen when scrolling.
   * Since 2026-11-30 also the box on a 1366×900 screen (y = top on the page, w × h) and its look
   * (a colored box, an outlined box, or plain words). Older reads have none of these. */
  clicks: { text: string; href: string | null; fixed: boolean; y?: number; w?: number; h?: number; look?: 'fill' | 'line' | 'text' }[]
  /** Scripts, frames and requests the browser loaded (for chat and booking boxes). */
  urls: string[]
}

export interface LateReads {
  /** The page read as a phone; null = tried and failed, undefined = not tried. */
  phone?: B2bSignals | null
  /** The Tag Manager containers' code; undefined = not read. */
  gtmCode?: string[]
  /** The browser's view; null = tried and failed, undefined = not tried. */
  rendered?: RenderedRead | null
  /** The homepage code the signals were read from: with a browser read that has boxes, the main CTA is ranked again with its look. */
  html?: string
}

export function addLateReads(b: B2bSignals, late: LateReads, pageUrl: string): B2bSignals {
  const pageHost = pathAndHost(pageUrl, pageUrl)?.host ?? ''
  const out: B2bSignals = { ...b, widgets: [...b.widgets], checked: { ...b.checked }, adPixels: [...b.adPixels], analytics: [...b.analytics], tagLoaders: [...b.tagLoaders] }
  const addWidgets = (ws: Widget[]) => {
    for (const w of ws) if (!out.widgets.some((x) => x.name === w.name)) out.widgets.push(w)
  }
  const addTools = (code: string, where: Found['where']) => {
    for (const p of adPixelsIn(code, where)) if (!out.adPixels.some((x) => x.name === p.name)) out.adPixels.push(p)
    for (const a of analyticsIn(code, where)) if (!out.analytics.some((x) => x.name === a.name)) out.analytics.push(a)
    out.emailSignup ??= emailToolsIn(code, where)[0] ?? null
  }
  const setAsk = (words: string, from: AskFrom) => {
    if (out.demo) return
    out.demo = words
    out.askFrom = from
  }
  const setContact = (c: { contact: string; contactWords: string | null; contactKind: ContactKind }) => {
    // A page beats a phone link, a phone link an email, an email a chat box.
    const rank = (k: ContactKind | null) => (k ? ['page', 'phone', 'email', 'chat'].indexOf(k) : 9)
    if (rank(c.contactKind) >= rank(out.contactKind)) return
    out.contact = c.contact
    out.contactWords = c.contactWords
    out.contactKind = c.contactKind
  }

  if (late.phone !== undefined) out.checked.phone = !!late.phone
  if (late.phone) {
    if (late.phone.demo) setAsk(late.phone.demo, 'phone')
    if (late.phone.contact && late.phone.contactKind) setContact({ contact: late.phone.contact, contactWords: late.phone.contactWords, contactKind: late.phone.contactKind })
    addWidgets(late.phone.widgets)
    for (const p of late.phone.adPixels ?? []) if (!out.adPixels.some((x) => x.name === p.name)) out.adPixels.push({ ...p })
    for (const a of late.phone.analytics ?? []) if (!out.analytics.some((x) => x.name === a.name)) out.analytics.push({ ...a })
    out.emailSignup ??= late.phone.emailSignup ?? null
    out.blog ??= late.phone.blog ?? null
  }
  if (late.gtmCode !== undefined) {
    out.checked.gtm = late.gtmCode.length > 0
    for (const code of late.gtmCode) {
      addWidgets(widgetsIn(code, 'gtm'))
      addTools(code, 'gtm')
    }
  }
  if (late.rendered !== undefined) out.checked.browser = !!late.rendered
  // The main CTA again, with the browser's look; its ask or guess replaces the old pick's (never an ask from the words).
  if (late.rendered && late.html && late.rendered.clicks.some((c) => c.look)) {
    const next = pickMainCta(late.html, pageUrl, late.rendered.clicks)
    const was = b.mainCta ?? null
    if (next?.text !== was?.text || next?.goes !== was?.goes) {
      const old = askOfMainCta(was, pageUrl, pageHost)
      const now = askOfMainCta(next, pageUrl, pageHost)
      out.mainCta = next
      if (old.ask && out.demo === old.ask && out.askFrom === 'page') {
        out.demo = null
        out.askFrom = null
      }
      if (old.guess && out.askGuess === old.guess) out.askGuess = null
      if (!out.demo && now.ask) setAsk(now.ask, 'page')
      else if (!out.demo && now.guess) out.askGuess ??= now.guess
      out.unclear = out.unclear.filter((u) => u !== 'ask')
      if (out.askGuess && !(out.siteType === 'nonprofit' && out.give)) out.unclear = ['ask', ...out.unclear]
    }
  }
  if (late.rendered) {
    addWidgets(widgetsIn(late.rendered.urls.join('\n'), 'browser'))
    addTools(late.rendered.urls.join('\n'), 'browser')
    // Fixed boxes first ("Let's talk" in the corner), then the rest in page order.
    const clicks = [...late.rendered.clicks].sort((x, y) => Number(y.fixed) - Number(x.fixed))
    for (const c of clicks) {
      const t = c.text.replace(/\s+/g, ' ').trim()
      if (t.length > 60) continue
      if (isStrongAsk(t, c.href, pageUrl, pageHost) && !NOT_AN_ASK_RE.test(t)) { setAsk(t || 'Demo link', 'browser'); break }
    }
    for (const c of clicks) {
      const t = c.text.replace(/\s+/g, ' ').trim()
      const href = c.href?.trim() ?? ''
      if (/^tel:/i.test(href) && /\d/.test(href)) setContact({ contact: href, contactWords: t || href.slice(4), contactKind: 'phone' })
      else if (/^mailto:/i.test(href) && href.includes('@')) setContact({ contact: href, contactWords: t || href.slice(7), contactKind: 'email' })
      else if (t && t.length <= CONTACT_LINK_MAX && (CONTACT_WORDS_RE.test(t) || CONTACT_LINK_RE.test(t))) {
        const at = href ? pathAndHost(href, pageUrl) : null
        if (at && (at.host === pageHost || at.host.endsWith(`.${pageHost}`))) setContact({ contact: at.url, contactWords: t, contactKind: 'page' })
      }
    }
  }
  const booking = out.widgets.find((w) => w.kind === 'booking')
  if (booking) setAsk(`${booking.name} booking`, 'widget')
  const chat = out.widgets.find((w) => w.kind === 'chat')
  if (chat) setContact(chatContact(chat))
  if (out.demo) {
    out.askGuess = null
    out.unclear = out.unclear.filter((u) => u !== 'ask')
  }
  out.tagsRead = tagsReadOf(out.gtm, out.tagLoaders, out.checked)
  return out
}
