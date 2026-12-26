// The first look round: what each screen says the first time someone opens it, and how what they have
// already been shown is kept. Everything here is plain data, so it can be checked without a screen.
// A stop is [where it is on the screen, title, words]. `v` is the kind of pot, when the words depend on it.
const tip = (k) => `[data-tip="${k}"]`
const stock = (v) => v === 'supplies'

export const TOURS = {
  home: [
    ['main .nr', 'All your money in one number', "Every wallet, added up. Tap it to see what you've spent this month."],
    ['main .tiles .pot', 'Split into pots', 'Each card is money set aside for one thing. It turns amber when something needs you.'],
    [`.id-tabs ${tip('up')}`, "See what's due", 'Every bill is on one calendar, so you know what to keep aside.'],
    [`.id-tabs ${tip('butler')}`, 'Ask your butler', 'It knows your pots and bills. Ask it anything, or tell it what you spent.'],
    ['.id-tabs .plus', 'Add what you spend', 'Tap + and type it the way you would say it, like "fuel 400".'],
    ['', "That's the main bit", 'Each section shows you round the first time you open it. For all the details, there is a full list in Settings.'],
  ],
  wal: [
    ['main .tiles .pot', 'Where your money is kept', 'Pots are what the money is for. Moving it between pots never takes it out of a wallet.'],
    ['main .sw .lnk', 'Move between wallets', 'Took out cash, or sent money to MoMo? Move it here and your total stays right.'],
    ['main .hero2 .cp', 'Any currency', 'Each wallet keeps its own. Pick the one your total is shown in.'],
  ],
  pot: [
    [`main ${tip('left')}`, "What's left in this pot", "Tap it to switch to what you've spent."],
    [`main .cta>button,main ${tip('quick')}`, (v) => (v === 'save' ? 'Add to your savings' : 'Add to this pot'), (v) => (stock(v) ? 'Scan a receipt or add what you bought. It goes into your stock too.' : v === 'save' ? 'Tap here to move money in from another pot.' : 'Tap here to log a payment. It goes straight into this pot.')],
    ['main .ph .sq', 'Make it yours', 'Change its name, type, monthly amount and categories.'],
    ['.id-tabs', 'There is more inside', (v) => `Its ${stock(v) ? 'stock, spending, insights, shopping list and butler' : v === 'due' ? 'bills, spending, insights and its own butler' : 'spending, insights and its own butler'} are down here.`],
  ],
  stock: [
    [`main ${tip('row')}`, 'What you have at home', "Tap an item to change the count. The marks under the number show when it's running low."],
    [`main ${tip('plus')}`, 'Add an item', 'What you buy shows up here too, when you scan a receipt or log it.'],
  ],
  due: [
    ['main .il .ir', 'What this pot has to pay', 'The number is days to go. Amber means it is close, or the pot is short.'],
    ['main .pl48', 'Add a bill', 'Set how often it comes round and it stays on the calendar.'],
  ],
  spend: [
    [`main .dl,main ${tip('days')}`, 'Your month, day by day', 'Taller bars are the days you spent more.'],
    [`main .il .ir,main ${tip('row')}`, 'Every payment', (v) => (stock(v) ? 'Tap one to delete it. What it added comes back out of your stock.' : 'Tap one to change its pot or category, or mark it as a one-off.')],
  ],
  insights: [
    [`main ${tip('pace')}`, 'Are you on pace?', 'The dashed line is an even month. Stay under it and the pot lasts.'],
    [`main .sp,main ${tip('cats')}`, 'Where it goes', 'Your biggest categories, side by side.'],
    [`main ${tip('soon')}`, 'What runs out next', 'Worked out from how fast you use things. It gets better as you log more.'],
    [`main ${tip('price')}`, 'What got more expensive', 'How the price of things you buy often has changed.'],
  ],
  list: [
    [`main ${tip('gen')}`, 'Let it write the list', 'It adds everything that is running low.'],
    [`main ${tip('row')}`, 'Tick as you shop', 'Then log it all as bought in one go. If you scan the receipt, it ticks those for you.'],
  ],
  up: [
    ['main .cal', 'Tap a day', "See what's due and what you spent. Swipe across for other months."],
    [`main ${tip('pay')}`, 'Paid it?', 'Mark it paid and the money comes out of its pot. If it repeats, the next one is set for you.'],
    ['main .top .btn', 'Add a bill', 'Pick how often it comes round. Its pot turns amber before it is due.'],
  ],
  review: [
    ['main .rv .rb', 'Payments from your texts', 'They wait here, already matched to a pot. Tap one to change anything.'],
    ['main .rv .go.k', 'Looks right?', "Tap the tick and it's logged."],
    ['main .top .lnk', 'All correct?', 'Confirm them all in one go.'],
  ],
  butler: [
    [`main ${tip('say')}`, 'Ask it, or just tell it', (v) => (stock(v) ? 'Try "bought 2 bags of rice for 180", or ask what is running low.' : 'Try "fuel 400" to log a payment, or ask what is due this week.')],
    [`main ${tip('clip')}`, 'Send it a photo', 'A receipt, your fridge, a video or a PDF.'],
    [`main ${tip('memory')}`, 'It remembers', 'Tell it things like when you get paid. See what it knows here, and delete anything.'],
  ],
  add: [
    [`.id-sheet ${tip('quick')}`, 'One line is enough', 'Type "fuel 400" and it fills in the amount and picks the pot.'],
    [`.id-sheet ${tip('scan')}`, 'Or skip the typing', 'Scan a receipt, or paste a payment text.'],
    ['.id-sheet .seg', 'Not spending?', 'Switch here for money coming in, or to move money around.'],
  ],
  search: [['main .find input', 'Find any payment', 'Search by name, shop, pot or amount.']],
  settings: [
    ['main .rows', 'Household and Personal', 'Household is shared with the people you invite. Personal is only yours.'],
    [`main ${tip('features')}`, 'Everything it can do', 'The full list, with a way straight to each thing.'],
  ],
}
export const words = (x, v) => (typeof x === 'function' ? x(v) : x)

// What someone has seen: s is the next stop in each section (DONE when it is finished), skips counts
// sections they skipped, off means no more, and from is when they last asked to start again.
export const DONE = 99
export const blank = (from = 0) => ({ from, s: {}, skips: 0, off: false })
const tidy = (x) => ({ ...blank(), ...(x && typeof x === 'object' ? x : {}), s: { ...(x?.s || {}) } })
// The phone and the account may each know something the other does not. Seen anywhere is seen.
export function merge(a, b) {
  const x = tidy(a), y = tidy(b)
  if (x.from !== y.from) return x.from > y.from ? x : y
  for (const k in y.s) x.s[k] = Math.max(x.s[k] || 0, y.s[k] || 0)
  return { ...x, skips: Math.max(x.skips, y.skips), off: x.off || y.off }
}
export const same = (a, b) => { const x = tidy(a), y = tidy(b); return x.from === y.from && x.skips === y.skips && x.off === y.off && [...new Set([...Object.keys(x.s), ...Object.keys(y.s)])].every((k) => x.s[k] === y.s[k]) }
export const due = (seen, k) => !!TOURS[k] && !seen.off && (seen.s[k] || 0) < DONE
export const mark = (seen, k, n) => ({ ...seen, s: { ...seen.s, [k]: Math.max(seen.s[k] || 0, n) } })
// Skipping two sections means they would rather find out for themselves
export const skip = (seen, k) => { const skips = seen.skips + 1; return { ...mark(seen, k, DONE), skips, off: skips > 1 } }
// The next stop that is really on this screen, from stop i on. `here` says whether a place is there.
export function nextStop(k, i, here) {
  const l = TOURS[k], on = l.filter((s) => !s[0] || here(s[0]))
  while (i < l.length && !on.includes(l[i])) i++
  if (i >= l.length) return null
  return { k, i, stop: l[i], at: on.indexOf(l[i]), of: on.length, last: on[on.length - 1] === l[i], end: !l[i][0], marks: on.filter((s) => s[0]).length }
}
