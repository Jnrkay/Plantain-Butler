// Real formats, invented people, numbers and amounts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readText, splitTexts, fromAnswer, masked, sameText, textIn } from '../src/lib/texts.js'
const has = (a, b) => { for (const k in b) assert.deepEqual(a?.[k], b[k], k) }
const T = {
  got: '0000010000000001 Confirmed. You have received GHS300.00 as payment from GT Bank on 2026-11-03 at 14:20:11. Your new Telecel Cash balance is GHS312.50. Stay alert. Never share your PIN or OTP with anyone or click unknown links. Protect your personal information.',
  paid: '0000010000000002 Confirmed. GHS88.40 paid to 700000 - CELLULANT GHANA LIMITED on 2026-11-03 at 14:21:40. Your new Telecel Cash balance is GHS224.10. You were charged GHS0.00. Your E-levy charge is GHS0.00. Reference: BOLT FOOD.. Sendi k3k3!',
  sent: '0000010000000003 Confirmed. GHS30.00 sent to 233500000123 - KOFI TEST MENSAH on 2026-11-04 at 09:05:03. Your Telecel Cash balance is GHS193.60. You were charged GHS0.50. Your E-levy charge is GHS0.00. Do more with Telecel Cash! Reference: Delivery. Sending money from Telecel Cash to Telecel Cash remains FREE on the Telecel Play App. Download the App https://example.com and continue to enjoy the convenience. Sendi k3k3!',
  bal: '0000010000000004 Confirmed. Your Telecel Cash wallet balance is GHS193.60 on 2026-11-04 at 10:00:00.',
  wait: 'Your request of GHS45.00 on 2026-11-04 has been received at 21:16:04. Kindly wait for confirmation. Your new Telecel Cash balance is GHS148.60.',
  gtWallet: 'Acct: 1********4321\nAmt: GHS 120.5  DR\nDesc: CREDIT WALLET-233200000456/100000000 001/PHONE CASE REF:20000000001-R00030000000\nAvail Bal: GHS 2100.25\nDate: 2026-11-05 3:15:45 PM',
  gtDD: 'Acct: 1********4321\nAmt: GHS 1500.75  DR\nDesc: VIA GAPS DD EXAMPLE LIFE INSUR  CO  LTD 2000000000002 NOVEMBER 2026 ABC000012\nAvail Bal: GHS 599.5\nDate: 2026-11-05 4:16:23 PM',
  gtRef: 'Acct: 1********4321\nAmt: GHS 90  DR\nDesc: PIZZA REF 20000000003 R0003000000000 90000000001\nAvail Bal: GHS 509.50\nDate: 2026-11-05 12:32:42 AM',
  gtIn: 'Acct: 1********4321\nAmt: GHS 4000  CR\nDesc: VIA GTWORLD FROM SAMPLE AMA TO TESTER KWAME LOAN PAYMENT REF:20000000004-R\nAvail Bal: GHS 4509.50\nDate: 2026-11-06 11:17:28 AM',
}
test('Telecel Cash: money in from the bank', () => has(readText(T.got), { type: 'payment', source: 'tcash', kind: 'in', amount: 300, balance: 312.5, party: 'Gt Bank', at: '2026-11-03T14:20:11.000Z' }))
test('Telecel Cash: the reference names it when a carrier took the payment', () => has(readText(T.paid), { kind: 'out', amount: 88.4, title: 'Bolt Food', key: 'out:bolt food', balance: 224.1 }))
test('Telecel Cash: charges are part of what left', () => has(readText(T.sent), { kind: 'out', amount: 30.5, fee: 0.5, title: 'Delivery', party: 'Kofi Test Mensah', key: 'out:kofi test mensah' }))
test('Telecel Cash: a balance check is not a payment', () => has(readText(T.bal), { type: 'balance', source: 'tcash', balance: 193.6 }))
test('Telecel Cash: a request still waiting is ignored', () => has(readText(T.wait), { type: 'ignore' }))
test('GTBank: to a wallet, named by its reference', () => has(readText(T.gtWallet), { source: 'gtbank:4321', kind: 'out', amount: 120.5, title: 'Phone Case', balance: 2100.25, at: '2026-11-05T15:15:45.000Z' }))
test('GTBank: a direct debit keeps the same name each month', () => { const a = readText(T.gtDD), b = readText(T.gtDD.replace('NOVEMBER 2026 ABC000012', 'DECEMBER 2026 ABC000013').replace('2000000000002', '2000000000099')); has(a, { title: 'Example Life Insurance', amount: 1500.75 }); assert.equal(a.key, b.key) })
test('GTBank: a short reference and a time just after midnight', () => has(readText(T.gtRef), { title: 'Pizza', amount: 90, at: '2026-11-05T00:32:42.000Z' }))
test('GTBank: money in from a person', () => { has(readText(T.gtIn, { own: 'Kwame Tester' }), { kind: 'in', amount: 4000, party: 'Sample Ama', title: 'Loan Payment' }); has(readText(T.gtIn), { kind: 'in', title: 'Sample Ama' }) })
test('MTN MoMo', () => has(readText('Payment made for GHS 35.00 to SAMPLE SHOP. Current Balance: GHS 164.65. Available Balance: GHS 164.65. Reference: lunch. Transaction ID: 10000000001. Fee charged: GHS 0.35 TAX charged: GHS 0.'), { source: 'mtn', kind: 'out', amount: 35.35, title: 'Lunch', balance: 164.65 }))
test('codes and adverts are ignored, unknown money texts are not', () => { has(readText('Your OTP for GHS 50.00 is 123456. Do not share.'), { type: 'ignore' }); has(readText('Hello, are you coming?'), { type: 'ignore' }); has(readText('Win GHS 5000 today! Dial *123#'), { type: 'ignore' }); assert.equal(readText('SAMPLE BANK: GHS 70.00 debited from A/C xx99 at Shop'), null) })
test('nothing kept can identify an account or a phone', () => { for (const t of Object.values(T)) assert.ok(!/\d{6,}/.test(masked(t).replace(/[-.]/g, ' ')), masked(t)) })
test('several texts pasted together come apart', () => assert.equal(splitTexts([T.got, T.paid].join('\n') + '\n' + T.gtRef + '\n' + T.gtIn).length, 4))
test('the same text is recognised however it is spaced', () => assert.equal(sameText(T.gtRef), sameText(T.gtRef.replace(/\n/g, '  '))))
test('an amount Claude made up is refused', () => { const t = 'SAMPLE BANK: GHS 70.00 debited from A/C xx99 at Shop', a = { type: 'payment', label: 'Sample Bank', account: '', kind: 'out', amount: 70, party: 'Shop' }; has(fromAnswer(t, a), { source: 'samplebank', amount: 70, title: 'Shop' }); assert.equal(fromAnswer(t, { ...a, amount: 700 }), null) })

test('finds the message however the shortcut names it', () => {
  const m = 'GHS test'
  for (const b of [{ text: m }, { Text: m }, { ' TEXT ': m }, { Message: m }, { anything: m }, { [m]: 'text' }, { text: [m] }, { text: { Content: m } }, m]) assert.equal(textIn(b), m)
  for (const b of [{}, { text: '' }, { '': '' }, null, undefined, '', { text: 'text' === 'x' ? 1 : null }]) assert.equal(textIn(b), '')
  assert.equal(textIn({ text: 'Shortcut Input', other: 'Paid GHS5.00 to Shop' }), 'Paid GHS5.00 to Shop')
})
