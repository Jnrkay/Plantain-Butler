// Invented alerts in the style of many apps and countries. No real people, shops or figures.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readAlert, moneyIn, alertIn, likelyCurrency, isChat } from '../src/lib/alerts.js'
const A = (app, title, text) => readAlert({ app, title, text })
const pay = (l) => l.forEach(([app, title, text, kind, amount, currency, party, more]) => { const x = A(app, title, text); assert.deepEqual([x?.type, x?.kind, x?.amount, x?.currency, x?.party], ['payment', kind, amount, currency, party], `${app}: ${title}. ${text} -> ${JSON.stringify(x)}`); for (const k in more) assert.deepEqual(x[k], more[k], `${k} in ${text}`) })
const not = (l, want) => l.forEach(([app, title, text]) => { const x = A(app, title, text); assert.equal(x?.type ?? null, want, `${app}: ${title}. ${text} -> ${JSON.stringify(x)}`) })

test('money in any writing', () => {
  for (const [s, ...want] of [['$1,234.56', 'USD', 1234.56], ['1.234,56 €', 'EUR', 1234.56], ['₹1,23,456.00', 'INR', 123456], ['R1 200,50', 'ZAR', 1200.5], ['12 500 FCFA', 'XOF', 12500], ['KSh 300', 'KES', 300], ['N12,500.00', 'NGN', 12500], ['C$8', 'CAD', 8], ['KWD 1.250', 'KWD', 1.25], ['¥1500', 'JPY', 1500]]) { const [m, ...rest] = moneyIn(`You paid ${s} today`); assert.deepEqual([m?.currency, m?.amount, rest.length], [...want, 0], s) }
  for (const s of ['REF R00037 done', 'Room 1200', 'Call 0800 123 456', 'THE 40 best', '50% off']) assert.equal(moneyIn(s).length, 0, s)
})
test('money going out', () => pay([
  ['Wise', 'You spent 12.50 EUR', 'at Example Cafe', 'out', 12.5, 'EUR', 'Example Cafe'],
  ['Wise', 'Money sent', 'You sent 200.00 USD to Sample Person', 'out', 200, 'USD', 'Sample Person'],
  ['Sample Bank', 'Card purchase', 'You spent $45.10 at EXAMPLE MARKET on card ending 1234.', 'out', 45.1, 'USD', 'Example Market', { source: 'app:samplebank:1234' }],
  ['Revolut', 'Example Books', 'Paid £8.99 at Example Books. Balance: £120.40', 'out', 8.99, 'GBP', 'Example Books', { balance: 120.4 }],
  ['Demo Bank', 'Debit Alert', 'Your account 0000 1234 has been debited with NGN 5,000.00. Desc: TRANSFER TO SAMPLE STORE. Avail Bal: NGN 20,300.00', 'out', 5000, 'NGN', 'Sample Store', { balance: 20300 }],
  ['Pesa Demo', '', 'Ksh 1,500.00 sent to SAMPLE JANE on 1/2/26 at 9:15 AM. Transaction cost, Ksh 23.00. New balance is Ksh 4,000.00', 'out', 1523, 'KES', 'Sample Jane', { fee: 23 }],
  ['Demo Bank ZA', 'Purchase', 'R250.00 spent at Sample Fuel. Available balance R1 200,50', 'out', 250, 'ZAR', 'Sample Fuel'],
  ['Demo UPI', 'Payment successful', 'You paid ₹450 to Example Kitchen', 'out', 450, 'INR', 'Example Kitchen'],
  ['Cash Demo', 'Cash withdrawal', 'You withdrew GHS 300.00 from an ATM', 'out', 300, 'GHS', ''],
  ['Example Shop', 'Order confirmed', 'Thank you for your order. We have received your payment of $30.00', 'out', 30, 'USD', 'Example Shop'],
  ['Wallet', 'Example Coffee', '$5.40, Springfield', 'out', 5.4, 'USD', 'Example Coffee'],
  ['Monzo', 'Example Bakery', '🥐 £3.20', 'out', 3.2, 'GBP', 'Example Bakery'],
  ['Pay Demo', 'You paid Sample Friend $15.00', 'Thanks', 'out', 15, 'USD', 'Sample Friend'],
  ['Demo Bank', '', 'A/c XX1234 debited INR 500.00 on 02-01-26 to SAMPLE STORE UPI Ref 400000000001. Not you? Call us', 'out', 500, 'INR', 'Sample Store', { source: 'app:demobank:1234' }],
  ['Demo Bank', '', 'Txn of USD 9.99 on card *1234 at STREAMDEMO.COM approved. Avail limit USD 1,000.00', 'out', 9.99, 'USD', 'Streamdemo.com', { balance: null }],
  ['Demo Bank', 'Debit', 'Your account 1****321 was debited GHS 90.00. PIZZA. Bal: GHS 509.50', 'out', 90, 'GHS', 'Pizza', { balance: 509.5 }],
  ['Demo Bank', 'Example Rail', '-24,90 €', 'out', 24.9, 'EUR', 'Example Rail'],
  ['Demo Bank', 'Card', 'You paid £7.00 at The Example Theatre', 'out', 7, 'GBP', 'The Example Theatre'],
  ['Demo Pay', "Your money's on the way!", 'Withdrawal summary. Amount $1,000.00', 'out', 1000, 'USD', ''],
  ['Demo Bank', 'Transaction alert', 'Purchase of C$19.99 at AMAZING-SHOP.CA was approved', 'out', 19.99, 'CAD', 'Amazing-shop.ca'],
]))
test('money coming in', () => pay([
  ['Wise', 'Money received', 'You received 950.00 USD from Sample Client Inc', 'in', 950, 'USD', 'Sample Client Inc'],
  ['Demo Pay', 'Sample Friend sent you $20.00', 'For lunch', 'in', 20, 'USD', 'Sample Friend'],
  ['Demo Bank', 'Credit Alert', 'Your account has been credited with NGN 70,000.00 from SAMPLE EMPLOYER LTD. Bal: NGN 90,300.00', 'in', 70000, 'NGN', 'Sample Employer', { balance: 90300 }],
  ['Demo Bank', 'Sample GmbH', '+1.500,00 €', 'in', 1500, 'EUR', 'Sample Gmbh'],
  ['Demo Bank', 'Refund', 'Your refund of £15.00 from Example Clothing is in your account', 'in', 15, 'GBP', 'Example Clothing'],
  ['Demo Bank', 'Salary', 'A deposit of EUR 1.800,00 has arrived', 'in', 1800, 'EUR', ''],
]))
test('codes, refusals, requests and adverts are ignored', () => not([
  ['Demo Bank', 'Security', 'Your one-time code for a $50.00 payment is 123456'], ['Demo Bank', 'Card declined', 'Your $25.00 purchase at Example Shop was declined'], ['Demo Bank', '', 'Payment of GHS 90.00 failed. Insufficient funds'],
  ['Demo Pay', 'Request', 'Sample Friend requested $20.00'], ['Demo Bank', 'Reminder', 'Your card payment of £60.00 is due on 5 January'], ['Stream Demo', '', 'Your plan renews on 3 May for $9.99'],
  ['Demo Bank', 'Offer', 'Get up to $200 cashback when you spend with us this week'], ['Shop Demo', 'Sale', 'Everything under $20 today only. Limited time offer'], ['Demo Bank', 'Hello', 'Your new card is on its way'], ['Demo Bank', 'Low balance', 'Your balance is below $50.00'],
], 'ignore'))
test('a balance alone is only a balance', () => assert.equal(A('Demo Bank', 'Balance', 'Your available balance is $310.20').balance, 310.2))
test('other languages and unclear alerts go to Claude, not to a guess', () => not([['Banque Démo', 'Paiement', 'Achat de 12,50 € chez Exemple Café'], ['Demo Bank', '', 'Moved $50.00 and $20.00 between plans, paid today']], null))
test('an email alert belongs to whoever sent it', () => { const x = readAlert({ app: 'Gmail', title: 'Pay Demo', subtitle: 'Your withdrawal', text: 'You sent $100.00 to your bank' }); assert.equal(x.label, 'Pay Demo'); assert.equal(x.source, 'app:paydemo') })
test('a shared sign follows the wallet, unless the alert names the currency', () => { assert.equal(likelyCurrency('Paid $5.00 at Shop', 'USD', 'CAD'), 'CAD'); assert.equal(likelyCurrency('Paid US$5.00', 'USD', 'CAD'), 'USD'); assert.equal(likelyCurrency('Paid 5.00 USD', 'USD', 'CAD'), 'USD'); assert.equal(likelyCurrency('Paid $5.00', 'USD', 'GHS'), 'USD'); assert.equal(likelyCurrency('Paid £5', 'GBP', 'EGP'), 'EGP') })
test('the shortcut can spell its fields any way', () => { assert.deepEqual(alertIn({ App: 'Wise', TITLE: 'x', Body: ['y'] }), { app: 'Wise', title: 'x', subtitle: '', text: 'y' }); assert.equal(alertIn({ text: 'GHS 5' }), null); assert.equal(alertIn('GHS 5'), null) })
test('chat apps are never read', () => { for (const a of ['WhatsApp', 'Telegram', 'Messenger', 'Instagram', 'X']) assert.ok(isChat(a), a); for (const a of ['Wise', 'GTWorld', 'Wallet', 'Monzo', 'Example Bank', 'Outline Pay']) assert.ok(!isChat(a), a) })
test('nothing kept can identify an account', () => assert.ok(!/\d{6,}/.test(A('Demo', '', 'You sent $5.00 to Sample from 00001234567890').note)))
