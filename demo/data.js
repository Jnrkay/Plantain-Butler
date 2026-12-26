// A made-up household. Everyone and everything here is invented, and dates move with today.
const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d }
const pad = (n) => String(n).padStart(2, '0')
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const NOW = new Date()
// The nth of a month, `back` months ago
const nth = (back, d) => iso(new Date(NOW.getFullYear(), NOW.getMonth() - back, d, 12))
const today = iso(NOW)

export const AMA = '0a000000-0000-4000-8000-0000000000a1', KOFI = '0a000000-0000-4000-8000-0000000000b2', NEW = '0a000000-0000-4000-8000-0000000000c3'
export const HOME = '1a000000-0000-4000-8000-000000000001', MINE = '1a000000-0000-4000-8000-000000000002', NEW_HOME = '1a000000-0000-4000-8000-000000000003', NEW_MINE = '1a000000-0000-4000-8000-000000000004'
export const USERS = {
  [AMA]: { id: AMA, email: 'ama@example.com', meta: { name: 'Ama Mensah', called: 'Ama Mensah', claude: true }, homes: { household: HOME, personal: MINE } },
  [NEW]: { id: NEW, email: 'you@example.com', meta: {}, homes: { household: NEW_HOME, personal: NEW_MINE } },
}

export function seed() {
  const opened = `${nth(5, 1)}T08:00:00.000Z`, T = { households: [], member_settings: [], wallets: [], pots: [], entries: [], bills: [], inventory_items: [], transactions: [], shopping_items: [], inbox: [], text_sources: [], text_rules: [], text_links: [], butler_memories: [], butler_chats: [] }
  let n = 0
  const id = (p) => `${p}${++n}`, base = (h) => ({ household_id: h, created_at: opened })
  const house = (h, profile, user, set = true) => { T.households.push({ id: h, profile, budgets: {}, learning: {} }); if (set) T.member_settings.push({ household_id: h, user_id: user, setup_at: opened, main_currency: 'GHS', remind_days: 3 }) }
  const wallet = (h, name, currency, opening, sort, k = id('w')) => { T.wallets.push({ ...base(h), id: k, name, currency, opening, opened_at: opened, sort }); return k }
  const pot = (h, kind, type, name, plan, opening, categories, sort) => { const k = `${h}:${kind}${kind === 'own' ? n++ : ''}`; T.pots.push({ ...base(h), id: k, kind, type, name, plan, opening, opened_at: opened, categories, butler_name: null, sort }); return k }
  const entry = (h, x) => { if (x.date > today) return; T.entries.push({ ...base(h), id: id('e'), kind: 'out', title: '', currency: 'GHS', wallet_id: null, to_wallet_id: null, to_amount: null, pot_id: null, to_pot_id: null, category: null, store: null, one_off: false, bill_id: null, source: 'typed', logged_at: `${x.date}T${pad(9 + (n % 10))}:15:00.000Z`, created_by: AMA, ...x, base: x.base ?? x.amount }) }

  /* ---------- the household ---------- */
  house(HOME, { onboarded: true, name: 'Ama', household: 'Our home', monthlyBudget: 1500, stores: ['Adabraka Market', 'Osu Superstore'], goals: { [`${HOME}:save`]: 20000 }, progress: { hideChecklist: true } }, AMA)
  const bank = wallet(HOME, 'GTBank', 'GHS', 9800, 0), momo = wallet(HOME, 'Telecel Cash', 'GHS', 1450, 1), cash = wallet(HOME, 'Cash', 'GHS', 380, 2), usd = wallet(HOME, 'Payoneer', 'USD', 420, 3), tbill = wallet(HOME, 'Treasury bills', 'GHS', 6500, 4)
  T.households[0].profile.savings = { [tbill]: `${HOME}:save` }
  pot(HOME, 'supplies', 'stock', 'House supplies', 1500, 600, [], 0)
  const bills = pot(HOME, 'home', 'due', 'Home and bills', 3600, 1400, ['Rent', 'Power and water', 'Internet and TV', 'House help', 'Repairs'], 1), car = pot(HOME, 'car', 'due', 'Getting around', 1200, 300, ['Fuel', 'Car care', 'Insurance and papers', 'Rides'], 2)
  const give = pot(HOME, 'giving', 'due', 'Giving', 800, 200, ['Church', 'Family support', 'Funerals and weddings'], 3), out = pot(HOME, 'daily', 'plain', 'Day to day', 900, 250, ['Eating out', 'Rides', 'Clothes'], 4), save = pot(HOME, 'save', 'plain', 'Savings', 1000, 7200, [], 5), other = pot(HOME, 'other', 'plain', 'Everything else', 0, 0, [], 9)
  for (let b = 5; b >= 0; b--) {
    const at = (d) => nth(b, d), w = (5 - b) * 40
    entry(HOME, { kind: 'in', title: 'Salary', amount: 8000 + w * 5, wallet_id: bank, date: at(1) })
    if (b % 2 === 0) entry(HOME, { kind: 'in', title: 'Client project', amount: 260 + w, currency: 'USD', base: (260 + w) * 11.6, wallet_id: usd, date: at(9) })
    for (const [p, a] of [[`${HOME}:supplies`, 1300], [bills, 3600], [car, 1200], [give, 800], [out, 900], [save, 1000]]) entry(HOME, { kind: 'move', amount: a, pot_id: other, to_pot_id: p, date: at(1) })
    entry(HOME, { title: 'Rent', amount: 2200, wallet_id: bank, pot_id: bills, category: 'Rent', date: at(3) })
    entry(HOME, { title: 'Light bill', amount: 380 + w, wallet_id: momo, pot_id: bills, category: 'Power and water', date: at(6) })
    entry(HOME, { title: 'Internet', amount: 399, wallet_id: momo, pot_id: bills, category: 'Internet and TV', date: at(11) })
    entry(HOME, { title: 'House help', amount: 450, wallet_id: cash, pot_id: bills, category: 'House help', date: at(24), created_by: KOFI })
    entry(HOME, { title: 'Fuel', amount: 400, wallet_id: bank, pot_id: car, category: 'Fuel', date: at(5) })
    entry(HOME, { title: 'Fuel', amount: 420, wallet_id: bank, pot_id: car, category: 'Fuel', date: at(18), created_by: KOFI })
    if (b === 2) entry(HOME, { title: 'New tyres', amount: 1600, wallet_id: bank, pot_id: car, category: 'Car care', one_off: true, date: at(14) })
    entry(HOME, { title: 'Offering', amount: 200, wallet_id: cash, pot_id: give, category: 'Church', date: at(7) })
    entry(HOME, { title: 'Mum', amount: 350, wallet_id: momo, pot_id: give, category: 'Family support', date: at(12) })
    entry(HOME, { title: 'Waakye', amount: 45, wallet_id: momo, pot_id: out, category: 'Eating out', date: at(4) })
    entry(HOME, { title: 'Dinner out', amount: 280 + w, wallet_id: bank, pot_id: out, category: 'Eating out', date: at(13), created_by: KOFI })
    entry(HOME, { title: 'Ride to work', amount: 60, wallet_id: momo, pot_id: out, category: 'Rides', date: at(16) })
    entry(HOME, { title: 'Shoes', amount: 240, wallet_id: bank, pot_id: out, category: 'Clothes', one_off: b === 0, date: at(21) })
    entry(HOME, { kind: 'swap', title: '', amount: 900, wallet_id: bank, to_wallet_id: momo, to_amount: 900, date: at(2) })
    entry(HOME, { kind: 'swap', title: '', amount: 700, wallet_id: bank, to_wallet_id: cash, to_amount: 700, date: at(2) })
  }
  const bill = (h, name, amount, p, category, due, repeats = 'month') => T.bills.push({ ...base(h), id: id('b'), name, amount, pot_id: p, category, due, day: Number(due.slice(8)), repeats })
  bill(HOME, 'Internet', 399, bills, 'Internet and TV', iso(day(2))); bill(HOME, 'Rent', 2200, bills, 'Rent', iso(day(8))); bill(HOME, 'Light bill', 420, bills, 'Power and water', iso(day(11)))
  bill(HOME, 'Tithe', 500, give, 'Church', iso(day(5))); bill(HOME, 'Car insurance', 1850, car, 'Insurance and papers', iso(day(23)), 'year'); bill(HOME, 'House help', 450, bills, 'House help', iso(day(29)))

  /* ---------- shopping and stock ---------- */
  const goods = [
    ['Rice, 5kg', 'Rice', 'Royal Umbrella', 'Grains', 168, 1, 30, 2], ['Frytol oil, 2L', 'Cooking oil', 'Frytol', 'Cooking', 96, 1, 24, 1], ['Milo, 400g', 'Chocolate drink', 'Milo', 'Beverages', 58, 2, 26, 1],
    ['Ideal milk', 'Evaporated milk', 'Ideal', 'Dairy', 14, 6, 14, 2], ['Voltic water, 1.5L', 'Water', 'Voltic', 'Beverages', 42, 2, 9, 1], ['Eggs, crate', 'Eggs', '', 'Protein', 68, 1, 16, 1],
    ['Tomatoes', 'Tomatoes', '', 'Produce', 40, 1, 8, 0], ['Plantain, bunch', 'Plantain', '', 'Produce', 55, 1, 10, 3], ['Bread', 'Bread', '', 'Bakery', 18, 1, 5, 1], ['Toilet roll, 10 pack', 'Toilet roll', 'Softcare', 'Household', 62, 1, 28, 6],
  ]
  goods.forEach(([item, type, brand, category, price, qty, gap, left], g) => {
    let last = null, k = 0
    for (let d = 150; d > (g % 5) + 1; d -= gap) {
      const date = iso(day(-d)), p = Math.round(price * (0.86 + 0.14 * (1 - d / 150)))
      T.transactions.push({ household_id: HOME, id: id('t'), item, qty, price: p, category, store: ++k % 3 ? 'Adabraka Market' : 'Osu Superstore', date, brand, product_type: type, wallet_id: k % 2 ? momo : cash, paid: null, created_at: `${date}T17:20:00.000Z`, created_by: k % 3 ? AMA : KOFI })
      last = { date, p }
    }
    T.inventory_items.push({ ...base(HOME), id: id('i'), name: item, qty: left, full_qty: Math.max(qty, left), category, status: left === 0 ? 'low' : left <= qty / 2 ? 'medium' : 'high', last_price: last.p, last_purchased: last.date, store: 'Adabraka Market', due_ack: null, brand, product_type: type })
  })
  const list = (name, qty, est_price, category, checked = false) => T.shopping_items.push({ ...base(HOME), id: id('s'), name, qty, est_price, category, store: 'Adabraka Market', checked })
  list('Tomatoes', 1, 40, 'Produce'); list('Frytol oil, 2L', 1, 96, 'Cooking'); list('Bread', 2, 18, 'Bakery', true)

  /* ---------- waiting in Review ---------- */
  const text = (source, kind, title, amount, h, balance = null) => T.inbox.push({ id: id('x'), user_id: AMA, household_id: HOME, source, kind, title, party: title, key: `${kind}:${title.toLowerCase()}`, amount, fee: 0, currency: 'GHS', balance, happened_at: new Date(Date.now() - h * 3600e3).toISOString(), created_at: new Date().toISOString(), note: null, hash: id('h'), status: 'new', entry_id: null })
  text('telecel', 'out', 'Fuel', 420, 2); text('gtbank', 'out', 'Osu Superstore', 186, 5); text('telecel', 'out', 'Abena Owusu', 150, 20)
  T.text_sources.push({ user_id: AMA, source: 'telecel', label: 'Telecel Cash', household_id: HOME, wallet_id: momo, balance: null, balance_at: null }, { user_id: AMA, source: 'gtbank', label: 'GTBank', household_id: HOME, wallet_id: bank, balance: null, balance_at: null })
  T.text_links.push({ user_id: AMA, created_at: opened, last_at: new Date(Date.now() - 2 * 3600e3).toISOString() })
  T.butler_memories.push({ ...base(HOME), id: id('m'), scope: 'household', fact: 'Buys rice in 5kg bags, about once a month', user_id: AMA }, { ...base(HOME), id: id('m'), scope: 'personal', fact: 'Gets paid on the 1st', user_id: AMA })

  /* ---------- Ama's own account ---------- */
  house(MINE, { onboarded: true, name: 'Ama', goals: { [`${MINE}:save`]: 3000 }, progress: {} }, AMA)
  const own = wallet(MINE, 'My MoMo', 'GHS', 900, 0)
  const me = pot(MINE, 'daily', 'plain', 'Day to day', 400, 200, ['Eating out', 'Rides', 'Clothes'], 0), subs = pot(MINE, 'subs', 'due', 'Subscriptions', 200, 100, ['Apps', 'Phone and data'], 1), rest = pot(MINE, 'other', 'plain', 'Everything else', 0, 0, [], 9)
  pot(MINE, 'save', 'plain', 'Savings', 200, 400, [], 2)
  for (let b = 2; b >= 0; b--) {
    entry(MINE, { kind: 'in', title: 'From salary', amount: 1000, wallet_id: own, date: nth(b, 2) })
    entry(MINE, { kind: 'move', amount: 400, pot_id: rest, to_pot_id: me, date: nth(b, 2) }); entry(MINE, { kind: 'move', amount: 200, pot_id: rest, to_pot_id: subs, date: nth(b, 2) })
    entry(MINE, { title: 'Hair', amount: 180, wallet_id: own, pot_id: me, date: nth(b, 10) }); entry(MINE, { title: 'Music', amount: 35, wallet_id: own, pot_id: subs, category: 'Apps', date: nth(b, 4) }); entry(MINE, { title: 'Lunch', amount: 65, wallet_id: own, pot_id: me, category: 'Eating out', date: nth(b, 17) })
  }
  bill(MINE, 'Music', 35, subs, 'Apps', iso(day(9)))

  /* ---------- someone who has just signed up ---------- */
  house(NEW_HOME, {}, NEW, false); house(NEW_MINE, {}, NEW, false)
  return T
}
