// Examples for the entry boxes when this home has no history of its own to suggest from
import { habits, potCats } from '../lib/money'

const has = (list, name) => list.some((x) => x.toLowerCase() === name.toLowerCase())
const CATS = {
  supplies: ['Snacks', 'Kitchen', 'Pets'], home: ['Furniture', 'Security', 'Garden'], car: ['Parking', 'Tyres', 'Licence'], family: ['Clothes', 'Birthdays', 'Childcare'],
  giving: ['Gifts', 'Donations', 'Welfare'], other: ['Haircuts', 'Phone', 'Gifts'], daily: ['Coffee', 'Movies', 'Gym'], subs: ['Music', 'Storage', 'News'], save: ['Travel', 'Business', 'School'], own: ['Materials', 'Tools', 'Travel'],
}
const CAT_WORDS = [
  [/barber|hair|salon|braid/, 'Haircuts'], [/phone|screen|charger|airtime/, 'Phone'], [/\bkey|lock|drill|hammer|tool|nail/, 'Tools'], [/cake|party|balloon|birthday/, 'Birthdays'], [/\bpet|\bdog|\bvet/, 'Pets'],
  [/gym|football/, 'Fitness'], [/park/, 'Parking'], [/gift|present/, 'Gifts'], [/tyre/, 'Tyres'], [/coffee|snack|biscuit/, 'Snacks'], [/visa|passport|flight|hotel/, 'Travel'],
]
const BILLS = {
  home: ['Water', 'DSTV', 'Refuse collection'], car: ['Roadworthy certificate', 'Car insurance', 'Next service'], family: ['School fees', 'NHIS renewal', 'Clinic visit'], giving: ['Tithe', 'Welfare dues'],
  subs: ['Netflix', 'iCloud', 'Phone data'], supplies: ['Gas refill'], other: ['Phone data'], daily: ['Gym'], save: ['Susu'], own: ['Subscription'],
}
const SPEND = {
  supplies: ['Rice 5kg', 'Milk', 'Tomatoes'], home: ['ECG prepaid', 'Water', 'Plumber'], car: ['Fuel', 'Bolt', 'Car wash'], family: ['Pharmacy', 'School books'], giving: ['Tithe', 'Funeral contribution'],
  other: ['Barber', 'Phone case'], daily: ['Lunch', 'Bolt', 'Shoes'], subs: ['Netflix', 'Phone data'], save: ['Laptop'], own: ['Materials'],
}
export const POT_IDEAS = { household: ['Pets', 'Holidays', 'Studio'], personal: ['Gym', 'Side project', 'Travel'] }
const BANKS = ['GCB Bank', 'Ecobank', 'Fidelity', 'Absa', 'Stanbic']
const v = (x) => ({ v: x })

export const spendIdeas = (m, f, pot) => {
  const own = habits(m, pot ? { potId: pot.id } : {}).filter((h) => !has(m.bills.map((b) => b.name), h.title)).map((h) => ({ v: h.title, habit: h }))
  return own.length ? own : (SPEND[pot?.kind] || SPEND.other).map(v)
}
export const incomeIdeas = (m) => { const l = habits(m, { income: true }).map((h) => ({ v: h.title, habit: h })); return l.length ? l : ['Salary', 'Refund', 'Gift'].map(v) }
export const billIdeas = (m, pot) => {
  const have = m.bills.map((b) => b.name)
  const regular = habits(m, pot ? { potId: pot.id } : {}).filter((h) => h.n > 1 && h.hi - h.lo > 24 && h.potId !== m.supplies?.id && !has(have, h.title)).map((h) => ({ v: h.title, habit: h }))
  return [...regular, ...(BILLS[pot?.kind] || BILLS.home).filter((n) => !have.some((b) => b.toLowerCase().includes(n.toLowerCase()))).map(v)]
}
export const catIdeas = (pot, words = '') => {
  const hit = CAT_WORDS.find((x) => x[0].test(String(words).toLowerCase()))
  return [...new Set([...(hit ? [hit[1]] : []), ...(CATS[pot?.kind] || CATS.own)])].filter((x) => !has(potCats(pot), x)).map(v)
}
const SAVE_IDEAS = ['Emergency fund', 'House', 'School fees', 'Travel']
export const potIdeas = (account, have, saving) => (saving ? SAVE_IDEAS : POT_IDEAS[account]).filter((n) => !has(have, n)).map(v)
export const walletIdeas = (kind, cur, have) => (kind === 'Other' ? ['Susu box', 'Safe at home', 'Prepaid card'] : cur !== 'GHS' ? ['Business account', 'Dollar account'] : BANKS).filter((n) => !has(have, n)).map(v)
// Names offered while adding a wallet during setup
export const walletNames = (kind, have) => (kind === 'Bank' ? ['GTBank', ...BANKS] : ['MTN MoMo', 'Telecel Cash', 'AT Money', 'GTBank', 'Payoneer', 'Treasury bills', 'Susu', 'Cash']).filter((n) => !has(have, n))
export const WALLET_KINDS = ['Bank', 'MTN MoMo', 'Telecel Cash', 'AT Money', 'Cash', 'Payoneer', 'Grey', 'Wise', 'PayPal', 'Other']
export const SAVING_KINDS = ['Savings account', 'Treasury bills', 'Fixed deposit', 'Mutual fund', 'Shares', 'Susu', 'Pension']
export const SAVING_WALLET = /saving|treasury|t-?bill|fixed deposit|mutual fund|\bfund\b|shares|stocks|susu|pension|invest/i
export const DOLLAR_WALLET = /Payoneer|Grey|Wise|PayPal/
export const uniqueName = (n, have) => { const k = have.filter((x) => x.startsWith(n)).length; return k ? `${n} ${k + 1}` : n }
