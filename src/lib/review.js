// Works out what each waiting text means for this account: which wallet, which pot, whether it is
// one half of a move between two wallets, and whether it was logged already. No UI and no saving here.
import { guess, potCats, r2, localDay } from './money'
import { likelyCurrency } from './alerts'

const NEAR = 20 * 60e3, TWICE = 30 * 60e3
const WALLET = { tcash: /telecel|t-?cash|vodafone cash/i, gtbank: /\bgt\b|gtb|gt ?world|guaranty/i, mtn: /\bmtn\b|momo/i }
const FROM = [[/^gt ?bank$/i, 'gtbank'], [/telecel|vodafone/i, 'tcash'], [/\bmtn\b|momo/i, 'mtn']]
const ms = (x) => Date.parse(x)

export const sourceOf = (sources, key) => sources.find((s) => s.source === key)
export function walletFor(m, sources, key) {
  const s = sourceOf(sources, key), mine = s?.wallet_id && m.wallet(s.wallet_id)
  if (mine) return mine
  const label = String(s?.label || '').toLowerCase(), rx = WALLET[key.split(':')[0]] || Object.values(WALLET).find((q) => q.test(label))
  return m.wallets.find((w) => { const n = w.name.toLowerCase(); return rx ? rx.test(w.name) : label && (n.includes(label) || (n.length > 3 && label.includes(n))) }) || null
}

// Already here? The same amount from the same place, within a day, typed in or scanned
function already(m, x, wallet, used) {
  const day = localDay(x.happened_at), near = (d) => Math.abs(ms(`${d}T12:00:00Z`) - ms(`${day}T12:00:00Z`)) <= 864e5
  const hit = m.tx.find((t) => t.in === (x.kind === 'in') && near(t.date) && t.ref.source !== 'text' && !String(t.ref.id).startsWith('txt-') && !used.has(t.id) && t.currency === x.currency && (!wallet || !t.walletId || t.walletId === wallet.id) && (Math.abs(t.amount - x.amount) < 0.01 || (x.fee > 0 && Math.abs(t.amount - (x.amount - x.fee)) < 0.01)))
  if (hit) { used.add(hit.id); return hit.title }
  // A scanned receipt is many lines; compare the whole shop
  if (x.kind === 'out') {
    const shops = {}
    for (const t of m.tx) if (t.src === 'shop' && !String(t.ref.id).startsWith('txt-') && near(t.date) && (!wallet || !t.walletId || t.walletId === wallet.id)) { const k = `${t.date}|${t.store}|${String(t.loggedAt).slice(0, 16)}`; (shops[k] ||= { n: 0, a: 0, store: t.store }); shops[k].n++; shops[k].a += t.amount }
    const s = Object.values(shops).find((q) => q.n > 1 && Math.abs(r2(q.a) - x.amount) < 0.01)
    if (s) return s.store || 'a shopping trip'
  }
  return ''
}

// A move typed in by hand
const movedAlready = (m, x, from, to) => (m.typedMoves || []).some((e) => Math.abs(ms(`${e.date}T12:00:00Z`) - ms(x.happened_at)) <= 1.5 * 864e5 && (Math.abs(e.amount - x.amount) < 0.01 || Math.abs(e.toAmount - x.amount) < 0.01) && (!from || e.walletId === from.id) && (!to || e.toWalletId === to.id))

// A bank can text and send an alert about one payment, and so can a card and its wallet app.
// Same direction and amount, minutes apart, from two different senders, and not from two known wallets.
const same = (m, sources, apart) => (x, y) => {
  if (x.source === y.source || x.kind !== y.kind || x.currency !== y.currency || Math.abs(ms(x.happened_at) - ms(y.happened_at)) > TWICE || apart.includes(x.id) || apart.includes(y.id)) return false
  if (!x.source.startsWith('app:') && !y.source.startsWith('app:')) return false
  const [a, b] = [x, y].map((q) => walletFor(m, sources, q.source))
  return (!a || !b || a === b) && (Math.abs(x.amount - y.amount) < 0.01 || Math.abs(x.amount - x.fee - (y.amount - y.fee)) < 0.01)
}
const detail = (x) => (x.balance != null ? 4 : 0) + (x.party ? 2 : 0) + (x.source.startsWith('app:') ? 0 : 1)

export function review({ m, items: all, sources, rules, householdId, known, apart = [] }) {
  // $ and £ belong to several countries; the wallet it left says which
  const items = all.map((x) => { const mine = walletFor(m, sources, x.source)?.currency, c = likelyCurrency(x.note, x.currency, mine); return c === x.currency ? x : { ...x, currency: c } })
  const mine = (x) => !x.household_id || x.household_id === householdId || !known.includes(x.household_id)
  const waiting = items.filter((x) => x.status === 'new' && mine(x)).sort((a, b) => ms(b.happened_at) - ms(a.happened_at)), twice = same(m, sources, apart), twins = {}, second = new Set()
  for (const x of waiting) {
    if (second.has(x.id) || twins[x.id]) continue
    const y = waiting.find((q) => q !== x && !second.has(q.id) && !twins[q.id] && twice(x, q))
    if (y) { const [keep, drop] = detail(x) >= detail(y) ? [x, y] : [y, x]; twins[keep.id] = drop; second.add(drop.id) }
  }
  const list = waiting.filter((x) => !second.has(x.id)), also = (...l) => { const t = l.map((x) => twins[x.id]).filter(Boolean); return t.length ? { twins: t } : {} }
  const elsewhere = items.filter((x) => x.status === 'new' && !mine(x)).length
  const gone = new Set(), used = new Set(), rows = []
  const rule = (x) => rules.find((r) => r.household_id === householdId && r.key === x.key)
  const matches = (o, i) => o.kind === 'out' && i.kind === 'in' && o.source !== i.source && o.currency === i.currency && Math.abs(ms(o.happened_at) - ms(i.happened_at)) <= NEAR && Math.abs(o.amount - o.fee - i.amount) < 0.01
  for (const x of list) {
    if (gone.has(x.id)) continue
    const wallet = walletFor(m, sources, x.source), label = sourceOf(sources, x.source)?.label || x.source
    const other = list.find((y) => y !== x && !gone.has(y.id) && (matches(x, y) || matches(y, x)))
    if (other) {
      const [o, i] = x.kind === 'out' ? [x, other] : [other, x], from = walletFor(m, sources, o.source), to = walletFor(m, sources, i.source)
      gone.add(o.id); gone.add(i.id)
      rows.push({ id: x.id, x: o, pair: i, ...also(o, i), kind: 'swap', title: 'Between wallets', amount: o.amount, currency: o.currency, received: i.amount, wallet: from, to, fromLabel: sourceOf(sources, o.source)?.label, toLabel: sourceOf(sources, i.source)?.label, dup: movedAlready(m, o, from, to) ? 'a move between your wallets' : '', ready: !!from && !!to && from !== to && !movedAlready(m, o, from, to), at: o.happened_at })
      continue
    }
    gone.add(x.id)
    // The other half was confirmed earlier, before this text came in
    const half = items.find((y) => y.status === 'done' && y.entry_id?.startsWith('txt-') && (matches(x, y) || matches(y, x)) && m.moves?.has(y.entry_id))
    const r = rule(x), base = { id: x.id, x, title: r?.title || (/^(Payment|Money in)$/.test(x.title) && twins[x.id]?.title) || x.title, ...also(x), amount: x.amount, currency: x.currency, wallet, label, at: x.happened_at, auto: !!r?.auto }
    const heard = items.find((y) => y.status === 'done' && y.entry_id?.startsWith('txt-') && twice(x, y))
    if (heard) { rows.push({ ...base, kind: x.kind, dup: 'a payment you confirmed', pot: m.other || null, ready: false }); continue }
    if (half) { rows.push({ ...base, kind: x.kind, dup: 'a move you confirmed', ready: false }); continue }
    const named = x.kind === 'in' && FROM.find(([rx]) => rx.test(x.party)), toW = r?.to_wallet_id ? m.wallet(r.to_wallet_id) : named ? walletFor(m, sources, sources.find((s) => s.source.split(':')[0] === named[1])?.source || named[1]) : null
    if (toW && toW !== wallet) { const dup = movedAlready(m, x, x.kind === 'in' ? toW : wallet, x.kind === 'in' ? wallet : toW) ? 'a move between your wallets' : ''; rows.push({ ...base, kind: 'swap', half: x.kind, title: 'Between wallets', received: x.amount, wallet: x.kind === 'in' ? toW : wallet, to: x.kind === 'in' ? wallet : toW, fromLabel: x.kind === 'in' ? toW.name : label, toLabel: x.kind === 'in' ? label : toW.name, dup, ready: !!wallet && !dup }); continue }
    const dup = already(m, x, wallet, used)
    if (x.kind === 'in') { rows.push({ ...base, kind: 'in', dup, ready: !!wallet && !dup }); continue }
    const saved = r?.pot_id && m.pot(r.pot_id), g = saved ? null : guess(m, `${x.title} ${x.party}`), pot = saved || g?.pot || m.other || null, cat = saved ? r.category : g?.category
    rows.push({ ...base, kind: 'out', pot, category: potCats(pot).includes(cat) ? cat : '', learned: !!saved, dup, ready: !!wallet && !!pot && !dup })
  }
  return { rows, elsewhere }
}

// What the bank last said against what the app has. Only fair once nothing from it is waiting.
export function balanceCheck({ m, wallet, sources, items, entries }) {
  const s = sources.find((x) => x.balance != null && walletFor(m, sources, x.source)?.id === wallet.id)
  if (!s || items.some((x) => x.status === 'new' && x.source === s.source)) return null
  const t = ms(s.balance_at), later = (x) => ms(x) > t
  let should = Number(s.balance)
  for (const e of m.tx) if (e.walletId === wallet.id && later(e.loggedAt)) should += e.in ? e.amount : -e.amount
  for (const e of entries) if (e.kind === 'swap' && later(e.loggedAt)) { if (e.walletId === wallet.id) should -= e.amount; if (e.toWalletId === wallet.id) should += e.toAmount }
  return { label: s.label, said: Number(s.balance), at: s.balance_at, off: Math.abs(should - wallet.balance) >= 0.01 }
}
