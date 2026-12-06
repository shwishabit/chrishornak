# Authority Check labels: what "yes" means

One label per site per check: `true` (the homepage shows it), `false` (it doesn't), or `null` (can't tell from the saved page; not scored). Label what a visitor or a careful reader of the page would say, not what our rules find. Read the page as saved (`npx tsx scripts/ac-fixtures.mts digest <domain>`): visible text, links, image alt / title / file name, JSON-LD, and any extra page the check read.

| Check | `true` when the homepage… | `false` examples |
|---|---|---|
| `work` Your work shown | shows or links (same site) to the business's own past work: portfolio, projects, gallery, case studies, results, before / after; or a client list / client logo wall | a Services page; stock photos |
| `track` Track record | states 5+ years doing the work (a start year 5+ years ago, "20 years of experience", schema foundingDate), or a count of 20+ clients / customers / jobs / projects / brands (since 2026-10-02 testimonials and review counts count only in `reviews`) | "since 2024"; "2027 Weddings" (a season); testimonials; "700+ reviews" |
| `people` Real people | names at least one real person who works there (owner, founder, staff), in text, image alt, or schema founder / employee / Person | customer names in testimonials; "About us"; "Google Partner"; "Meet the team" with no name |
| `credentials` Credentials | shows a licence, certification, accreditation, award, ranking (Inc. 5000), partner status (Google Partner), membership (BBB), degree letters (DDS, CPA, Esq.). Text, alt or a telling image file name. Since 2026-10-02 a founding year or years in business is not a credential here (it is `track`; Findability's own rule still counts it) | "We're the best"; "since 1998"; "30 years of experience" |
| `trade` What you do | says in plain words what kind of business it is (plumber, law firm, digital marketing agency, bakery) | only a brand name |
| `about` About page | links to a page on the same site about the business or its people (About, Our story, Team, Company, Meet the doctor, Our firm) | a LinkedIn "about" link |
| `address` How to reach you | shows a phone number (text or `tel:` link) or a street address | a city alone; email alone; a form alone; schema only |
| `reviews` Reviews on your site | shows customer reviews: quoted customer words, a star rating, a review count, or a review widget, on the homepage or on the site's own reviews page the check read | "Reviews" as a menu word only |
| `reviewSites` Links to your reviews | links (or embeds, or lists in schema `sameAs`) the business's own profile on an independent review site: a Google Business Profile listing, Yelp, BBB, Clutch, G2, Capterra, UpCity, DesignRush, Trustpilot, Healthgrades, Avvo, Houzz, Angi… | Facebook / LinkedIn / Instagram; a Google Maps link to a street address; "906 Google reviews" with no link |
| `https` Secure site | final address starts with `https://` | |
| `schema` Business details for Google | has JSON-LD that parses, with a top-level (or `@graph`) entry of an Organization-family type: Organization, LocalBusiness or any subtype (ProfessionalService, Dentist, Attorney, HVACBusiness, AutoRepair, Bakery…), or Person for a one-person business. The entry names the business as the page does and has a url on this site, a sameAs, a phone or an address (since 2026-10-02, SEO panel rounds 4–5) | WebSite / WebPage / BreadcrumbList only; a Person or Organization only as an article's author or publisher; a block that doesn't parse (a `//` comment, stray text) |

**About page (since 2026-10-02):** for `people`, `credentials` and `track`, "the homepage" means the homepage **or** the About page the check reads (it reads one when the homepage misses any of the three). Those cells were first labelled from the homepage, then every "no" was judged again from the saved About page by a blind labeller; a "yes" there turns the label to `true` (its `why` starts "About page:").

Limits: images are judged by alt, title and file name only (no pixels). Numbers filled in by JavaScript are not in the saved page, so they count as absent. The labels for the 14 agencies started from the hand check of 2026-10-02 (`drafts/research/agency-trust-signals.md`, report https://claude.ai/artifact/8KAMpDcbeCdpeNbi5c4rDu); every site was then re-labelled blind against this rubric and the two compared.

Added 2026-10-02 (SEO panel final spec):

| Check | Yes when | Not when |
|---|---|---|
| `focus` Focus: offer pages | the homepage links 3+ separate same-site pages, one per offering: services, products, practice areas, treatments, classes, menu or product categories, SaaS features | one "Services" page; anchors on one page; blog posts, case studies, locations, team bios |
| `seen` Seen elsewhere | links (or JSON-LD sameAs) to 1+ outside places that list, feature or recognise the business: press articles, podcasts, associations, chambers, best-of lists, directories, LinkedIn company page, Crunchbase, partner directories | review sites (those are `reviewSites`); social profiles; the business's own podcast; logos with no link |

Added 2026-11-19 (engine round 3, research #4 and #8). These two are read by `b2b-signals.ts` (SGM's "A direct ask" and "Read as"), not by the Authority Check, and are scored beside it.

| Check | Yes when | Not when |
|---|---|---|
| `ask` A direct ask | the homepage has a link, button or lead form a ready buyer clicks to start buying, by its words or where it goes: book / schedule a call, consultation, appointment, visit or service; get / request a quote, estimate, proposal, demo or trial; "Start a project", "Get started", "Let's talk", "Tell us about your project", a button or link whose words start with "Get in touch" (since 2026-12-05, Chris); "Call now" (a `tel:` link with call words); a meeting-booking link (Calendly, HubSpot meetings…); a lead form whose heading asks ("Get your free quote"). Software: sign up / start free. Store (`siteType` ecommerce): Shop now, Shop all, Add to cart, Buy now, Order online, or a link to the shop or collections. Restaurant: Order online, Reserve a table | only "Contact us" / a Contact page (the softer next step, scored apart); a bare phone number or email; a newsletter sign-up; a free guide, e-book, webinar or tool; "Learn more", "Read more", "Our services"; log in only |
| `siteType` What the site is | a string, not true / false: `"service"` (sells a service: local business, practice, firm, agency, studio, restaurant), `"ecommerce"` (the homepage's main job is selling products online: a product grid, prices, add to cart, a cart), `"saas"` (sells software or an app people sign up for: plans, sign up, log in, an app link). A service business with a small side shop (gift cards, a few products) is `"service"`. `null` when the page does both about equally. | |

`ask` is scored against the labelled `siteType` (a store's shop ask counts, a service site's needs a direct ask), so an `ask` miss is never a site-type miss in disguise. `siteType` is scored as "store or software found": right = same type; a wrong type or a store read as service is wrong; unclear has its own column.

Added 2026-11-30 (button-first CTA, backlog Next; Chris picked option 1: label from the saved code only, test the browser look on our own sites). Read the page with `npx tsx scripts/ac-fixtures.mts buttons <domain>` (every link and button in page order, not ranked) beside `digest`.

**Main CTA:** the one button a first-time visitor reads as "the next step" on this homepage. Judge it the way a person looking at the page would, from the code:

1. **It looks like a button**, not a text link: a `<button>`, a submit, `role="button"`, a class with btn / button / cta (any case, `heroButton`, `elementor-button`, `sqs-block-button`), a `data-*cta*` mark, or page CSS that gives it a fill or border. A plain text link counts only when nothing on the page looks like a button.
2. **Not chrome:** plain menu links, footer, legal, cookie, login / account, cart icon, social and skip links never count. A button-styled item in the header (a "Book now" pill) **does** count: it is the site's own pick for the ask.
3. **Pick by weight**, in this order: in the first screen (hero or header) → repeats down the page (same words or same place) → goes somewhere that starts buying (form, checkout, cart, booking tool, sign-up, quote page, shop) → bigger (hero over a small card button).
4. **Words do not pick it.** A big "Learn more" hero button with no other button is the main CTA; it is just not clear.

Chris's review of the close calls (2026-11-30) sharpened 1 and 3:

- **Hero beats header.** A button in the hero outranks a header or menu button for a first-time visitor (mtviewroofing.com: hero "Request a Quote" over header "Call Now"). A header button wins only when it goes clearly further toward buying than the hero's (victoriousseo.com: header "Book a Call" to a booking page over hero "Get pricing", which only scrolls).
- **Biggest and clearest wins over "is it a button".** A large, clear step in its own panel beats a small link that the code happens to style (the BloomNation flower shops: "Join Now" in the rewards panel over "See all flowers").
- **A weak CTA is still the CTA.** When the main step is there but poor ("Contact Us" with no stronger ask), keep it as `cta` with `ctaClear: false` (half points); `null` only when nothing works as a next step (davesmithauto.net, farwestvet.com).
- Buttons that only a script adds, or that came after the page was saved, are still labelled as Chris sees them, with "NOT in the saved code" in `why.cta`: the code engine cannot find them, the browser read can.

| Field | Value |
|---|---|
| `cta` | the button's words as shown (trimmed), or `null` when nothing looks like a button and no text link works as the next step |
| `ctaGoes` | where it leads: `form` (a lead form on this page or a contact / quote page with a form), `booking` (Calendly, Acuity, a booking page), `checkout` (cart, buy, add to cart), `shop` (shop or collection page), `signup` (sign up, start free, app), `locations` (a location picker: pick your city or store first, then the local site), `call` (`tel:`), `contact` (a contact page with no form seen, or `mailto:`), `info` (a services, about or other read-more page), `other`; `null` when `cta` is `null` |
| `ctaClear` | `true` when the words say what happens next for a buyer (Book a free call, Get a quote, Shop the sale, Start free trial, Call now); `false` when they do not (Learn more, Let's go, Discover, Click here, a brand slogan); `null` when `cta` is `null` |

Close calls go in `why.cta` starting "close call". Two buttons side by side in the hero ("Get a quote" · "Our work"): pick the one that goes further toward buying. A store whose hero says "Shop now": that is the CTA (`shop`, clear). A site whose only button is a chat bubble: `null` (the chat box is the softer contact, scored apart).

**Location picker (Chris, 2026-11-30, binbath.com):** when the homepage's first step is choosing a location (a list of cities, a store finder, "Select your location") and that leads to each location's own page, the picker IS the main CTA, even as plain text links: `cta` = "Pick a location" (or the picker's own words when it has them), `ctaGoes` = `locations`, `ctaClear` = `true` when the visitor can see what they pick (the cities are named, or the words say "choose your location").
