// Reading old payments: every kind of file, the sums in a statement, and balances that must not move
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
const I = await vite.ssrLoadModule('/src/lib/importer.js'), H = await vite.ssrLoadModule('/src/lib/history.js'), $ = await vite.ssrLoadModule('/src/lib/money.js')
test.after(() => vite.close())

const NOW = '2026-12-26', OPEN = '2026-06-01T08:00:00Z', rates = { GHS: 1, USD: 10 }
const pots = [['supplies', 'stock', []], ['home', 'due', ['Rent', 'Power and water', 'Internet and TV']], ['car', 'due', ['Fuel', 'Rides']], ['other', 'plain', []]].map(([kind, type, categories], sort) => ({ id: kind, kind, type, name: $.KIND[kind].n, plan: 0, opening: kind === 'home' ? 500 : 0, openedAt: OPEN, categories, sort }))
const base = { pots, wallets: [{ id: 'w', name: 'Bank', currency: 'GHS', opening: 4000, openedAt: OPEN, sort: 0 }], entries: [], rates, now: NOW }
const money = (x = {}) => $.buildMoney({ ...base, ...x })
const read = (text, name = 'x') => { const f = I.fromText(text, name, NOW); return f.body ? I.readTable(f, NOW) : f }

test('dates, whichever way round they are written', () => {
  for (const [s, us, want] of [['2025-03-09', 0, '2025-03-09'], ['09/03/2025', 0, '2025-03-09'], ['03/09/2025', 1, '2025-03-09'], ['9-Mar-25', 0, '2025-03-09'], ['Mar 9, 2025', 0, '2025-03-09'], ['45725', 0, '2025-03-09'], ['3 Sep', 0, '2026-09-03'], ['30 Dec', 0, '2025-12-30'], ['2027-01-01', 0, null], ['31/02/2025', 0, null], ['hello', 0, null]]) assert.equal(I.readDate(s, NOW, us), want, s)
})
test('amounts', () => {
  for (const [s, n] of [['1,234.50', 1234.5], ['GHS 40', 40], ['-40.00', -40], ['(40.00)', -40], ['40.00-', -40], ['1.234,50', 1234.5], ['₵1,200', 1200]]) assert.equal(I.readAmount(s), n, s)
  assert.ok(Number.isNaN(I.readAmount('none')))
})
test('a money app export with signs and categories', () => {
  const { rows, bad } = read('Date,Category,Amount,Currency,Note\n2025-01-01,Income,9000,GHS,Salary\n2025-01-08,Transportation,-520.00,GHS,"Fuel, Goil"\n2025-01-09,Food,-20,USD,Lunch\nnot a date,x,5,GHS,y')
  assert.equal(bad, 1)
  assert.deepEqual(rows.map((x) => [x.date, x.amount, x.in, x.title, x.currency]), [['2025-01-01', 9000, true, 'Salary', 'GHS'], ['2025-01-08', 520, false, 'Fuel, Goil', 'GHS'], ['2025-01-09', 20, false, 'Lunch', 'USD']])
})
test('a bank sheet with debit and credit columns, and lines above the headings', () => {
  const { rows } = read('Statement of account;;;;\nAma Mensah;;;;\nTrans Date;Narration;Debit;Credit;Balance\n02/10/2025;SALARY;;7800.00;9000.00\n14/10/2025;POS SHOPRITE;512.40;;8487.60')
  assert.deepEqual(rows.map((x) => [x.date, x.amount, x.in]), [['2025-10-02', 7800, true], ['2025-10-14', 512.4, false]])
})
test('a statement in lines: the balance says how much, and which way', () => {
  const { rows } = read('02/10/2025  SALARY PAYMENT  7,800.00  14,000.00\n04/10/2025  POS SHOPRITE  512.40  13,487.60\n09/10/2025  ECG PREPAID  300.00  13,187.60\n12/10/2025  TRANSFER FROM KOFI  100.00  13,287.60')
  assert.deepEqual(rows.map((x) => [x.amount, x.in]), [[7800, true], [512.4, false], [300, false], [100, true]])
  const down = read('12/10/2025  TRANSFER FROM KOFI  100.00  13,287.60\n09/10/2025  ECG PREPAID  300.00  13,187.60\n04/10/2025  POS SHOPRITE  512.40  13,487.60\n02/10/2025  SALARY PAYMENT  7,800.00  14,000.00').rows
  assert.deepEqual(down.map((x) => [x.amount, x.in]), [[100, true], [300, false], [512.4, false], [7800, true]])
})
test('a mobile money statement, with fees and the balance before and after', () => {
  const { rows } = read('01-Oct-2025 10:02:11 PAYMENT Osu Superstore 50.00 0.50 0.00 200.00 149.50\n03-Oct-2025 09:12:00 CASH_IN Agent 300.00 0.00 0.00 149.50 449.50\n04-Oct-2025 18:40:09 TRANSFER Abena 100.00 1.00 0.00 449.50 348.50')
  assert.deepEqual(rows.map((x) => [x.date, x.amount, x.in]), [['2025-10-01', 50, false], ['2025-10-03', 300, true], ['2025-10-04', 100, false]])
})
test('a typed list, OFX and QIF', () => {
  assert.deepEqual(read('3 Sep 2025 Rice 180\n5 Sep 2025 Trotro 24').rows.map((x) => [x.date, x.title, x.amount]), [['2025-09-03', 'Rice', 180], ['2025-09-05', 'Trotro', 24]])
  assert.deepEqual(read('<OFX><STMTTRN><DTPOSTED>20250903120000<TRNAMT>-45.20<NAME>Goil\n</STMTTRN></OFX>').rows.map((x) => [x.date, x.amount, x.in, x.title]), [['2025-09-03', 45.2, false, 'Goil']])
  assert.deepEqual(read("!Type:Bank\nD25/09/2025\nT-60.00\nPBarber\nLHair\n^\n").rows.map((x) => [x.date, x.amount, x.title, x.cat]), [['2025-09-25', 60, 'Barber', 'Hair']])
})

const FILE = 'Date,Category,Amount,Note\n' + Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}-03,Utilities,-300,ECG PREPAID 0012${i}\n2025-${String(i + 1).padStart(2, '0')}-08,Transport,-400,POS GOIL FUEL\n2025-${String(i + 1).padStart(2, '0')}-01,Income,9000,Salary\n2025-${String(i + 1).padStart(2, '0')}-20,Others,-90,Barber`).join('\n') + '\n2025-05-05,Transfer,-600,ATM WITHDRAWAL OSU'
const go = (m, sorted = {}) => { const f = I.fromText(FILE, 'old.csv', NOW), ready = I.prepare(f, { m, rates, currency: 'GHS', sorted }); return { f, ready, sorted, out: I.build(ready, { id: 'k1', m, sorted }) } }

test('sorted into pots, with wallet moves left out', () => {
  const { ready, out } = go(money()), pot = (t) => out.rows.find((x) => x.title === t)
  assert.equal(ready.rows.length, 49)
  assert.equal(pot('ECG prepaid')?.potId ?? out.rows.find((x) => /ecg/i.test(x.title)).potId, 'home')
  assert.equal(out.rows.find((x) => /fuel/i.test(x.title)).category, 'Fuel')
  assert.equal(pot('Barber').potId, 'other')
  assert.equal(ready.groups.find((g) => /barber/i.test(g.title)).to.sure, false)
  assert.equal(out.left, 1)
  assert.equal(out.rows.length, 48)
})
test('no balance moves, now or later', () => {
  const live = [$.newEntry({ title: 'Fuel', amount: 100, base: 100, walletId: 'w', potId: 'car', date: '2026-12-20', loggedAt: '2026-12-20T09:00:00Z' })]
  const a = money({ entries: live }), rows = [...go(a).out.rows, { ...go(a).out.rows[1], id: 'k1-now', date: NOW, in: false, kind: 'out', potId: 'home' }], b = money({ entries: [...live, ...rows] })
  assert.equal(b.total, a.total)
  assert.deepEqual(b.wallets.map((w) => w.balance), a.wallets.map((w) => w.balance))
  assert.deepEqual(b.pots.map((p) => p.balance), a.pots.map((p) => p.balance))
  assert.equal(b.tx.length, a.tx.length + rows.length)
  assert.equal($.months(b).length, 24)
})
test('the same file twice adds nothing', () => {
  const a = go(money()), again = go(money({ entries: a.out.rows }))
  assert.equal(again.ready.rows.length, 1) // only the wallet move that was left out before
  assert.equal(again.ready.dup, 48)
})
test('a name keeps the pot it was given last time', () => {
  const m = money({ entries: [$.newEntry({ title: 'Barber', amount: 10, base: 10, potId: 'car', category: 'Rides', date: '2026-12-20' })] })
  assert.deepEqual([go(m).out.rows.find((x) => x.title === 'Barber')].map((x) => [x.potId, x.category]), [['car', 'Rides']])
})
test('what the AI sends back is checked before it is used', () => {
  const m = money(), { ready, sorted } = go(m), i = ready.groups.findIndex((g) => g.title === 'Barber'), n = Object.keys(sorted).length
  I.applySort(m, ready.groups, [[i, 'Barber <b>', 'p2', 'Hair', 1], [999, 'x', 'p1', '', 1], [0, 'x', 'p99', '', 1], 'nonsense', null], sorted)
  assert.deepEqual(sorted[ready.groups[i].key], { title: 'Barber b', pot: 'car', category: 'Hair', own: false, sure: true })
  assert.equal(Object.keys(sorted).length, n)
  const out = I.build(ready, { id: 'k', m, sorted })
  assert.deepEqual(out.categories, { car: ['Hair'] })
})
test('kept small on the phone, and read back the same', () => {
  const { out } = go(money())
  assert.deepEqual(out.rows.map((x) => H.unpackRow(JSON.parse(JSON.stringify(H.packRow(x))))), out.rows)
  assert.ok(JSON.stringify(out.rows.map(H.packRow)).length / out.rows.length < 130)
  assert.notEqual(H.hash('a'), H.hash('b'))
})
