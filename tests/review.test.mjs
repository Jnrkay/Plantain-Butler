import { build } from 'vite'
import assert from 'node:assert/strict'
import { test } from 'node:test'
const load = async (entry) => { const o = await build({ logLevel: 'silent', configFile: false, build: { write: false, minify: false, lib: { entry, formats: ['es'] } } }); return import(`data:text/javascript;base64,${Buffer.from(o[0].output[0].code).toString('base64')}`) }
const E = await load('src/lib/money.js'), R = await load('src/lib/review.js')
const open = '2026-12-01T09:00:00Z', rates = { GHS: 1, USD: 10 }, H = 'house', P = 'mine'
const pot = (id, kind) => ({ id, kind, type: E.KIND[kind].type, name: E.KIND[kind].n, plan: 0, opening: 100, openedAt: open, categories: E.KIND[kind].cats, sort: 0 })
const wallets = [{ id: 'gt', name: 'GT Bank', currency: 'GHS', opening: 1000, openedAt: open, sort: 0 }, { id: 'tc', name: 'Telecel Cash', currency: 'GHS', opening: 50, openedAt: open, sort: 1 }]
const sources = [{ source: 'gtbank:4321', label: 'GTBank' }, { source: 'tcash', label: 'Telecel Cash' }]
const text = (x) => ({ id: x.id || 'a', status: 'new', household_id: null, source: 'tcash', kind: 'out', title: 'Shop', party: '', key: 'out:shop', amount: 20, fee: 0, currency: 'GHS', happened_at: '2026-12-20T10:00:00Z', ...x })
const run = (items, { entries = [], transactions = [], rules = [], src = sources, known = [H, P], extra = {} } = {}) => R.review({ m: { ...E.buildMoney({ pots: [pot('o', 'other'), pot('c', 'car'), pot('s', 'supplies')], wallets, entries, bills: [], transactions, rates, now: '2026-12-21' }), moves: new Set(entries.filter((e) => e.kind === 'swap').map((e) => e.id)), typedMoves: entries.filter((e) => e.kind === 'swap' && e.source !== 'text'), ...extra }, items, sources: src, rules, householdId: H, known })
const bank = text({ id: 'b', source: 'gtbank:4321', amount: 200, title: 'Top Up', happened_at: '2026-12-20T09:59:00Z' }), got = text({ id: 'g', kind: 'in', amount: 200, party: 'Gt Bank', title: 'Gt Bank', key: 'in:gt bank' })

test('two texts about one move become one row', () => { const { rows } = run([bank, got]); assert.equal(rows.length, 1); assert.equal(rows[0].kind, 'swap'); assert.equal(rows[0].wallet.id, 'gt'); assert.equal(rows[0].to.id, 'tc'); assert.ok(rows[0].ready) })
test('a charge on the way out does not stop the match', () => assert.equal(run([{ ...bank, amount: 201, fee: 1 }, got]).rows.length, 1))
test('two unrelated payments of the same amount stay apart', () => assert.equal(run([bank, { ...got, happened_at: '2026-12-20T15:00:00Z' }]).rows.length, 2))
test('money from your own bank is a move even when only one text came', () => { const { rows } = run([got]); assert.equal(rows[0].kind, 'swap'); assert.equal(rows[0].wallet.id, 'gt'); assert.equal(rows[0].to.id, 'tc') })
test('the second text of a move already confirmed is flagged', () => {
  const { rows } = run([bank, { ...got, status: 'done', entry_id: 'txt-g' }], { entries: [E.newEntry({ id: 'txt-g', kind: 'swap', amount: 200, walletId: 'gt', toWalletId: 'tc', toAmount: 200, date: '2026-12-20', loggedAt: got.happened_at, source: 'text' })] })
  assert.ok(rows[0].dup); assert.equal(rows[0].ready, false)
})
test('a payment typed in by hand is not counted twice', () => { const e = E.newEntry({ title: 'Kiosk', amount: 20, base: 20, walletId: 'tc', date: '2026-12-20' }); const { rows } = run([text({ id: 'a' }), text({ id: 'z', happened_at: '2026-12-20T12:00:00Z' })], { entries: [e] }); assert.deepEqual(rows.map((r) => !!r.dup).sort(), [false, true]) })
test('a scanned receipt is matched on its total', () => { const t = (id, price) => ({ id, item: id, qty: 1, price, category: 'Grains', store: 'Sample Mart', date: '2026-12-20', createdAt: '2026-12-20T11:00:00Z', walletId: 'tc' }); assert.equal(run([text({ amount: 50 })], { transactions: [t('x', 30), t('y', 20)] }).rows[0].dup, 'Sample Mart') })
test('what they chose last time comes back', () => { const { rows } = run([text({})], { rules: [{ key: 'out:shop', household_id: H, title: 'Kiosk', pot_id: 'c', category: 'Fuel', auto: true }] }); assert.equal(rows[0].title, 'Kiosk'); assert.equal(rows[0].pot.id, 'c'); assert.equal(rows[0].category, 'Fuel'); assert.ok(rows[0].auto) })
test('texts for the other account wait there; ones from a household they left come back', () => { assert.deepEqual([run([text({ household_id: P })]).rows.length, run([text({ household_id: P })]).elsewhere], [0, 1]); assert.equal(run([text({ household_id: 'left' })]).rows.length, 1) })
test('Bolt Food is food, not a ride', () => { assert.equal(run([text({ title: 'Bolt Food' })]).rows[0].pot.id, 'o'); assert.equal(run([text({ title: 'Bolt' })]).rows[0].pot.id, 'c') })
test('the bank balance is compared fairly', () => {
  const e = E.newEntry({ title: 'x', amount: 10, base: 10, walletId: 'tc', date: '2026-12-21', loggedAt: '2026-12-21T10:00:00Z' }), m = E.buildMoney({ pots: [pot('o', 'other')], wallets, entries: [e], bills: [], transactions: [], rates, now: '2026-12-21' }), w = m.wallet('tc')
  const check = (balance, items = []) => R.balanceCheck({ m, wallet: w, sources: [{ source: 'tcash', label: 'T', balance, balance_at: '2026-12-20T10:00:00Z' }], items, entries: [e] })
  assert.equal(check(50).off, false); assert.equal(check(45).off, true); assert.equal(check(45, [text({})]), null)
})
const app = (x) => text({ id: 'p', source: 'app:gtworld', title: 'Shop', key: 'out:shop', happened_at: '2026-12-20T10:00:40Z', ...x }), withApp = [...sources, { source: 'app:gtworld', label: 'GTWorld' }]
test('a text and an app alert about one payment become one row', () => {
  const sms = text({ id: 'b', source: 'gtbank:4321', balance: 80 }), { rows } = run([sms, app({})], { src: withApp })
  assert.equal(rows.length, 1); assert.equal(rows[0].x.id, 'b'); assert.deepEqual(rows[0].twins.map((x) => x.id), ['p'])
})
test('two alerts from one app are two payments', () => assert.equal(run([app({}), app({ id: 'q', happened_at: '2026-12-20T10:05:00Z' })], { src: withApp }).rows.length, 2))
test('two known wallets, a different amount, or hours apart are two payments', () => {
  assert.equal(run([text({}), app({})], { src: withApp }).rows.length, 2) // Telecel Cash and GT Bank are different wallets
  assert.equal(run([text({ source: 'gtbank:4321' }), app({ amount: 21 })], { src: withApp }).rows.length, 2)
  assert.equal(run([text({ source: 'gtbank:4321' }), app({ happened_at: '2026-12-20T14:00:00Z' })], { src: withApp }).rows.length, 2)
})
test('someone can say they really are two', () => assert.equal(R.review({ m: { ...E.buildMoney({ pots: [pot('o', 'other')], wallets, entries: [], bills: [], transactions: [], rates, now: '2026-12-21' }), moves: new Set(), typedMoves: [] }, items: [text({ id: 'b', source: 'gtbank:4321' }), app({})], sources: withApp, rules: [], householdId: H, known: [H], apart: ['b'] }).rows.length, 2))
test('an alert that turns up after the text was confirmed is flagged', () => { const { rows } = run([text({ id: 'b', source: 'gtbank:4321', status: 'done', entry_id: 'txt-b' }), app({})], { src: withApp }); assert.equal(rows.length, 1); assert.ok(rows[0].dup); assert.equal(rows[0].ready, false) })
test('a move between wallets still pairs when one half was reported twice', () => { const { rows } = run([bank, got, app({ id: 'p', amount: 200, happened_at: '2026-12-20T09:59:30Z' })], { src: withApp }); assert.equal(rows.length, 1); assert.equal(rows[0].kind, 'swap'); assert.equal(rows[0].twins.length, 1) })
test('an app matches a wallet by name, and $ follows that wallet', () => {
  const w = [...wallets, { id: 'td', name: 'Sample Bank', currency: 'CAD', opening: 100, openedAt: open, sort: 2 }], m = { ...E.buildMoney({ pots: [pot('o', 'other')], wallets: w, entries: [], bills: [], transactions: [], rates: { ...rates, CAD: 8 }, now: '2026-12-21' }), moves: new Set(), typedMoves: [] }
  const { rows } = R.review({ m, items: [app({ source: 'app:samplebank:1234', currency: 'USD', note: 'You spent $20.00 at Shop' })], sources: [{ source: 'app:samplebank:1234', label: 'Sample Bank' }], rules: [], householdId: H, known: [H] })
  assert.equal(rows[0].wallet.id, 'td'); assert.equal(rows[0].currency, 'CAD')
})
