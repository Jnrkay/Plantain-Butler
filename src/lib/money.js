// The money engine: pots, wallets, bills and money in and out, worked out from what was logged.
//
// Balances are never stored. Each wallet and pot has an opening amount and a moment it was
// opened; everything logged after that moment (and dated on or after that day) moves it.
// "Everything else" holds whatever is in the wallets but not in another pot.
//
// Savings: a wallet marked as savings (treasury bills, a fund, a fixed deposit) belongs to a
// Savings pot. That pot holds the wallet's whole balance plus anything set aside elsewhere.
//
// Amounts are kept in cedis ("base") so pots can be added up; a wallet keeps its own currency.
import { CURRENCIES } from './currencies'
import { CATEGORIES } from './constants'
import { uid } from './utils'

export const BASE = 'GHS'

/* ---------- pots ---------- */
export const KIND = {
  supplies: { n: 'House supplies', type: 'stock', noun: 'Stock', ic: 'groceries', want: 3200, cats: [...CATEGORIES] },
  home: { n: 'Home and bills', type: 'due', noun: 'Bills', ic: 'bills', want: 5600, cats: ['Rent', 'Power and water', 'Internet and TV', 'House help', 'Repairs'] },
  car: { n: 'Getting around', type: 'due', noun: 'Upkeep', ic: 'car', want: 1800, cats: ['Fuel', 'Car care', 'Insurance and papers', 'Rides'] },
  family: { n: 'Family', type: 'due', noun: 'Due', ic: 'family', want: 1600, cats: ['School', 'Health', 'Activities'] },
  giving: { n: 'Giving', type: 'due', noun: 'Pledges', ic: 'church', want: 2300, cats: ['Church', 'Family support', 'Funerals and weddings'] },
  other: { n: 'Everything else', type: 'plain', noun: '', ic: 'other', want: 700, cats: [] },
  daily: { n: 'Day to day', type: 'plain', noun: '', ic: 'eating', want: 900, cats: ['Eating out', 'Rides', 'Clothes'] },
  subs: { n: 'Subscriptions', type: 'due', noun: 'Plans', ic: 'subs', want: 500, cats: ['Apps', 'Phone and data'] },
  save: { n: 'Savings', type: 'plain', noun: '', ic: 'save', want: 800, cats: ['Emergency', 'Big buys'] },
  own: { n: '', type: 'plain', noun: 'Due', ic: 'other', want: 0, cats: [] },
}
export const PRESETS = { household: ['supplies', 'home', 'car', 'family', 'giving', 'save', 'other'], personal: ['daily', 'subs', 'save', 'other'] }
export const potIcon = (p) => KIND[p?.kind]?.ic || 'other'
export const potNoun = (p) => KIND[p?.kind]?.noun || 'Due'
export const potCats = (p) => (p?.kind === 'supplies' ? CATEGORIES : p?.categories || [])

/* ---------- numbers and dates ---------- */
export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
export const sumOf = (l, f) => l.reduce((s, x) => s + f(x), 0)
export const M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
export const MONTHS = 'January February March April May June July August September October November December'.split(' ')
const pad = (n) => String(n).padStart(2, '0')
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const at = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12) }
export const daysTo = (s, now) => Math.round((at(s) - at(now)) / 864e5)
export const plusDays = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d) }
export const localDay = (stamp) => iso(new Date(stamp))
export const today = () => iso(new Date())
export const dayLabel = (s, now) => { const n = daysTo(s, now), d = at(s); return n === 0 ? 'Today' : `${d.getDate()} ${M[d.getMonth()]}${d.getFullYear() !== at(now).getFullYear() ? ` ${d.getFullYear()}` : ''}` }
export const many = (n, one, more) => `${n} ${n === 1 ? one : more || `${one}s`}`
export const firstWord = (n) => String(n || '').trim().split(/\s+/)[0]

/* ---------- currencies ---------- */
export const curName = (c) => CURRENCIES[c]?.[0] || c
export const staticRates = () => Object.fromEntries(Object.entries(CURRENCIES).map(([c, v]) => [c, v[1]]))
const SYM = { GHS: '₵', XOF: 'CFA', XAF: 'CFA', KES: 'KSh', MAD: 'DH' }
export const symbolOf = (c) => {
  if (SYM[c]) return SYM[c]
  try { return new Intl.NumberFormat('en', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).formatToParts(1).find((p) => p.type === 'currency').value } catch { return c }
}
export const plain = (a) => Math.abs(a).toLocaleString('en-GB', { minimumFractionDigits: r2(a) % 1 ? 2 : 0, maximumFractionDigits: 2 })
export const fixed2 = (a) => Math.abs(a).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const HIDDEN = '****'

// Everything a screen needs to write an amount, in the person's own currency
export function formatter({ main = BASE, rates, hide = false }) {
  const rate = rates[main] || 1
  const toMain = (a) => r2(a / rate), toBase = (a) => (Number(a) || 0) * rate
  const sign = (a) => (a < 0 ? '−' : '')
  return {
    main, rates, hide, toMain, toBase,
    of: (a, c) => (hide ? `${c} ${HIDDEN}` : `${sign(r2(a))}${c} ${plain(a)}`),                             // in a named currency
    money: (a) => (hide ? `${main} ${HIDDEN}` : `${sign(toMain(a))}${main} ${plain(toMain(a))}`),           // GHS 1,204.50
    round: (a) => (hide ? `${main} ${HIDDEN}` : `${sign(Math.round(toMain(a)))}${main} ${Math.round(Math.abs(toMain(a))).toLocaleString('en-GB')}`),
    figure: (a) => (hide ? HIDDEN : Math.round(toMain(a)).toLocaleString('en-GB')),
    full: (a) => (hide ? HIDDEN : `${sign(toMain(a))}${fixed2(toMain(a))}`),                                 // 1,204.50, no currency
  }
}

/* ---------- balances ---------- */
const after = (x, box) => Date.parse(x.loggedAt || 0) >= Date.parse(box.openedAt) && x.date >= localDay(box.openedAt)

export function buildMoney({ pots = [], wallets = [], entries = [], bills = [], transactions = [], rates, budget = 0, now = today(), remindDays = 3, savings = {}, goals = {} }) {
  const W = [...wallets].sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1))
  const P = [...pots].sort((a, b) => (a.kind === 'other') - (b.kind === 'other') || a.sort - b.sort || (a.id < b.id ? -1 : 1))
  const other = P.find((p) => p.kind === 'other'), supplies = P.find((p) => p.kind === 'supplies')
  const potIds = new Set(P.map((p) => p.id)), rate = (c) => rates[c] || 1
  const home = (id) => (id && potIds.has(id) ? id : other?.id || null)
  const first = W[0]
  const saves = P.filter((p) => p.kind === 'save')
  const heldIn = Object.fromEntries(W.filter((w) => savings[w.id] && saves.length).map((w) => [w.id, (saves.find((p) => p.id === savings[w.id]) || saves[0]).id]))

  // One list of payments, whichever table they live in
  const tx = []
  for (const t of transactions) {
    const base = r2((Number(t.price) || 0) * (Number(t.qty) || 1)), walletId = t.walletId || first?.id || null, w = W.find((x) => x.id === walletId)
    tx.push({
      id: `s:${t.id}`, src: 'shop', ref: t, title: t.item, base, walletId, potId: supplies?.id || other?.id || null,
      amount: t.paid ?? r2(base / rate(w?.currency || BASE)), currency: w?.currency || BASE,
      category: t.category && t.category !== 'Other' ? t.category : '', store: t.store || '', qty: Number(t.qty) || 1,
      date: t.date, loggedAt: t.createdAt || `${t.date}T00:00:00Z`, by: t.createdBy || null, in: false,
    })
  }
  for (const e of entries) {
    if (e.kind !== 'out' && e.kind !== 'in') continue
    tx.push({
      id: `e:${e.id}`, src: 'entry', ref: e, title: e.title, base: Number(e.base) || 0, amount: Number(e.amount) || 0, currency: e.currency,
      walletId: e.walletId, potId: e.kind === 'in' ? null : home(e.potId), category: e.category || '', store: e.store || '', qty: 1, oneOff: !!e.oneOff,
      date: e.date, loggedAt: e.loggedAt, by: e.createdBy || null, in: e.kind === 'in',
    })
  }
  tx.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.loggedAt < b.loggedAt ? 1 : -1))

  const mk = now.slice(0, 7)
  const outs = W.map((w) => {
    let bal = Number(w.opening) || 0, spent = 0
    for (const t of tx) {
      if (t.walletId !== w.id) continue
      if (after(t, w)) bal += t.in ? t.amount : -t.amount
      if (!t.in && t.date.slice(0, 7) === mk) spent += t.amount
    }
    for (const e of entries) {
      if (e.kind !== 'swap' || !after(e, w)) continue
      if (e.walletId === w.id) bal -= Number(e.amount) || 0
      if (e.toWalletId === w.id) bal += Number(e.toAmount) || 0
    }
    return { ...w, balance: r2(bal), spent: r2(spent), base: r2(bal * rate(w.currency)), saves: heldIn[w.id] || null }
  })
  const total = r2(sumOf(outs, (w) => w.base))

  const monthTx = tx.filter((t) => t.date.slice(0, 7) === mk)
  // What went into a savings pot this month, less what came back out
  const addedTo = (p, held) => {
    const own = new Set(held.map((w) => w.id)); let sum = 0
    for (const e of entries) {
      if (e.date.slice(0, 7) !== mk) continue
      const base = Number(e.base) || 0
      if (e.kind === 'move') sum += (e.toPotId === p.id ? base : 0) - (e.potId === p.id ? base : 0)
      else if (e.kind === 'swap') sum += (own.has(e.toWalletId) ? base : 0) - (own.has(e.walletId) ? base : 0)
      else if (e.kind === 'in' && own.has(e.walletId)) sum += base
    }
    return r2(sum)
  }
  const pw = P.map((p) => {
    const mine = monthTx.filter((t) => !t.in && t.potId === p.id)
    let bal = Number(p.opening) || 0
    if (p.kind !== 'other') {
      // A payment out of one of the pot's own wallets has already left that wallet's balance
      for (const t of tx) if (!t.in && t.potId === p.id && heldIn[t.walletId] !== p.id && after(t, p)) bal -= t.base
      for (const e of entries) {
        if (e.kind !== 'move' || !after(e, p)) continue
        if (e.potId === p.id) bal -= Number(e.base) || 0
        if (e.toPotId === p.id) bal += Number(e.base) || 0
      }
    }
    const held = outs.filter((w) => w.saves === p.id), aside = r2(bal)
    return { ...p, plan: p.kind === 'supplies' ? budget || p.plan || 0 : p.plan || 0, balance: r2(bal + sumOf(held, (w) => w.base)), month: mine, spent: r2(sumOf(mine, (t) => t.base)), ...(p.kind === 'save' ? { held, aside, goal: Number(goals[p.id]) || 0, added: addedTo(p, held) } : {}) }
  })
  const rest = pw.find((p) => p.kind === 'other')
  if (rest) rest.balance = r2(total - sumOf(pw.filter((p) => p !== rest), (p) => p.balance))

  // Bills, soonest first, and what each pot is short by
  const B = bills.map((b) => ({ ...b, n: daysTo(b.due, now), potId: home(b.potId) })).sort((a, b) => a.n - b.n || (a.name < b.name ? -1 : 1))
  B.forEach((b) => { const p = pw.find((x) => x.id === b.potId); b.short = p && b.amount > p.balance + 0.004 ? r2(b.amount - p.balance) : 0 })
  pw.forEach((p) => {
    p.bills = B.filter((b) => b.potId === p.id)
    const late = p.bills.find((b) => b.n < 0), lack = p.bills.find((b) => b.n <= 30 && b.amount && b.short), soon = p.bills.find((b) => b.n <= remindDays)
    p.alert = p.balance < -0.004 ? { over: true } : late ? { late: true, bill: late } : lack ? { short: lack.short, bill: lack } : soon ? { due: soon.due, bill: soon } : null
  })

  return {
    now, remindDays, wallets: outs, payFrom: outs.some((w) => !w.saves) ? outs.filter((w) => !w.saves) : outs, pots: pw, bills: B, tx, monthTx, total,
    pot: (id) => pw.find((p) => p.id === id), wallet: (id) => outs.find((w) => w.id === id), other: rest, supplies: pw.find((p) => p.kind === 'supplies'),
    spent: r2(sumOf(monthTx.filter((t) => !t.in), (t) => t.base)), earned: r2(sumOf(monthTx.filter((t) => t.in), (t) => t.base)),
  }
}

/* ---------- bills on a calendar ---------- */
const monthDay = (y, m, day) => iso(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()), 12))
export const nextDue = (b) => {
  const d = at(b.due)
  return monthDay(d.getFullYear() + (b.repeats === 'year' ? 1 : 0), d.getMonth() + (b.repeats === 'year' ? 0 : 1), b.day || d.getDate())
}
// Every time a bill falls in a month: the next one is real, later ones are repeats
export function billsIn(bills, y, m) {
  const o = []
  for (const b of bills) {
    const d = at(b.due), k = (y - d.getFullYear()) * 12 + m - d.getMonth()
    if (k === 0) o.push({ b, date: b.due })
    else if (k > 0 && (b.repeats === 'month' || (b.repeats === 'year' && k % 12 === 0))) o.push({ b, date: monthDay(y, m, b.day || d.getDate()), repeat: true })
  }
  return o.sort((a, b) => (a.date < b.date ? -1 : 1))
}

/* ---------- money in and out over time ---------- */
export function months(money) {
  const g = {}, end = at(money.now).getFullYear() * 12 + at(money.now).getMonth()
  for (const t of money.tx) { const k = +t.date.slice(0, 4) * 12 + +t.date.slice(5, 7) - 1; (g[k] ||= [0, 0])[t.in ? 0 : 1] += t.base }
  const from = Math.min(end, ...Object.keys(g).map(Number)), o = []
  for (let k = from; k <= end; k++) o.push({ y: Math.floor(k / 12), m: k % 12, in: r2(g[k]?.[0]), out: r2(g[k]?.[1]) })
  return o
}
export function ranges(money) {
  const all = months(money), years = [...new Set(all.map((q) => q.y))].reverse()
  return [['1', 'This month'], ...(all.length > 1 ? [['3', '3 months']] : []), ...(all.length > 3 ? [['6', '6 months']] : []), ...(all.length > 6 ? [['12', '12 months']] : []), ...(all.length > 12 ? [...years.map((y) => [`y${y}`, String(y)]), ['all', 'All time']] : [])]
}
export function series(money, range) {
  const now = at(money.now)
  if (range === '1') {
    const len = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(); let i = 0, o = 0
    return Array.from({ length: now.getDate() }, (_, k) => {
      for (const t of money.monthTx) if (+t.date.slice(8, 10) === k + 1) t.in ? (i += t.base) : (o += t.base)
      return { label: k + 1 === now.getDate() ? 'Today' : `Up to ${k + 1} ${M[now.getMonth()]}`, in: i, out: o, x: k / (len - 1) }
    })
  }
  const all = months(money), l = range === 'all' ? all : range[0] === 'y' ? all.filter((q) => q.y === +range.slice(1)) : all.slice(-range)
  const span = l.length && l[0].y !== now.getFullYear()
  return l.map((q, k) => ({ ...q, label: M[q.m] + (span ? ` ${q.y}` : ''), x: l.length > 1 ? k / (l.length - 1) : 0.5 }))
}

/* ---------- what this home usually pays for ---------- */
export function habits(money, { potId, income = false } = {}) {
  const g = {}
  for (const t of money.tx) {
    if (t.in !== income || t.oneOff || !t.title || (potId && t.potId !== potId)) continue
    const k = t.title.toLowerCase(), d = -daysTo(t.date, money.now), o = (g[k] ||= { title: t.title, n: 0, lo: 1e9, hi: 0 })
    o.n++; o.hi = Math.max(o.hi, d)
    if (d < o.lo) Object.assign(o, { lo: d, base: t.base, amount: t.amount, currency: t.currency, potId: t.potId, category: t.category, walletId: t.walletId, store: t.store })
  }
  return Object.values(g).map((o) => ({ ...o, due: o.n > 1 && o.hi > o.lo ? Math.min(1.5, o.lo / ((o.hi - o.lo) / (o.n - 1))) : 0 }))
    .sort((a, b) => (b.n > 1) - (a.n > 1) || (b.due + b.n * 0.04) - (a.due + a.n * 0.04) || a.lo - b.lo)
}
export const recall = (money, name) => { const n = String(name || '').trim().toLowerCase(); return n.length > 1 ? habits(money).find((h) => h.title.toLowerCase() === n) : null }

// The same payment in three months running looks like a bill. `not` is what they said no to.
export function regulars(money, not = []) {
  const g = {}, no = new Set([...not.map((x) => x.toLowerCase()), ...money.bills.map((b) => b.name.toLowerCase())]), mk = (s) => +s.slice(0, 4) * 12 + +s.slice(5, 7)
  for (const t of money.tx) if (!t.in && !t.oneOff && t.title && t.potId !== money.supplies?.id && !no.has(t.title.toLowerCase())) (g[t.title.toLowerCase()] ||= []).push(t)
  return Object.values(g).filter((l) => {
    const last = l[0], end = mk(last.date), near = l.filter((t) => mk(t.date) > end - 3)
    return -daysTo(last.date, money.now) < 45 && new Set(near.map((t) => mk(t.date))).size === 3 && near.length <= 4 && !last.ref.billId && near.every((t) => Math.abs(t.base - last.base) <= last.base * 0.15)
  }).slice(0, 3).map(([t]) => {
    const day = at(t.date).getDate(); let due = t.date
    while (due <= money.now) due = nextDue({ due, repeats: 'month', day })
    return { title: t.title, base: t.base, potId: t.potId, category: t.category, due, day }
  })
}
// In a pot for loose spending: a name with no category that keeps coming up
export function unsortedHabit(money, p) {
  const g = {}
  for (const t of money.tx) if (!t.in && t.potId === p.id && !t.category && t.title && t.title !== p.name && -daysTo(t.date, money.now) <= 100) { const o = (g[t.title.toLowerCase()] ||= { title: t.title, n: 0, since: t.date }); o.n++; o.since = t.date }
  return Object.values(g).filter((o) => o.n > 2).sort((a, b) => b.n - a.n)[0] || null
}

/* ---------- reading plain words: find a pot and a category ---------- */
const WORDS = [
  [/bolt food|glovo|pizza|\bkfc\b|papaye|burger/, 'daily', 'Eating out', true], [/life insur|prudential|loan/, 'other', '', true],
  [/fuel|petrol|diesel/, 'car', 'Fuel'], [/\b(bolt|uber|yango|trotro|taxi)\b/, 'car', 'Rides'], [/mechanic|tyre|\bcar\b|parking/, 'car', 'Car care'], [/roadworthy|insurance|licen[cs]e/, 'car', 'Insurance and papers'],
  [/soap|tissue|toothpaste|dettol|shampoo|napp(y|ies)|wipes/, 'supplies', 'Toiletries'], [/omo|sunlight|bleach|detergent|cleaning/, 'supplies', 'Cleaning'], [/voltic|water pack|juice|drink/, 'supplies', 'Beverages'], [/fish|chicken|meat|eggs/, 'supplies', 'Proteins'], [/tomato|onion|plantain|vegetable|fruit/, 'supplies', 'Produce'], [/milk|yogh?urt|cheese|milo/, 'supplies', 'Dairy'], [/\brice\b|bread|gari|pasta/, 'supplies', 'Grains'], [/\boil\b|spice|salt|sugar/, 'supplies', 'Cooking Essentials'], [/grocer|market|shoprite|melcom|adez|makola|\bfood\b/, 'supplies', ''],
  [/school|fees|uniform|books/, 'family', 'School'], [/pharmacy|hospital|clinic|doctor|medicine|dentist|nhis/, 'family', 'Health'],
  [/tithe|offering|church|pledge|harvest/, 'giving', 'Church'], [/funeral|wedding/, 'giving', 'Funerals and weddings'], [/\b(mum|mom|dad|upkeep|sister|brother)\b/, 'giving', 'Family support'],
  [/\brent\b/, 'home', 'Rent'], [/\becg\b|\blight\b|power|\bwater\b|\bgas\b/, 'home', 'Power and water'], [/internet|wifi|dstv/, 'home', 'Internet and TV'], [/cleaner|house help/, 'home', 'House help'], [/plumber|repair|electrician/, 'home', 'Repairs'],
  [/netflix|chatgpt|spotify|icloud|claude/, 'subs', 'Apps'], [/data|airtime/, 'subs', 'Phone and data'], [/lunch|dinner|breakfast|restaurant/, 'daily', 'Eating out'], [/\b(bolt|uber|yango)\b/, 'daily', 'Rides'],
]
export function guess(money, words) {
  const s = String(words || '').toLowerCase()
  if (s.trim().length < 3) return null
  const named = money.pots.find((p) => p.kind !== 'other' && s.includes(p.name.toLowerCase()))
  if (named) return { pot: named, category: '' }
  for (const p of money.pots) for (const c of potCats(p)) if (c !== 'Other' && s.includes(c.toLowerCase())) return { pot: p, category: c }
  for (const [rx, kind, cat, only] of WORDS) {
    const p = rx.test(s) && money.pots.find((x) => x.kind === kind)
    if (only && !p && rx.test(s)) return null // looks like another pot's word, but isn't
    if (p) return { pot: p, category: potCats(p).includes(cat) ? cat : '' }
  }
  return null
}
export function readLine(money, line) {
  const s = String(line).toLowerCase(), m = s.replace(/,(?=\d{3})/g, '').match(/\d+(\.\d+)?/)
  const t = String(line).replace(/[\d,.]*\d/g, '').replace(/\b(i|we|spent|paid|bought|for|on|ghs|usd|cedis|dollars?|at|to|the|gh)\b/gi, ' ').replace(/[₵$]/g, '').replace(/\s+/g, ' ').trim()
  const h = recall(money, t), p = h && money.pot(h.potId), g = p ? { pot: p, category: h.category } : guess(money, s)
  return { amount: m ? +m[0] : 0, title: t ? t[0].toUpperCase() + t.slice(1) : '', pot: g?.pot, category: g?.category || '', usd: /\$|usd|dollar/.test(s) }
}

/* ---------- making rows ---------- */
export const newEntry = (x) => ({
  id: uid(), kind: 'out', title: '', amount: 0, currency: BASE, base: 0, walletId: null, toWalletId: null, toAmount: null, potId: null, toPotId: null,
  category: '', store: '', oneOff: false, billId: null, source: 'typed', date: today(), loggedAt: new Date().toISOString(), ...x,
})
export const newWallet = (x) => ({ id: uid(), name: 'Wallet', currency: BASE, opening: 0, openedAt: new Date().toISOString(), sort: 0, ...x })
const ORDER = ['supplies', 'home', 'car', 'family', 'giving', 'other', 'daily', 'subs', 'save']
// The ready-made pots have one id per account, so two people setting up at once can't make them twice
export const newPot = (kind, hid, x = {}) => ({
  id: kind === 'own' ? uid() : `${hid}:${kind}`, kind, type: KIND[kind].type, name: KIND[kind].n, plan: 0, opening: 0, openedAt: new Date().toISOString(),
  categories: kind === 'supplies' ? [] : [...KIND[kind].cats], butlerName: '', sort: Math.max(0, ORDER.indexOf(kind)), ...x,
})
