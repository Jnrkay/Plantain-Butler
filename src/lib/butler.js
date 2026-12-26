// Butler's brain: what it knows about the app, the household snapshot it sees,
// and the actions (tools) it can take on the household's data.
import { today, uid } from './utils'
import { CATEGORIES } from './constants'
import { exact as money, lineTotal, sum, txInMonth, shiftMonth, monthlyBudget, stockOf, STOCK } from './derive'
import { typeOf, brandOf, typeKey, everyLabel, daysLeftLabel, ruleType, guessBrand } from './learn'
import { monthKey } from './utils'
import { MONTHS, M, at, months, newEntry, potCats } from './money'

export const APP_GUIDE = `HOW PLANTAIN BUTLER WORKS (use this to answer "how do I…" questions; name the exact buttons):
- Bar at the bottom: Home, Coming up, Review, Butler, and + on the right.
- Two separate accounts: Household (shared) and Personal (private). Tap the name at the top left of Home to open Settings and switch between them.
- Home: "Total balance" (tap it to see what was spent this month), the currency next to it, the eye icon to hide amounts, the magnifier to search. Below: Pots and Wallets (tap the word to switch), "Move", what is coming up, and money in and out over time.
- Wallets are where money is held (bank, MTN MoMo, cash, Payoneer). Pots are what it is for. "Everything else" holds whatever is not in another pot. A card turns amber only when it needs attention: a bill is due soon or late, the pot is short for a bill, or it is overspent.
- Log a payment: tap + , type it in "Quick entry" (like "fuel 200"), check the wallet and pot, Save. "Money in" adds income and can fill the pots with their monthly amounts. "Move" moves money between pots or between wallets. Each change shows Undo for a few seconds.
- Move money to the other account (Household to Personal or back): + → "Move" → "To Personal" or "To Household". It leaves a wallet here and lands in one there.
- Import history: Settings → "Import history". Payments from another money app, a bank or mobile money statement, a PDF, a photo of a notebook or pasted text. The app sorts them into pots, they check it, then tap "Import". Balances stay the same. Each import can be taken out again from the same place.
- Fix or delete a payment: tap it (from Search, a wallet, or a pot's Spend tab).
- Review: payments read from MoMo and bank texts. Nothing counts until it is confirmed. The tick confirms one, "Confirm" at the top does all that are ready, tapping a row lets you change the name, wallet or pot, or skip it. "Always confirm this one" does it for you next time. Money moved between your own wallets is matched and never counts as spending.
- Smart logging reads payment texts and payment alerts from bank, card and wallet apps on an iPhone (app alerts need iOS 27). A payment reported by both counts once. Set it up in Settings → "Set up smart logging" → "Make my link", then pick "Bank texts" or "App alerts" and follow the steps there. Once it works the row is called "Smart logging". Without the shortcut, use Review → "Paste a text". Texts are private to the person who got them until they confirm.
- Coming up: a calendar of bills. "Add" makes a bill (once, monthly or yearly). "Mark paid" logs the payment and moves the bill to its next date. "Top up" moves money into a pot that is short. "Looks regular" shows payments made three months running, with "Add bill".
- Open a pot to see its balance, bills, spending, insights and its own butler, who only knows about that pot. The dots at its top right open "Customise": name, monthly amount, type, categories, or merge into another pot. "New pot" and "New wallet" are the last cards on Home.
- Savings and investments: a Savings pot holds them, with a goal if you set one. Money kept somewhere of its own (treasury bills, a mutual fund, a fixed deposit, susu) is a wallet with "Savings or investment" ticked, and its whole balance counts in the Savings pot. Add one from the Savings pot, "Add a place". When it grows, tap that wallet, then "Update value". Moving money there is a move, not spending. To save inside a wallet you already have, open the Savings pot and tap "Add money".
- New savings pot: Home, "New pot", type Savings.
- A wallet's balance is off: tap the wallet. If the bank's last text said something else, tap "Use it". Otherwise "Edit", type the right balance, Save.
- House supplies is the pot for groceries and things that run out. Open it from Home. Its tabs: Home, Stock, Spend, Insights, List, Butler.
- Scan a receipt: + → "Scan receipt" (or House supplies → QUICK ADD → Scan a receipt). Butler reads every line. Check it, choose "Paid from", then "Confirm". Stock and the shopping list update.
- Stock: everything at home. Tap an item to change the count with − / +, set its status, see brands and prices, "Add to shopping list", "Edit item" or "Delete".
- List: the shopping list with an estimated total. "AUTO-GENERATE" builds it from low stock. Buying an item ticks it off, even a different brand of the same product type. Tick what is in the cart, then "Log as bought" logs it all together.
- House supplies Insights: spend against budget, by category, "Running out soon", by product or brand, and price changes.
- Butler (this chat): ask anything, or ask for changes: log a payment to any pot, log shopping, update stock, add to the list, change what a pot gets each month, open a screen. Every change shows an Undo button.
- Voice notes: tap the amber mic in the Butler chat, speak, then tap send (or × to cancel). Butler reads the transcript and replies. Up to 2 minutes.
- Attachments: the paperclip in the Butler chat sends photos (receipts, shelves, fridge, products), short videos, audio clips or PDFs. Butler looks at photos and video frames and reads what's said in audio/video. Send a receipt photo and Butler can log it for you.
- Chat history: the clock icon at the top of the Butler tab lists past conversations (private to each person) — tap one to reopen it, or the trash icon to delete it. The pen icon starts a new chat.
- Butler's memory: Butler remembers lasting things you tell it (diet, favourite or avoided brands, shopping habits, who's at home). The bookmark icon on the Butler tab (or "What Butler remembers" in History) shows everything it remembers; each memory is either "Household" (shared with everyone in the household) or "Only you". You can add or delete memories there, or just tell Butler "forget that".
- Settings (tap the name at the top left of Home): switch account, rename the household, People (Invite), Wallets, Bill reminders, AI Butlers (Names gives you, or the butler inside any pot, a name of its own; turn AI features on or off, see which AI is used and what it is sent, and see what you remember), Help ("Everything it can do" lists every feature with a way straight to it; "Show me around" starts the tips again), Feedback ("Send feedback" goes to the people who make the app), Save a backup, Change password, Sign out, Delete account.
- Delete account: Settings, at the bottom. It deletes everything only you can see. A shared household stays with the other people in it. It cannot be undone.
- The dots at the top right of House supplies: Household profile, Household & sharing, Budgets, My stores, Dietary preferences, Export and Import backup, Clear data.
- Invite someone: Settings → Invite → "Create invite link". It makes a link and a 6-letter code for one person that lasts 7 days. "Share link" sends both. The other person opens the link, creates an account or signs in, and taps Join. If they already use the app they can enter the code in Settings → Invite. Everyone in a household sees all of it. Nobody can see your Personal account.
- How Butler learns: every item has a product type (e.g. "Water") and a brand (e.g. "Voltic"). Usage is tracked per type, so buying any brand restocks that type. After a type has been bought on two different days, Butler estimates how fast the household uses it, counts stock down over time (shown with ≈), predicts when it runs out and flags it as running low. Correcting a count (− / +, "That's right", or the status buttons) teaches Butler — the estimate adjusts.
- Sync: data is saved to the account and works offline; changes upload when back online. Pull down from the top of any screen to sync now. A "new version" bar appears when the app updates — tap Refresh. Updates never erase data.
- Install on iPhone: open in Safari → Share → Add to Home Screen.
- Privacy: each household's data is only visible to its members.`

const whole = (n) => Math.round(n).toLocaleString('en-GB')
const byMonth = (l) => l.slice(-24).map((q) => `${M[q.m]} ${q.y} ${whole(q.in)}, ${whole(q.out)}`)
const potMonths = (m, p, n) => {
  const g = {}
  for (const t of m.tx) if (!t.in && t.potId === p.id) g[t.date.slice(0, 7)] = (g[t.date.slice(0, 7)] || 0) + t.base
  return Object.entries(g).sort().slice(-n).map(([k, a]) => `${M[+k.slice(5) - 1]} ${k.slice(0, 4)} ${whole(a)}`).join('; ') || 'nothing'
}

// Snapshot of the household for the system prompt
// Wallets, pots, bills and the latest payments, in cedis
export function moneyContext(m, account) {
  if (!m) return ''
  const gh = (n) => `GHS ${money(n)}`
  return `ACCOUNT: ${account === 'personal' ? 'Personal. Only this person can see it.' : 'Household, shared.'}
Total balance: ${gh(m.total)}. This month: in ${gh(m.earned)}, out ${gh(m.spent)}.
WALLETS: ${m.wallets.map((w) => `${w.name} ${w.currency} ${money(w.balance)}${w.saves ? ' (savings)' : ''}`).join('; ') || 'none'}
POTS:
${m.pots.map((p) => `${p.name}: ${gh(p.balance)} left, ${gh(p.spent)} spent this month${p.plan ? `, ${gh(p.plan)} planned each month` : ''}${p.goal ? `, goal ${gh(p.goal)}` : ''}. Categories: ${(p.kind === 'supplies' ? CATEGORIES : p.categories).join(', ') || 'none'}`).join('\n') || 'none'}
BILLS: ${m.bills.map((b) => `${b.name} ${b.amount ? gh(b.amount) : ''} due ${b.due} (${b.repeats === 'once' ? 'once' : `every ${b.repeats}`}, ${m.pot(b.potId)?.name || 'no pot'}${b.short ? `, pot is ${gh(b.short)} short` : ''})`).join('; ') || 'none'}
MONEY BY MONTH, in then out: ${byMonth(months(m)).join('; ')}
SPENT FROM EACH POT, by month: ${m.pots.map((p) => `${p.name}: ${potMonths(m, p, 6)}`).join(' | ')}
LATEST PAYMENTS (all pots):
${m.tx.slice(0, 25).map((t) => `${t.date} | ${t.in ? 'in' : 'out'} | ${t.title} | ${gh(t.base)} | ${t.in ? '-' : m.pot(t.potId)?.name || '-'}${t.category ? `, ${t.category}` : ''}`).join('\n') || 'none'}`
}

export function householdContext({ profile, transactions, inventory, shoppingList, model, name }) {
  const mk = monthKey(today())
  const monthTx = txInMonth(transactions, mk)
  const spent = sum(monthTx, lineTotal)
  const prevSpent = sum(txInMonth(transactions, shiftMonth(mk, -1)), lineTotal)
  const budget = monthlyBudget(profile)
  const cats = {}
  monthTx.forEach((t) => { const c = t.category || 'Other'; cats[c] = (cats[c] || 0) + lineTotal(t) })
  const types = Object.values(model || {}).sort((a, b) => b.spend - a.spend).slice(0, 40).map((T) => {
    const parts = [`${T.type}:`]
    if (T.items.length) parts.push(`stock ${T.learned ? '≈' : ''}${Math.round(T.estimate)}${T.learned && Math.abs(T.estimate - T.recorded) >= 0.5 ? ` (recorded ${T.recorded})` : ''}, ${STOCK[T.status]?.label || ''}`)
    if (T.learned) parts.push(`uses ${everyLabel(T.rate)}, runs out in ${T.estimate < 0.5 ? 'now' : daysLeftLabel(T.daysLeft)}`)
    else parts.push('usage not learned yet')
    if (T.avgPrice) parts.push(`avg GHS ${money(T.avgPrice)}`)
    if (T.brandList.length) parts.push(`brands: ${T.brandList.slice(0, 4).map((b) => `${b.brand} ×${b.units} @${money(b.avgPrice)}`).join(', ')}`)
    return parts.join(' ')
  }).join('\n')
  const items = inventory.slice(0, 60).map((i) => `${i.name} [${typeOf(i)}${brandOf(i) ? `, ${brandOf(i)}` : ''}] qty ${Math.round(i._est ?? i.qty)} ${STOCK[stockOf(i)].label}${i.lastPrice ? `, last GHS ${money(i.lastPrice)}` : ''}`).join('\n')
  const recent = [...transactions].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 25)
    .map((t) => `${t.date} | ${t.item} | ${typeOf(t)} | GHS ${money(t.price)} x${t.qty} | ${t.store || '-'}`).join('\n')
  return `Today: ${today()}. Currency: Ghana cedis — write amounts as "GHS 12.50".
Talking to: ${name || 'the user'}. Household: ${profile?.householdType || 'household'} (${profile?.adults || 1} adults, ${profile?.kids || 0} kids). Monthly budget: ${budget ? `GHS ${money(budget)}` : 'not set'}. Shops: ${(profile?.stores || []).join(', ') || 'unknown'}. Diet: ${profile?.dietaryPrefs || 'none given'}.
This month: GHS ${money(spent)} over ${monthTx.length} purchases${budget ? ` (${Math.round((spent / budget) * 100)}% of budget)` : ''}. Last month: GHS ${money(prevSpent)}.
By category this month: ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${c} GHS ${money(v)}`).join(', ') || 'none'}.

PRODUCT TYPES (Butler's learned model):
${types || 'none yet'}

STOCK ITEMS:
${items || 'none'}

SHOPPING LIST: ${shoppingList.map((s) => `${s.name} ×${s.qty}${s.checked ? ' (in cart)' : ''}`).join(', ') || 'empty'}

RECENT PURCHASES:
${recent || 'none'}`
}

const memoryBlock = (memories = [], meId) => {
  if (!memories.length) return 'Nothing yet.'
  return memories.slice(-80).map((m) => `[${m.id}] (${m.scope === 'personal' ? 'only this person' : 'household'}${m.scope === 'household' && m.user_id && meId && m.user_id !== meId ? ', added by another member' : ''}) ${m.fact}`).join('\n')
}

// The butler inside one pot: it sees that pot and nothing of the others
export function potContext(m, p) {
  const gh = (n) => `GHS ${money(n)}`, mine = m.tx.filter((t) => !t.in && t.potId === p.id), cats = {}
  p.month.forEach((t) => { const c = t.category || 'Not sorted'; cats[c] = (cats[c] || 0) + t.base })
  return `POT: ${p.name}. ${gh(p.balance)} left, ${gh(p.spent)} spent in ${MONTHS[at(m.now).getMonth()]}${p.plan ? `, ${gh(p.plan)} planned each month` : ''}${p.goal ? `, goal ${gh(p.goal)}` : ''}. Categories: ${potCats(p).join(', ') || 'none'}.
BY CATEGORY THIS MONTH: ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, a]) => `${c} ${gh(a)}`).join('; ') || 'none'}
BILLS: ${p.bills.map((b) => `${b.name} ${b.amount ? gh(b.amount) : ''} due ${b.due} (${b.repeats === 'once' ? 'once' : `every ${b.repeats}`}${b.short ? `, ${gh(b.short)} short` : ''})`).join('; ') || 'none'}
SPENT EACH MONTH: ${potMonths(m, p, 24)}
PAYMENTS, newest first:
${mine.slice(0, 60).map((t) => `${t.date} | ${t.title} | ${gh(t.base)} | ${t.category || 'not sorted'}${t.oneOff ? ' | one-off' : ''}`).join('\n') || 'none'}
OTHER POTS, which you cannot see into: ${m.pots.filter((x) => x.id !== p.id).map((x) => x.name).join(', ')}
WALLETS they can pay from: ${m.wallets.map((w) => `${w.name} (${w.currency})`).join(', ') || 'none'}`
}
function potPrompt(ctx) {
  const own = ctx.butler && ctx.butler !== 'Butler' ? ctx.butler : '', p = ctx.room
  return `You are ${own ? `${own}, ` : ''}the butler for one pot, "${p.name}", in the Plantain Butler app, for a home in Ghana.${own ? ' They chose that name for you, so answer to it.' : ''} You are warm and practical. You only look after ${p.name}. Another butler, the main one, sees every pot.

${APP_GUIDE}

Today: ${today()}. Talking to: ${ctx.name || 'the user'}. Write amounts as "GHS 12.50".
${potContext(ctx.money, p)}

WHAT YOU REMEMBER (use naturally, don't recite):
${memoryBlock(ctx.memories, ctx.userId)}

EARLIER CHATS ABOUT THIS POT: ${(ctx.recentChats || []).slice(0, 6).map((c) => `"${c.title}" (${String(c.updated_at).slice(0, 10)})`).join(', ') || 'none'}

HOW TO RESPOND:
- Be brief: 1 to 4 short sentences, or a short list. No markdown headings. Use **bold** sparingly.
- If the question is about another pot, the total, wallets or everything together, call pass_on with their question. Say in a few words that the main butler can answer it. Never guess about other pots.
- Use the tools when they ask you to change something. Do not claim you did it without calling the tool. After it runs, confirm in one short sentence. The app shows an Undo button.
- log_payment always goes in ${p.name}. If what they bought clearly belongs to another pot, use pass_on instead.
- If something is unclear, ask one quick question.
- Base answers on the data above. If something isn't there, say so. Never invent payments.
- When they tell you something lasting, call remember with one short third-person sentence. Use scope "household" for facts about the home, "personal" for things about just this person.
- You can see photos and still frames from videos. If one is a receipt or a bill for this pot, offer to log it. Messages starting "(Voice note)" were spoken, so read them generously.`
}

export function systemPrompt(ctx) {
  if (ctx.room && ctx.room.kind !== 'supplies') return potPrompt(ctx)
  const own = ctx.butler && ctx.butler !== 'Butler' ? ctx.butler : ''
  return `You are ${own ? `${own}, the butler. The household chose that name for you, so answer to it. You are` : 'Plantain Butler,'} a warm, practical household assistant inside the Plantain Butler app, for a home in Ghana. You help with spending, stock, shopping and using the app.

${APP_GUIDE}

MONEY:
${moneyContext(ctx.money, ctx.account)}

${ctx.account === 'personal' ? `Today: ${today()}. Talking to: ${ctx.name || 'the user'}. Write amounts as "GHS 12.50". Stock, shopping and receipts belong to the Household account, so ask them to switch to it for those.` : `HOUSE SUPPLIES:
${householdContext(ctx)}`}

WHAT YOU REMEMBER (from earlier conversations — use naturally, don't recite):
${memoryBlock(ctx.memories, ctx.userId)}

RECENT CONVERSATIONS: ${(ctx.recentChats || []).slice(0, 6).map((c) => `"${c.title}" (${String(c.updated_at).slice(0, 10)})`).join(', ') || 'none'}

HOW TO RESPOND:
- Be brief: 1–4 short sentences, or a short list. No markdown headings. Use **bold** sparingly.
- Use the tools whenever the user asks you to change something (add to list, log a purchase, update a count, add stock, change a pot's monthly amount, open a screen). Don't claim you did something without calling the tool. After tools run, confirm in one short sentence — the app shows an Undo button.
- If a request is ambiguous (e.g. which item, what price), ask one quick question instead of guessing. Prices are optional when logging; use the last known price if the user doesn't give one.
- For "how do I…" questions, give the exact steps using the button names above. Offer to do it for them when a tool can.
- For groceries and things kept at home use log_purchase. For anything else (fuel, bills, church, school, eating out) use log_payment with the right pot.
- Base answers on the data above; if something isn't there, say so. Never invent purchases or prices.
- MEMORY: when the user tells you something lasting about their household or themselves — diet or allergies they mention, brands they like or avoid, pack sizes they buy, when/where they shop, who lives there, goals like "spend less on drinks", how they like answers — call remember right away, in one short third-person sentence (e.g. "Prefers Voltic water in packs of 12"). Use scope "household" for facts about the home that everyone shares; "personal" for things about just this person or anything they'd likely keep private. Don't remember one-off requests, things already in the data above, or anything already remembered. If a remembered fact changes, forget the old id and remember the new one. If asked to forget something, call forget.
- If the user refers to an earlier conversation ("what did we say about…"), use recall_conversations.
- ATTACHMENTS: you can see photos and still frames from videos; audio arrives as a transcript. Describe what matters for the household (items, brands, sizes, prices, what's running low). If a photo is a receipt, read every line (item, qty, unit price, store, date) and offer to log it — or log it straight away if they asked — with log_purchase. If it's a shelf, fridge or pantry, offer to update stock counts. Messages starting "(Voice note)" were spoken: transcription can mishear local words, so read generously and ask if unsure.`
}

/* ---------- tools ---------- */
const itemsArray = (props, required) => ({ type: 'array', items: { type: 'object', properties: props, required } })
export const TOOLS = [
  {
    name: 'add_to_shopping_list',
    description: 'Add items to the shopping list.',
    input_schema: { type: 'object', properties: { items: itemsArray({ name: { type: 'string' }, qty: { type: 'number' } }, ['name']) }, required: ['items'] },
  },
  {
    name: 'remove_from_shopping_list',
    description: 'Remove items from the shopping list by name.',
    input_schema: { type: 'object', properties: { names: { type: 'array', items: { type: 'string' } } }, required: ['names'] },
  },
  {
    name: 'log_purchase',
    description: 'Record a purchase (things the household bought). Adds to spending and restocks inventory.',
    input_schema: {
      type: 'object',
      properties: {
        store: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD, default today' },
        items: itemsArray({
          name: { type: 'string' }, qty: { type: 'number' }, unit_price: { type: 'number', description: 'GHS per unit; omit if unknown' },
          brand: { type: 'string' }, type: { type: 'string', description: 'generic product type e.g. Water' },
          category: { type: 'string', enum: CATEGORIES },
        }, ['name']),
      },
      required: ['items'],
    },
  },
  {
    name: 'log_payment',
    description: 'Record money spent that is not household shopping: fuel, bills, school, church, eating out and so on. Takes it from a wallet and a pot.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'short name, e.g. Fuel' }, amount: { type: 'number', description: "in the wallet's own currency" },
        pot: { type: 'string', description: 'name of the pot; leave out for Everything else' }, category: { type: 'string', description: 'one of that pot\'s categories, if one fits' },
        wallet: { type: 'string', description: 'name of the wallet; leave out for the usual one' }, date: { type: 'string', description: 'YYYY-MM-DD, default today' },
      },
      required: ['title', 'amount'],
    },
  },
  {
    name: 'set_stock_count',
    description: 'Set how many of an item are at home right now (a stock count). Also teaches Butler how fast the household uses it.',
    input_schema: { type: 'object', properties: { items: itemsArray({ name: { type: 'string' }, count: { type: 'number' } }, ['name', 'count']) }, required: ['items'] },
  },
  {
    name: 'add_stock_items',
    description: 'Add things the household already has at home (not a purchase, no spending).',
    input_schema: {
      type: 'object',
      properties: { items: itemsArray({ name: { type: 'string' }, qty: { type: 'number' }, brand: { type: 'string' }, type: { type: 'string' }, category: { type: 'string', enum: CATEGORIES } }, ['name']) },
      required: ['items'],
    },
  },
  {
    name: 'set_monthly_budget',
    description: 'Set how much a pot gets each month, in GHS. Leave out pot for House supplies (the grocery budget).',
    input_schema: { type: 'object', properties: { amount: { type: 'number' }, pot: { type: 'string', description: 'name of the pot' } }, required: ['amount'] },
  },
  {
    name: 'open_screen',
    description: 'Take the user to a screen in the app.',
    input_schema: { type: 'object', properties: { screen: { type: 'string', enum: ['home', 'coming_up', 'review', 'smart_logging', 'wallets', 'settings', 'stock', 'spend', 'insights', 'list', 'scan_receipt', 'add_items', 'household_sharing', 'budgets'] } }, required: ['screen'] },
  },
  {
    name: 'remember',
    description: 'Save a lasting fact or preference to Butler\'s memory so future conversations can use it.',
    input_schema: { type: 'object', properties: { fact: { type: 'string', description: 'one short third-person sentence' }, scope: { type: 'string', enum: ['household', 'personal'] } }, required: ['fact', 'scope'] },
  },
  {
    name: 'forget',
    description: 'Delete a memory by its id (shown in square brackets in WHAT YOU REMEMBER).',
    input_schema: { type: 'object', properties: { memory_id: { type: 'string' } }, required: ['memory_id'] },
  },
  {
    name: 'recall_conversations',
    description: 'Search this person\'s past Butler conversations for what was said before. Empty query returns recent messages.',
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
  {
    name: 'find_purchases',
    description: 'Search all past purchases and payments, imported ones too, by name, brand, product type, category or store. Returns up to 40 matches (newest first) and how much they add up to. Use for questions the summary above can\'t answer.',
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
]

const norm = (s) => String(s || '').toLowerCase().trim()
const findInv = (inventory, name) => {
  const n = norm(name)
  return inventory.find((i) => norm(i.name) === n)
    || inventory.find((i) => norm(i.name).includes(n) || n.includes(norm(i.name)))
    || inventory.find((i) => norm(typeOf(i)) === n)
}

// Runs a tool against the app. `app()` returns the latest props each time (state changes between tools).
// Returns { result: string for the model, summary?: string for the user, mutated?: boolean }
export async function runTool(name, input, app) {
  const a = app()
  switch (name) {
    case 'add_to_shopping_list': {
      const items = (input.items || []).filter((x) => x?.name)
      a.addToShoppingList(items.map((x) => ({ name: x.name, qty: Number(x.qty) || 1 })))
      return { result: `Added ${items.length} item(s).`, summary: `Added ${items.map((x) => `${x.name}${Number(x.qty) > 1 ? ` ×${Number(x.qty)}` : ''}`).join(', ')} to your list`, mutated: true }
    }
    case 'remove_from_shopping_list': {
      const names = new Set((input.names || []).map(norm))
      const keep = a.shoppingList.filter((s) => !names.has(norm(s.name)))
      const removed = a.shoppingList.length - keep.length
      if (!removed) return { result: 'None of those were on the list.' }
      a.saveSL(keep)
      return { result: `Removed ${removed}.`, summary: `Removed ${removed} item${removed === 1 ? '' : 's'} from your list`, mutated: true }
    }
    case 'log_purchase': {
      const items = (input.items || []).filter((x) => x?.name).map((x) => {
        const known = findInv(a.inventory, x.name)
        return {
          item: known && norm(known.name) === norm(x.name) ? known.name : x.name,
          qty: Number(x.qty) || 1,
          price: x.unit_price !== undefined && x.unit_price !== null ? Number(x.unit_price) || 0 : Number(known?.lastPrice) || 0,
          brand: x.brand || '', productType: x.type || '',
          category: CATEGORIES.includes(x.category) ? x.category : known?.category || 'Other',
        }
      })
      if (!items.length) return { result: 'No items given.' }
      const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date || '') ? input.date : today()
      a.addTransaction(items, input.store || a.profile?.stores?.[0] || '', date)
      a.markProgress?.('logged')
      const total = items.reduce((s, x) => s + x.price * x.qty, 0)
      return { result: `Logged ${items.length} item(s), total GHS ${money(total)}.`, summary: `Logged ${items.map((x) => `${x.item} ×${x.qty}`).join(', ')} · GHS ${money(total)}`, mutated: true }
    }
    case 'log_payment': {
      const m = a.money?.m, amount = Number(input.amount), byName = (l, n) => (n ? l.find((x) => norm(x.name) === norm(n)) || l.find((x) => norm(x.name).includes(norm(n))) : null)
      if (!m || !(amount > 0)) return { result: 'An amount above zero is needed.' }
      const wallet = byName(m.wallets, input.wallet) || m.payFrom[0], own = a.room && a.room.kind !== 'supplies' ? m.pot(a.room.id) : null, pot = own || byName(m.pots, input.pot) || m.other
      if (!wallet) return { result: 'There is no wallet yet. Ask them to add one on Home, under Wallets.' }
      if (pot?.kind === 'supplies') return { result: 'That is household shopping. Use log_purchase.' }
      const category = (pot?.categories || []).find((c) => norm(c) === norm(input.category)) || '', date = /^\d{4}-\d{2}-\d{2}$/.test(input.date || '') ? input.date : today()
      a.money.store.update('entries', (l) => [newEntry({ title: String(input.title).slice(0, 80), amount, currency: wallet.currency, base: Math.round(amount * a.money.rates[wallet.currency] * 100) / 100, walletId: wallet.id, potId: pot?.id || null, category, date, source: 'butler' }), ...l])
      return { result: `Logged ${wallet.currency} ${money(amount)} from ${wallet.name}, pot ${pot?.name}.`, summary: `Logged ${input.title} · ${wallet.currency} ${money(amount)} from ${pot?.name || wallet.name}`, mutated: true }
    }
    case 'set_stock_count': {
      const done = [], missing = []
      for (const x of input.items || []) {
        const cur = app().inventory
        const item = findInv(cur, x.name)
        if (!item) { missing.push(x.name); continue }
        const m = item._model
        const base = m ? { key: m.key, anchor: m.anchor, baseRate: m.baseRate, recorded: m.recorded, itemEst: { ...m.itemEst } } : null
        app().recordCount(item.id, Math.max(0, Number(x.count) || 0), base)
        done.push(`${item.name} → ${Number(x.count) || 0}`)
        await new Promise((r) => setTimeout(r, 60))
      }
      return {
        result: `${done.length ? `Updated: ${done.join('; ')}.` : ''}${missing.length ? ` Not in stock list: ${missing.join(', ')} (use add_stock_items).` : ''}`,
        summary: done.length ? `Updated stock: ${done.join(', ')}` : undefined, mutated: !!done.length,
      }
    }
    case 'add_stock_items': {
      const items = (input.items || []).filter((x) => x?.name)
      const inv = [...a.inventory]
      items.forEach((x) => {
        const hit = inv.find((i) => norm(i.name) === norm(x.name))
        const qty = Number(x.qty) || 1
        if (hit) inv[inv.indexOf(hit)] = { ...hit, qty, fullQty: Math.max(Number(hit.fullQty) || 0, qty), status: 'high' }
        else {
          inv.push({
            id: uid(), name: x.name, qty, fullQty: qty, status: 'high', category: CATEGORIES.includes(x.category) ? x.category : 'Other',
            brand: x.brand || guessBrand(x.name), productType: x.type || ruleType(x.name),
          })
        }
      })
      a.saveInv(inv)
      return { result: `Added ${items.length} item(s) to stock.`, summary: `Added to stock: ${items.map((x) => `${x.name} ×${Number(x.qty) || 1}`).join(', ')}`, mutated: true }
    }
    case 'set_monthly_budget': {
      const amount = Math.max(0, Number(input.amount) || 0), list = a.money?.m.pots || [], named = norm(input.pot)
      const pot = a.room && a.room.kind !== 'supplies' ? a.room : named ? list.find((p) => norm(p.name) === named) || list.find((p) => norm(p.name).includes(named)) : null
      if (named && !pot) return { result: `There is no pot called ${input.pot}. The pots are ${list.map((p) => p.name).join(', ')}.` }
      if (!pot && a.money && !a.money.m.supplies) return { result: `Ask which pot. They are ${list.map((p) => p.name).join(', ')}.` }
      if (pot && pot.kind !== 'supplies') {
        a.money.store.update('pots', (l) => l.map((p) => (p.id === pot.id ? { ...p, plan: amount } : p)))
        return { result: `${pot.name} now gets GHS ${money(amount)} a month.`, summary: `${pot.name} is now GHS ${money(amount, 0)} a month`, mutated: true }
      }
      a.saveProfile({ ...a.profile, monthlyBudget: amount })
      return { result: `Budget set to GHS ${money(amount)}.`, summary: `Monthly budget set to GHS ${money(amount, 0)}`, mutated: true }
    }
    case 'open_screen': {
      const s = input.screen
      const pages = { stock: 'inventory', spend: 'transactions', insights: 'analytics', list: 'shopping' }
      const sheets = { scan_receipt: 'receipt', add_items: 'manual', household_sharing: 'household', budgets: 'budgets' }
      const main = { home: { tab: 'home' }, coming_up: { tab: 'up' }, review: { tab: 'review' }, smart_logging: { page: 'texts' }, wallets: { page: 'wallets' }, settings: { page: 'settings' } }
      if (main[s]) a.money.go(main[s])
      else if (pages[s]) a.setPage(pages[s])
      else if (sheets[s]) a.openSheet(sheets[s])
      else return { result: 'Unknown screen.' }
      return { result: `Opened ${s}.`, navigated: true }
    }
    case 'remember': {
      const m = await a.butler.addMemory(input.fact, input.scope, a.chatId)
      return { result: `Saved (id ${m.id}).`, memory: m }
    }
    case 'forget': {
      const m = (a.butler.memories || []).find((x) => x.id === input.memory_id)
      if (!m) return { result: 'No memory with that id.' }
      await a.butler.removeMemory(m.id)
      return { result: 'Forgotten.', summary: `Forgot: ${m.fact}` }
    }
    case 'recall_conversations': {
      const hits = await a.butler.searchChats(input.query, a.room?.id)
      return { result: hits.length ? hits.map((h) => `${h.date} "${h.title}" — ${h.who}: ${h.text}`).join('\n') : 'Nothing found in past conversations.' }
    }
    case 'find_purchases': {
      const q = norm(input.query), m = a.money?.m, one = a.room && a.room.kind !== 'supplies' ? a.room.id : null
      const all = (m?.tx || []).filter((t) => (!one || t.potId === one) && [t.title, t.store, t.category, ...(t.src === 'shop' ? [brandOf(t.ref), typeOf(t.ref)] : [])].some((v) => norm(v).includes(q)))
      const line = (t) => (t.src === 'shop' ? `${t.date} | ${t.title} | ${brandOf(t.ref) || '-'} | ${typeOf(t.ref)} | GHS ${money(t.ref.price)} x${t.qty} | ${t.store || '-'}` : `${t.date} | ${t.in ? 'in' : 'out'} | ${t.title} | GHS ${money(t.base)} | ${t.in ? '-' : m.pot(t.potId)?.name || '-'}${t.category ? `, ${t.category}` : ''}`)
      return { result: all.length ? `${all.length} found, GHS ${money(sum(all.filter((t) => !t.in), (t) => t.base))} spent in all.\n${all.slice(0, 40).map(line).join('\n')}` : 'Nothing matches.' }
    }
    case 'pass_on':
      return { result: 'The main butler can answer that. A button to ask it is on the screen now.', passed: String(input.question || '').slice(0, 300) }
    default:
      return { result: 'Unknown tool.' }
  }
}

// Stock and shopping live in the Household account only
const ANYWHERE = ['log_payment', 'set_monthly_budget', 'find_purchases', 'remember', 'forget', 'recall_conversations']
const PASS_ON = {
  name: 'pass_on',
  description: 'For anything outside this pot: offers the user a button that asks the main butler, who sees every pot.',
  input_schema: { type: 'object', properties: { question: { type: 'string', description: "the user's question, in their own words" } }, required: ['question'] },
}
export const toolsFor = (account, room) => (room && room.kind !== 'supplies' ? [...TOOLS.filter((t) => ANYWHERE.includes(t.name)), PASS_ON] : account === 'personal' ? TOOLS.filter((t) => ANYWHERE.includes(t.name)) : TOOLS)

export { typeKey }
