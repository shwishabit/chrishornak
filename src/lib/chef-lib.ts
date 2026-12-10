/* ── Chef: shared types + pure helpers (no server imports, safe in client components) ──
 * The blob shape is written by .agent/scripts/chef-sync.mjs on Chris's PC.
 * Every number here is an ESTIMATE of food. Nothing in this file talks about insulin.
 * ─────────────────────────────────────────────────────────────────────── */

export interface ChefIng { name: string; amount: string; qty: number | null; qtyMax: number | null; unit: string }
export interface ChefMealPart { name: string; text: string; g: number | null }
export interface ChefMeal {
  id: string; n: number; name: string; section: string; recipe: string | null
  carbs: number | null; carbsMax: number | null; carbsNote: string
  parts: ChefMealPart[]; protein: string; kcal: string; flags?: string; summary?: string; md: string
}
export interface ChefNutRow { part: string; text: string; g: number | null; total: boolean }
export interface ChefRecipe {
  slug: string; title: string; servings: number; intro: string
  ingredients: ChefIng[]; method: { text: string; why: string }[]
  nutrition: ChefNutRow[] | null; nutritionTitle?: string; nutritionNote: string
  sections: { title: string; md: string }[]
}
export interface ChefWeigh { date: string; weight: number; avg: string; note: string }
export interface ChefBlob {
  generated_at: string
  meals: ChefMeal[]
  recipes: ChefRecipe[]
  profile: { title: string; sections: { title: string; md: string }[] }
  aldi: { section: string; header: string[]; rows: string[][] }[]
  staples: { item: string; amount: string; aisle: string }[]
  weighIns: ChefWeigh[]
}
export interface ChefTrip { picks: string[]; ticks: string[]; startedAt: string }

// ── Quantities ────────────────────────────────────────────────────────────
const FRACS: [number, string][] = [[0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]

/** 1.5 -> "1½", 0.25 -> "¼", 2 -> "2", 2.37 -> "2.4". */
export function fmtQty(n: number): string {
  if (!isFinite(n)) return ''
  const whole = Math.floor(n + 1e-9)
  const frac = n - whole
  if (frac < 0.04) return String(whole)
  for (const [v, ch] of FRACS) if (Math.abs(frac - v) < 0.04) return (whole ? String(whole) : '') + ch
  if (frac > 0.96) return String(whole + 1)
  return String(Math.round(n * 10) / 10)
}

const VULGAR: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
const NUM = '(?:\\d+\\s*[½¼¾⅓⅔⅛]|\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?|[½¼¾⅓⅔⅛])'
export function toNum(s: string): number {
  s = s.trim()
  let m: RegExpExecArray | null
  if ((m = /^(\d+)\s*([½¼¾⅓⅔⅛])$/.exec(s))) return +m[1] + VULGAR[m[2]]
  if ((m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s))) return +m[1] + +m[2] / +m[3]
  if ((m = /^(\d+)\/(\d+)$/.exec(s))) return +m[1] / +m[2]
  if (VULGAR[s] != null) return VULGAR[s]
  return parseFloat(s)
}
const LEAD = new RegExp(`^(\\s*)(${NUM})(?:(\\s*[–-]\\s*)(${NUM}))?`)
const PLURAL: Record<string, string> = { cup: 'cups', can: 'cans', clove: 'cloves', stalk: 'stalks', slice: 'slices', pinch: 'pinches', stick: 'sticks' }

/** Scale the leading number (or range) of an amount string. null = not parseable (keep as written). */
export function scaleAmount(amount: string, mult: number): string | null {
  const clean = amount.replace(/\*\*/g, '')
  const m = LEAD.exec(clean)
  if (!m) return null
  const a = toNum(m[2]) * mult
  const b = m[4] ? toNum(m[4]) * mult : null
  if (!isFinite(a)) return null
  let rest = clean.slice(m[0].length)
  if (a > 1.001 || (b && b > 1.001)) rest = rest.replace(/^(\s*)([A-Za-z]+)/, (all, sp, w) => (PLURAL[w.toLowerCase()] ? sp + PLURAL[w.toLowerCase()] : all))
  return fmtQty(a) + (b != null ? '–' + fmtQty(b) : '') + rest
}

// ── Store list ────────────────────────────────────────────────────────────
export const AISLES = ['Produce', 'Bakery', 'Meat and fish', 'Dairy and eggs', 'Pantry', 'Frozen', 'Other'] as const
export type Aisle = (typeof AISLES)[number]

const BRANDS = ['burman', 'season', 'seasons choice', 'simply nature', 'friendly farms', 'kirkwood', 'happy harvest', 'park street deli', 'park street', 'northern catch', 'earthly grains', "l'oven fresh", 'happy farms', 'cheese club', 'casa mamita', 'fremont', 'maruchan', 'huy fong', 'little yellows', 'season brand', 'goldhen', 'little salad bar', 'southern grove', 'usda', 'aldi']
const DROP = new Set(['nonfat', 'lowfat', 'plain', 'wild', 'caught', 'thai', 'steamed', 'frozen', 'fresh', 'raw', 'dry', 'reduced', 'sodium', 'small', 'curd', 'organic', 'grass', 'fed', 'diced', 'sliced', 'chopped', 'dried', 'ground', 'large', 'brown', 'whole', 'a', 'the', 'of', 'in', 'water', 'cut', 'spicy', 'mini', 'cup', 'cups', 'pack', 'fillets', 'fillet', 'steak', 'steaks', 'spears', 'florets', 'medium'])

function singular(w: string): string {
  if (w.length > 4 && /(oes)$/.test(w)) return w.slice(0, -2)
  if (w.length > 3 && /ies$/.test(w)) return w.slice(0, -3) + 'y'
  if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1)
  return w
}

/** Shopping name as shown: no parentheses, nothing after a comma or " or ". */
export function cleanName(raw: string): string {
  let s = raw.replace(/\*\*/g, '').replace(/\([^)]*\)/g, ' ')
  s = s.replace(/^[A-C]\.\s+/, '').replace(/^[^:]{1,20}:\s+(?=\S)/, '')
  s = s.split(',')[0]
  // "Chili powder or crushed red pepper" -> first choice; "Lemon or lime juice" (one word before "or") stays whole.
  if (/\s+or\s+/i.test(s) && s.split(/\s+or\s+/i)[0].trim().split(' ').length > 1) s = s.split(/\s+or\s+/i)[0]
  return s.replace(/\s+/g, ' ').replace(/[:\s]+$/, '').trim()
}

export function normKey(raw: string): string {
  let s = cleanName(raw).toLowerCase().replace(/[’']/g, "'")
  for (const b of BRANDS) s = s.replace(new RegExp(`\\b${b}'?s?\\b`, 'g'), ' ')
  const words = s.split(/[^a-z]+/).filter(Boolean).filter((w) => !DROP.has(w) || w === 'cooked').map(singular)
  return words.join(' ')
}

const A_RULES: [Aisle, RegExp][] = [
  ['Frozen', /\bfrozen\b/],
  ['Pantry', /\b(crushed|canned|jar|powder|paste|sauce|sriracha|vinegar|oil|salt|pepper flakes|crushed red pepper|black pepper|cumin|turmeric|paprika|oregano|thyme|bay|cinnamon|spice|seasoning|mayo|mustard|ketchup|salsa|rotel|diced tomato.*chilies|honey|syrup|sugar|corn ?starch|flour|rice|pasta|penne|elbow|noodle|ramen|quinoa|oat|peanut butter|almond|nut|sesame|tuna|salmon|sardine|hummus|broth|stock|bean|chickpea|lentil|pickle|chili garlic|hot sauce|soy)\b/],
  ['Meat and fish', /\b(chicken|beef|turkey|steak|sirloin|pork|ahi|tilapia|shrimp|sausage|meatball|roast|bacon|ham|fish)\b/],
  ['Dairy and eggs', /\b(egg|yogurt|cheese|cottage|milk|almondmilk|butter|tzatziki|cream|tofu)\b/],
  ['Bakery', /\b(bread|bun|pita|tortilla|wrap|bagel|roll)\b/],
  ['Produce', /\b(onion|garlic|cucumber|tomato|lime|lemon|potato|carrot|broccoli|asparagus|spinach|lettuce|romaine|avocado|guac|guacamole|blueberr|berry|berries|banana|cilantro|jalapeno|jalapeño|celery|mushroom|ginger|pepper|green bean|apple|salad|herb)\b/],
]

export function guessAisle(name: string, rawName = ''): Aisle {
  const n = name.toLowerCase()
  if (/\b(ahi|tilapia|shrimp)\b/.test(n)) return 'Meat and fish'
  if (/\b(tuna|salmon|sardine)\b/.test(n) && !/\b(chunk|canned|can|water)\b/.test(n + ' ' + rawName.toLowerCase())) return 'Meat and fish'
  if (/\bfrozen\b/i.test(rawName)) return 'Frozen'
  for (const [a, re] of A_RULES) if (re.test(n)) return a
  return 'Other'
}
function stapleAisle(a: string, name: string): Aisle {
  const x = a.toLowerCase()
  if (x.startsWith('produce')) return 'Produce'
  if (x.startsWith('dairy') || x.startsWith('egg')) return 'Dairy and eggs'
  if (x.startsWith('meat') || x.startsWith('fish') || x.startsWith('seafood')) return 'Meat and fish'
  if (x.startsWith('pantry')) return 'Pantry'
  if (x.startsWith('frozen')) return 'Frozen'
  if (x.startsWith('bakery') || x.startsWith('bread')) return 'Bakery'
  return guessAisle(name.toLowerCase())
}

export interface StoreItem {
  key: string
  name: string
  aisle: Aisle
  forWhat: string[]
  qtyText: string
  /** Recipe says "not on Go tos — have?": show a small check-the-cupboard hint. */
  haveCheck: boolean
}
export interface StoreGroup { aisle: Aisle; items: StoreItem[] }

interface Acc { key: string; name: string; aisle: Aisle; forWhat: string[]; sums: Map<string, number>; texts: string[]; haveCheck: boolean }

export function shortMealName(n: string): string {
  return n.replace(/\([^)]*\)/g, '').split(',')[0].replace(/\s+/g, ' ').trim()
}

/** Is `a` a looser spelling of `b`? (same item, one name longer). */
function sameThing(a: string, b: string): boolean {
  if (a === b) return true
  if (!a || !b || a.includes('cooked') !== b.includes('cooked')) return false
  const [s, l] = a.split(' ').length <= b.split(' ').length ? [a, b] : [b, a]
  const sw = s.split(' '), lw = l.split(' ')
  if (!sw.every((w) => lw.includes(w))) return false
  return sw[sw.length - 1] === lw[lw.length - 1] || l.startsWith(s + ' ')
}

export function buildStore(blob: ChefBlob, picks: string[]): StoreGroup[] {
  const accs: Acc[] = []
  const add = (rawName: string, amount: string, qty: number | null, unit: string, forWhat: string, aisle?: Aisle) => {
    const name = cleanName(rawName)
    if (!name) return
    const key = normKey(rawName)
    if (!key || key === 'water' || /^cold water$/i.test(name)) return
    const have = /not on go tos/i.test(rawName + ' ' + amount)
    let a = accs.find((x) => sameThing(x.key, key))
    if (!a) {
      a = { key, name, aisle: aisle ?? guessAisle(key, rawName), forWhat: [], sums: new Map(), texts: [], haveCheck: have }
      accs.push(a)
    } else if (!have) a.haveCheck = false
    if (!a.forWhat.includes(forWhat)) a.forWhat.push(forWhat)
    if (qty != null) a.sums.set(unit, (a.sums.get(unit) ?? 0) + qty)
    else {
      const t = amount.replace(/\*\*/g, '').split(/\.\s/)[0].replace(/\.$/, '').trim()
      if (t && !a.texts.includes(t)) a.texts.push(t)
    }
  }
  for (const id of picks) {
    const meal = blob.meals.find((m) => m.id === id)
    if (!meal) continue
    const rec = blob.recipes.find((r) => r.slug === meal.recipe)
    if (!rec) continue
    const label = shortMealName(meal.name)
    for (const i of rec.ingredients) {
      if (/:$/.test(i.name.trim()) && !i.amount) continue
      add(i.name, i.amount, i.qty, i.unit, label)
    }
  }
  for (const s of blob.staples) add(s.item, s.amount, null, '', 'staples', stapleAisle(s.aisle, s.item))

  const items: StoreItem[] = accs.map((a) => {
    const parts: string[] = []
    for (const [u, q] of a.sums) parts.push(`${fmtQty(q)}${u ? ' ' + (q > 1.001 && PLURAL[u] ? PLURAL[u] : u === 'tbsp' ? 'Tbsp' : u) : ''}`)
    parts.push(...a.texts)
    return { key: 'i:' + a.key, name: a.name, aisle: a.aisle, forWhat: a.forWhat, qtyText: parts.join(' + '), haveCheck: a.haveCheck }
  })
  return AISLES.map((aisle) => ({ aisle, items: items.filter((i) => i.aisle === aisle).sort((x, y) => x.name.localeCompare(y.name)) })).filter((g) => g.items.length)
}

// ── Misc ──────────────────────────────────────────────────────────────────
export function relTime(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  if (s < 90) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 36) return `${h} hour${h === 1 ? '' : 's'} ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}

/** Short heading for a profile section: drop "— READ BEFORE…" and "(formula…)" tails. */
export function sectionLabel(t: string): string {
  return t.replace(/\s+[—–]\s+.*$/, '').replace(/\s*\([^)]*\)/g, '').trim()
}
