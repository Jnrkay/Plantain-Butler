import { build } from 'vite'
import assert from 'node:assert/strict'
import { test } from 'node:test'
const out = await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: false, lib: { entry: 'src/lib/money.js', formats: ['es'] } } })
const E = await import(`data:text/javascript;base64,${Buffer.from(out[0].output[0].code).toString('base64')}`)

const now = '2026-12-25', open = '2026-12-20T09:00:00Z', later = '2026-12-22T09:00:00Z', rates = { GHS: 1, USD: 11 }
const pot = (id, kind, opening = 0, x = {}) => ({ id, kind, type: E.KIND[kind].type, name: E.KIND[kind].n || id, plan: 0, opening, openedAt: open, categories: [], sort: 0, ...x })
const w = [{ id: 'cash', name: 'Cash', currency: 'GHS', opening: 1000, openedAt: open, sort: 0 }, { id: 'usd', name: 'Grey', currency: 'USD', opening: 100, openedAt: open, sort: 1 }]
const pots = [pot('s', 'supplies', 400), pot('h', 'home', 500), pot('o', 'other')]
const e = (x) => E.newEntry({ date: '2026-12-22', loggedAt: later, ...x })
const run = (x = {}) => E.buildMoney({ pots, wallets: w, entries: [], bills: [], transactions: [], rates, now, ...x })
const adds = (m) => assert.ok(Math.abs(m.pots.reduce((s, p) => s + p.balance, 0) - m.total) < 0.01, 'pots add up to the wallets')

test('what is not in a pot sits in Everything else', () => { const m = run(); assert.equal(m.total, 2100); assert.equal(m.other.balance, 1200); adds(m) })
test('a payment leaves both its wallet and its pot', () => {
  const m = run({ entries: [e({ amount: 50, base: 50, walletId: 'cash', potId: 'h' })] })
  assert.equal(m.wallet('cash').balance, 950); assert.equal(m.pot('h').balance, 450); assert.equal(m.other.balance, 1200); assert.equal(m.spent, 50); adds(m)
})
test('a dollar payment leaves dollars from the wallet and cedis from the pot', () => {
  const m = run({ entries: [e({ amount: 10, currency: 'USD', base: 110, walletId: 'usd', potId: 'h' })] })
  assert.equal(m.wallet('usd').balance, 90); assert.equal(m.pot('h').balance, 390); adds(m)
})
test('money in lands in Everything else until it is moved', () => {
  const m = run({ entries: [e({ kind: 'in', amount: 300, base: 300, walletId: 'cash' }), e({ kind: 'move', amount: 200, base: 200, potId: 'o', toPotId: 'h' })] })
  assert.equal(m.total, 2400); assert.equal(m.pot('h').balance, 700); assert.equal(m.other.balance, 1300); assert.equal(m.earned, 300); adds(m)
})
test('moving between wallets changes neither pots nor spending', () => {
  const m = run({ entries: [e({ kind: 'swap', amount: 20, currency: 'USD', base: 220, walletId: 'usd', toWalletId: 'cash', toAmount: 220 })] })
  assert.equal(m.wallet('cash').balance, 1220); assert.equal(m.wallet('usd').balance, 80); assert.equal(m.total, 2100); assert.equal(m.spent, 0); adds(m)
})
test('old shopping stays as history and does not touch new balances', () => {
  const m = run({ transactions: [{ id: 1, item: 'Rice', qty: 2, price: 165, category: 'Grains', date: '2026-12-10', createdAt: '2026-12-10T10:00:00Z' }] })
  assert.equal(m.total, 2100); assert.equal(m.pot('s').balance, 400); assert.equal(m.pot('s').spent, 330)
})
test('shopping logged in the previous app version still counts, from the first wallet', () => {
  const m = run({ transactions: [{ id: 1, item: 'Rice', qty: 2, price: 100, category: 'Grains', date: '2026-12-22', createdAt: later }] })
  assert.equal(m.wallet('cash').balance, 800); assert.equal(m.pot('s').balance, 200); adds(m)
})
test('a forgotten payment from before the balance was set is history only', () => {
  const m = run({ entries: [e({ amount: 70, base: 70, walletId: 'cash', potId: 'h', date: '2026-12-15' })] }); assert.equal(m.wallet('cash').balance, 1000); assert.equal(m.spent, 70)
})
test('a payment whose pot was removed goes to Everything else', () => { const m = run({ entries: [e({ amount: 70, base: 70, walletId: 'cash', potId: 'gone' })] }); assert.equal(m.other.spent, 70); adds(m) })
test('two phones logging at once both count', () => {
  const a = e({ amount: 5, base: 5, walletId: 'cash', potId: 'h' }), b = e({ amount: 7, base: 7, walletId: 'cash', potId: 'h' }); assert.notEqual(a.id, b.id)
  assert.deepEqual([run({ entries: [a, b] }).pot('h').balance, run({ entries: [b, a] }).pot('h').balance], [488, 488])
})
const bill = (x) => ({ id: 'b', name: 'Rent', amount: 100, potId: 'h', due: '2026-12-31', day: 31, repeats: 'month', ...x })
test('pots ask for attention only with a reason', () => {
  const a = (b, p) => run({ bills: b, ...(p ? { pots: p } : {}) }).pot('h').alert
  assert.equal(a([bill()]), null); assert.equal(a([bill({ amount: 900 })]).short, 400); assert.equal(a([bill({ amount: 900, due: '2027-02-20' })]), null)
  assert.ok(a([bill({ due: '2026-12-27' })]).due); assert.ok(a([bill({ due: '2026-12-20' })]).late); assert.ok(a([], [pots[0], pot('h', 'home', -4), pots[2]]).over)
})
test('a bill on the 31st survives short months', () => {
  assert.equal(E.nextDue(bill({ due: '2027-01-31' })), '2027-02-28'); assert.equal(E.nextDue(bill({ due: '2027-02-28' })), '2027-03-31'); assert.equal(E.nextDue(bill()), '2027-01-31')
  assert.equal(E.nextDue(bill({ due: '2028-02-29', day: 29, repeats: 'year' })), '2029-02-28')
  assert.deepEqual(E.billsIn([bill()], 2027, 1).map((x) => x.date), ['2027-02-28']); assert.equal(E.billsIn([bill({ repeats: 'once' })], 2027, 1).length, 0)
})
test('the chart runs from the first payment to this month', () => {
  const m = run({ transactions: [{ id: 1, item: 'Rice', qty: 1, price: 100, date: '2025-11-02', createdAt: '2025-11-02T10:00:00Z' }] })
  const s = E.months(m); assert.equal(s.length, 14); assert.equal(s[0].out, 100); assert.ok(E.ranges(m).some((r) => r[0] === 'y2025')); assert.equal(E.series(m, '6').length, 6); assert.equal(E.series(m, '1').length, 25)
})
test('plain words find a pot', () => {
  const m = run(); assert.equal(E.guess(m, 'ecg prepaid').pot.id, 'h'); assert.equal(E.readLine(m, 'Paid 1,250.50 for rent').amount, 1250.5); assert.equal(E.readLine(m, 'Paid 1,250.50 for rent').title, 'Rent'); assert.equal(E.guess(m, 'zzz thing'), null)
})
test('hidden amounts never leak a figure', () => { const f = E.formatter({ main: 'USD', rates, hide: true }); for (const k of ['money', 'round', 'figure', 'full']) assert.ok(!/\d/.test(f[k](1234.5))); assert.equal(E.formatter({ main: 'USD', rates }).money(1100), 'USD 100') })

test('a savings wallet belongs to the Savings pot, and is not free money', () => {
  const openedAt = '2026-12-01T00:00:00Z', loggedAt = '2026-12-10T10:00:00Z', date = '2026-12-10', rates = { GHS: 1, USD: 10 }
  const wallets = [{ id: 'bank', name: 'Bank', currency: 'GHS', opening: 5000, openedAt, sort: 0 }, { id: 'bills', name: 'Treasury bills', currency: 'USD', opening: 100, openedAt, sort: 1 }]
  const pots = [{ id: 'save', kind: 'save', name: 'Savings', opening: 0, openedAt, categories: [], sort: 0 }, { id: 'other', kind: 'other', name: 'Everything else', opening: 0, openedAt, categories: [], sort: 1 }]
  const see = (entries, savings = { bills: 'save' }) => E.buildMoney({ pots, wallets, entries, rates, now: '2026-12-20', savings, goals: { save: 4000 } })
  const e = (x) => ({ title: '', currency: 'GHS', date, loggedAt, ...x })
  let m = see([])
  assert.equal(m.total, 6000); assert.equal(m.pot('save').balance, 1000); assert.equal(m.other.balance, 5000); assert.equal(m.pot('save').goal, 4000)
  assert.deepEqual(m.payFrom.map((w) => w.id), ['bank'])
  // setting 800 aside, then moving it into the treasury bills, counts it once
  const aside = e({ id: 'a', kind: 'move', amount: 800, base: 800, potId: 'other', toPotId: 'save' })
  m = see([aside]); assert.equal(m.pot('save').balance, 1800); assert.equal(m.pot('save').aside, 800); assert.equal(m.pot('save').added, 800)
  m = see([aside, e({ id: 'b', kind: 'swap', amount: 800, base: 800, walletId: 'bank', toWalletId: 'bills', toAmount: 80 }), e({ id: 'c', kind: 'move', amount: 800, base: 800, potId: 'save', toPotId: 'other' })])
  assert.equal(m.pot('save').balance, 1800); assert.equal(m.pot('save').aside, 0); assert.equal(m.pot('save').added, 800); assert.equal(m.other.balance, 4200); assert.equal(m.total, 6000); assert.equal(m.spent, 0)
  // paid out of the savings wallet itself: gone once
  m = see([e({ id: 'd', kind: 'out', amount: 20, currency: 'USD', base: 200, walletId: 'bills', potId: 'save' })])
  assert.equal(m.pot('save').balance, 800); assert.equal(m.other.balance, 5000); assert.equal(m.total, 5800)
  // not marked as savings: nothing changes from before
  m = see([], undefined); m = E.buildMoney({ pots, wallets, entries: [], rates, now: '2026-12-20' })
  assert.equal(m.pot('save').balance, 0); assert.equal(m.other.balance, 6000); assert.equal(m.payFrom.length, 2)
})
test('three months running looks like a bill, until it is one or they say no', () => {
  const l = ['2026-10-03', '2026-11-03', '2026-12-03'].map((date) => e({ title: 'Gym', amount: 200, base: 200, walletId: 'cash', potId: 'o', date })), m = run({ entries: l })
  assert.deepEqual(E.regulars(m).map((r) => [r.title, r.base, r.due]), [['Gym', 200, '2027-01-03']])
  assert.equal(E.regulars(m, ['gym']).length, 0)
  assert.equal(E.regulars(run({ entries: l, bills: [{ id: 'b', name: 'Gym', amount: 200, potId: 'o', due: '2027-01-03', repeats: 'month' }] })).length, 0)
  assert.equal(E.regulars(run({ entries: l.slice(1) })).length, 0)
  assert.equal(E.regulars(run({ entries: l.map((x, i) => ({ ...x, base: 200 + i * 90 })) })).length, 0)
  assert.equal(E.regulars(run({ entries: ['2026-08-03', '2026-09-03', '2026-10-03'].map((date) => e({ title: 'Gym', amount: 200, base: 200, potId: 'o', date })) })).length, 0)
})
test('a name with no category that keeps coming up', () => {
  const l = ['2026-10-20', '2026-11-20', '2026-12-20'].map((date) => e({ title: 'Barber', amount: 60, base: 60, potId: 'o', date }))
  assert.deepEqual(E.unsortedHabit(run({ entries: l }), { id: 'o', name: 'Everything else' }), { title: 'Barber', n: 3, since: '2026-10-20' })
  assert.equal(E.unsortedHabit(run({ entries: l.map((x) => ({ ...x, category: 'Hair' })) }), { id: 'o', name: 'x' }), null)
})
