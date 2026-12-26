import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { useHouseholdStore } from './lib/store'
import { uid, today, monthKey } from './lib/utils'
import { C, sans } from './lib/theme'
import { hideAmounts, initials as toInitials, lineTotal, monthlyBudget, sum, isLow, withQty } from './lib/derive'
import { buildModel, annotate, typeOf, typeKey, ruleType, guessBrand, findItem, learnFromCount } from './lib/learn'
import { classifyNames } from './lib/ai'
import { ASK, claudeNow, claudeOf } from './lib/consent'
import { invited } from './lib/invite'
import { ownName } from './lib/me'
import { useButlerData, CHAT_KEY } from './lib/butlerData'
import { BASE, many, r2 } from './lib/money'
import { MoneyCtx } from './money/ctx'
import { useMoneyApp } from './money/app'
import { Toast } from './money/parts'
import { MainNav, PotNav } from './money/MainNav'
import MoneySheets, { CurrencySheet } from './money/MoneySheets'
import Home from './money/Home'
import ComingUp from './money/ComingUp'
import Review from './money/Review'
import Texts from './money/Texts'
import PotPage, { potTabs } from './money/PotPage'
import { Search, Settings, Wallets } from './money/Pages'
import Features from './money/Features'
import Tips from './money/Tips'
import Setup from './money/Setup'
import './money/money.css'

import Dashboard from './components/Dashboard'
import InventoryPage from './components/InventoryPage'
import TransactionsPage from './components/TransactionsPage'
import AnalyticsPage from './components/AnalyticsPage'
import ShoppingPage from './components/ShoppingPage'
import AssistantPage from './components/AssistantPage'
import OverflowMenu from './components/OverflowMenu'
import Sheets from './components/Sheets'
import SignIn from './components/SignIn'
import LinkData from './components/LinkData'
import { Button } from './components/ui'
import PullToRefresh from './components/PullToRefresh'
import UpdateBanner from './components/UpdateBanner'
import DisplayCheck from './components/DisplayCheck'

const clean = (i) => Object.fromEntries(Object.entries(i).filter(([k]) => !k.startsWith('_')))
const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10
// One entry per product type (the most recently bought item stands in for its type)
const lowByType = (inventory) => {
  const seen = new Map()
  inventory.filter(isLow).forEach((i) => {
    const k = typeKey(typeOf(i))
    const cur = seen.get(k)
    if (!cur || String(i.lastPurchased || '') > String(cur.lastPurchased || '')) seen.set(k, i)
  })
  return [...seen.values()]
}

// House supplies keeps its own screens; the pot's tab names map onto them
const SUPPLY_TABS = [
  ['dashboard', 'home', 'Home'], ['inventory', 'box', 'Stock'], ['transactions', 'receipt', 'Spend'],
  ['analytics', 'chart', 'Insights'], ['shopping', 'cart', 'List'], ['assistant', 'chat', 'Butler'],
]

function Splash({ text, action, secondary }) {
  return (
    <div style={{ minHeight: '100dvh', background: C.cream, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 330, display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'stretch' }}>
        {text && <p style={sans(14, 400, { color: C.ink70, textAlign: 'center', lineHeight: '20px' })}>{text}</p>}
        {action && <Button onClick={action.onClick}>{action.label}</Button>}
        {secondary && <Button variant="outline" onClick={secondary.onClick}>{secondary.label}</Button>}
      </div>
    </div>
  )
}

export default function App() {
  const [sheet, setSheet] = useState(null) // { type, ...props }
  const [menuOpen, setMenuOpen] = useState(false)
  const wentTo = useRef(null) // the account someone came from, so leaving a new account's setup goes back
  const [displayCheck, setDisplayCheck] = useState(false)
  const askedClaude = useRef(false)
  const [arrived, setArrived] = useState(false) // home settles in once, right after setup
  const store = useHouseholdStore()
  const { profile, transactions, wallets, budgets, shoppingList, learning, saveProfile, saveTx, saveBudgets, saveSL, saveLearning } = store
  // Butler's learning model: per product type usage, estimates and status.
  // Screens get items with `_`-prefixed model fields; those are stripped before saving.
  const model = useMemo(() => buildModel(store.inventory, transactions, learning), [store.inventory, transactions, learning])
  const inventory = useMemo(() => annotate(store.inventory, model), [store.inventory, model])
  const saveInv = useCallback((list) => store.saveInv(list.map(clean)), [store.saveInv])
  // Butler's conversations (private to this person) and memories
  const butler = useButlerData(store.phase === 'ready' ? store.householdId : null, store.session?.user?.id)
  // The chat that is open with each butler: the main one, and the one inside each pot
  const [chats, setChats] = useState(() => { try { const v = JSON.parse(localStorage.getItem(CHAT_KEY)); return v && typeof v === 'object' ? v : { main: v } } catch { return {} } })
  const setChat = useCallback((room, id) => setChats((c) => { const next = { ...c, [room]: id }; try { localStorage.setItem(CHAT_KEY, JSON.stringify(next)) } catch { /* ignore */ } return next }), [])
  const [ask, setAsk] = useState('') // a question one butler passed to the main one
  const [recentChats, setRecentChats] = useState([])
  const refreshChats = useCallback(async () => { try { setRecentChats(await butler.listChats()) } catch { /* offline */ } }, [butler.listChats]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (store.phase === 'ready') refreshChats() }, [store.phase, store.householdId]) // eslint-disable-line react-hooks/exhaustive-deps
  const markProgress = useCallback((key) => {
    if (profile?.progress?.[key]) return
    saveProfile({ ...profile, progress: { ...(profile?.progress || {}), [key]: true } })
  }, [profile, saveProfile])

  const claude = claudeOf(store.session)
  // Sort new item names into brand + product type in the background (one Butler call per batch)
  const classifying = useRef(0)
  useEffect(() => {
    if (claude !== true || store.phase !== 'ready' || !profile?.onboarded || Date.now() - classifying.current < 120000) return
    let done = new Set()
    try { done = new Set(JSON.parse(localStorage.getItem('pb-classified') || '[]')) } catch { /* ignore */ }
    const pending = [...new Set([
      ...store.inventory.filter((i) => !i.productType).map((i) => i.name),
      ...transactions.filter((t) => !t.productType).map((t) => t.item),
    ].map((n) => String(n || '').trim()).filter((n) => n && !done.has(n.toLowerCase())))].slice(0, 60)
    if (!pending.length) return
    const timer = setTimeout(async () => {
      classifying.current = Date.now()
      try {
        const found = await classifyNames(pending)
        const by = Object.fromEntries(found.map((f) => [String(f.name).toLowerCase().trim(), f]))
        const fill = (x, nameKey) => {
          const f = by[String(x[nameKey] || '').toLowerCase().trim()]
          if (!f || x.productType) return x
          return { ...x, productType: f.type || '', brand: x.brand || f.brand || '' }
        }
        const inv2 = store.inventory.map((i) => fill(i, 'name'))
        const tx2 = transactions.map((t) => fill(t, 'item'))
        if (inv2.some((x, i) => x !== store.inventory[i])) store.saveInv(inv2)
        if (tx2.some((x, i) => x !== transactions[i])) saveTx(tx2)
        pending.forEach((n) => done.add(n.toLowerCase()))
        localStorage.setItem('pb-classified', JSON.stringify([...done].slice(-2000)))
      } catch { /* try again later */ }
    }, 3000)
    return () => clearTimeout(timer)
  }, [claude, store.phase, profile?.onboarded, store.inventory, transactions]) // eslint-disable-line react-hooks/exhaustive-deps

  // `walletId`: what it was paid from. `stock: false` logs the spending without adding to stock.
  const addTransaction = (items, shop, date, { walletId, stock = true, createdAt, id } = {}) => {
    const wallet = wallets.find((w) => w.id === walletId) || money.m.payFrom[0], rate = money.rates[wallet?.currency] || 1
    let inv = store.inventory.map(clean)
    const newTx = items.map((it) => {
      const name = String(it.item).trim()
      const tx = {
        id: id || uid(), item: name, qty: Number(it.qty) || 1, price: Number(it.price) || 0, category: it.category || 'Other',
        store: shop || '', date: date || today(),
        brand: String(it.brand || '').trim(), productType: String(it.productType || '').trim(),
        walletId: wallet?.id || null, createdAt: createdAt || new Date().toISOString(),
      }
      if (wallet && wallet.currency !== BASE) tx.paid = it.paid ?? r2((tx.price * tx.qty) / rate)
      // Borrow brand/type from the item we already track, else from the built-in list
      const known = findItem(inv, tx)
      if (known) { tx.brand ||= known.brand || ''; tx.productType ||= known.productType || '' }
      tx.brand ||= guessBrand(name)
      tx.productType ||= ruleType(name)
      // A new brand of something we already track joins that product's category
      if (tx.category === 'Other' && tx.productType) {
        const sibling = inv.find((i) => typeKey(typeOf(i)) === typeKey(tx.productType) && i.category && i.category !== 'Other')
        if (sibling) tx.category = sibling.category
      }
      return tx
    })
    store.update('transactions', (l) => [...newTx, ...l])
    if (!stock) return

    // Before restocking, bring each bought type down to what Butler estimates is left
    // (e.g. buying water because you ran out clears the old water that's been used up).
    new Set(newTx.map((t) => typeKey(typeOf(t)))).forEach((k) => {
      const T = model[k]
      if (!T?.learned) return
      inv = inv.map((i) => (T.itemEst[i.id] !== undefined ? { ...i, qty: round1(T.itemEst[i.id]) } : i))
    })
    newTx.forEach((tx) => {
      const hit = findItem(inv, tx)
      if (hit) {
        const qty = round1((Number(hit.qty) || 0) + tx.qty)
        const newer = !hit.lastPurchased || tx.date >= hit.lastPurchased
        inv = inv.map((i) => (i.id !== hit.id ? i : {
          ...i, qty, fullQty: qty, status: 'high',
          brand: i.brand || tx.brand, productType: i.productType || tx.productType,
          ...(newer ? { lastPurchased: tx.date, lastPrice: tx.price, store: tx.store || i.store } : {}),
        }))
      } else {
        inv.push({ id: uid(), name: tx.item, qty: tx.qty, fullQty: tx.qty, category: tx.category, lastPurchased: tx.date, lastPrice: tx.price, store: tx.store, status: 'high', brand: tx.brand, productType: tx.productType })
      }
    })
    store.saveInv(inv)

    // Tick off anything on the shopping list that was just bought (by name or by type)
    const bought = new Set(newTx.map((t) => t.item.toLowerCase()))
    const boughtTypes = new Set(newTx.map((t) => typeKey(typeOf(t))))
    const isBought = (s) => bought.has(String(s.name).toLowerCase().trim()) || boughtTypes.has(typeKey(typeOf({ name: s.name, productType: s.productType })))
    if (shoppingList.some((s) => !s.checked && isBought(s))) saveSL(shoppingList.map((s) => (!s.checked && isBought(s) ? { ...s, checked: true } : s)))
  }

  // A stock count for one item. `base` is the type's model when the count started,
  // so tapping +/− several times teaches Butler once, not once per tap.
  const recordCount = (itemId, qty, base, forceStatus) => {
    const ests = base?.itemEst || {}
    const next = store.inventory.map((raw) => {
      const i = clean(raw)
      if (i.id === itemId) return forceStatus ? { ...withQty(i, qty), status: forceStatus } : withQty(i, qty)
      if (ests[i.id] !== undefined) return { ...i, qty: round1(ests[i.id]) }
      return i
    })
    const total = next.filter((i) => ests[i.id] !== undefined || i.id === itemId).reduce((s, i) => s + (Number(i.qty) || 0), 0)
    store.saveInv(next)
    if (base?.key) saveLearning(learnFromCount(learning, base, total))
  }

  // Deleting a purchase takes what it added back out of stock
  const removePurchase = (t) => {
    const hit = findItem(inventory, t), n = hit ? Math.min(Number(t.qty) || 1, Number(hit.qty) || 0) : 0
    store.update('transactions', (l) => l.filter((x) => x.id !== t.id))
    if (n) store.update('inventory', (l) => l.map((i) => (i.id === hit.id ? withQty(i, (Number(i.qty) || 0) - n) : i)))
  }

  const addToShoppingList = (entries) => {
    const list = [...shoppingList]
    entries.forEach((e) => {
      const name = String(e.name).trim()
      if (!name) return
      const idx = list.findIndex((s) => String(s.name).toLowerCase().trim() === name.toLowerCase())
      const inv = inventory.find((i) => i.name.toLowerCase().trim() === name.toLowerCase())
      const entry = {
        id: uid(), name, qty: Number(e.qty) || 1,
        estPrice: Number(e.estPrice ?? inv?.lastPrice) || 0,
        category: e.category || inv?.category || 'Other',
        store: e.store || inv?.store || '',
        checked: false,
      }
      if (idx >= 0) list[idx] = { ...list[idx], ...entry, id: list[idx].id }
      else list.push(entry)
    })
    saveSL(list)
  }

  const genShoppingList = () => {
    const low = lowByType(inventory)
    const existing = new Set(shoppingList.map((s) => String(s.name).toLowerCase().trim()))
    const additions = low.filter((i) => !existing.has(i.name.toLowerCase().trim()))
    addToShoppingList(additions.map((i) => ({ name: i.name, qty: 1, estPrice: i.lastPrice, category: i.category, store: i.store })))
    return additions.length
  }

  const derived = useMemo(() => {
    const cm = monthKey(today())
    const monthTx = transactions.filter((t) => monthKey(t.date) === cm)
    return {
      monthTx,
      totalSpend: sum(monthTx, lineTotal),
      lowStock: lowByType(inventory),
    }
  }, [transactions, inventory])

  const money = useMoneyApp({ store, addPurchase: (...a) => addTransaction(...a), removePurchase }), { myName } = money

  // Asked once, when nothing else is open: join the household from an invite link, then whether Claude may help
  const settled = store.phase === 'ready' && !!store.settings?.setupAt && !sheet && !money.sheet && !menuOpen
  useEffect(() => {
    if (!settled) return
    const code = invited()
    if (code && store.account !== 'household') { money.switchTo('household'); return }
    if (code) { setSheet({ type: 'household', code }); return }
    if (claude !== undefined || askedClaude.current) return
    let gone = false
    const t = setTimeout(async () => { if ((await claudeNow()) !== undefined || gone) return; askedClaude.current = true; money.open('claude') }, 1600)
    return () => { gone = true; clearTimeout(t) }
  }, [settled, claude, store.account]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const ask = () => money.open('claude'); window.addEventListener(ASK, ask); return () => window.removeEventListener(ASK, ask) }, [money.open])

  if (store.phase === 'loading' || store.phase === 'syncing') return <Splash text={store.phase === 'syncing' ? 'Loading your household…' : ''} />
  if (store.phase === 'signedOut') return <SignIn />
  if (store.phase === 'error') return <Splash text={store.error} action={{ label: 'Try again', onClick: store.retry }} secondary={{ label: 'Sign out', onClick: store.signOut }} />
  if (store.phase === 'link' && store.pendingLocal) {
    return <LinkData local={store.pendingLocal} onMerge={() => store.resolveLocal(true)} onDiscard={() => store.resolveLocal(false)} />
  }

  if (store.settings === undefined) {
    return <Splash text="Connect to the internet once to finish the update. Everything you logged is safe." action={{ label: 'Try again', onClick: store.retry }} />
  }

  const { at, m } = money
  hideAmounts(money.hide)
  const overlays = (
    <>
      {money.sheet && <MoneySheets sheet={money.sheet} onClose={money.close} />}
      {money.picker && <CurrencySheet value={money.picker.value} used={m.wallets.map((w) => w.currency)} onPick={money.picker.pick} onClose={money.closePicker} />}
      <Toast toast={money.toast} onDone={money.clearToast} />
    </>
  )

  if (!store.settings?.setupAt) {
    const items = store.inventory.length, facts = {
      logged: store.account === 'household' ? transactions.length : 0, budget: monthlyBudget(profile),
      supplies: store.account !== 'household' ? '' : items ? many(items, 'item') : transactions.length ? many(transactions.length, 'purchase') : '',
    }
    return (
      <MoneyCtx.Provider value={money}>
        <Setup knownName={myName} named={!!ownName(store.session)} facts={facts} signOut={store.signOut} leave={wentTo.current ? () => { const back = wentTo.current; wentTo.current = null; store.openAccount(back).catch(() => money.say('Connect to the internet first')) } : null}
          onDone={() => { wentTo.current = null; setArrived(true); setTimeout(() => setArrived(false), 900); money.go({ tab: 'home' }); money.say('All set') }} />
        {overlays}
      </MoneyCtx.Provider>
    )
  }

  const closeSheet = () => setSheet(null)
  const openSheet = (type, props = {}) => { setMenuOpen(false); money.close(); setSheet({ type, ...props }) }
  const supplies = m.supplies
  // Shopping, plus payments from House supplies that were never itemised, like imported ones
  const spending = supplies && store.entries.some((e) => e.kind === 'out' && e.potId === supplies.id)
    ? [...transactions, ...store.entries.filter((e) => e.kind === 'out' && e.potId === supplies.id).map((e) => ({ id: `e:${e.id}`, payment: true, item: e.title || supplies.name, qty: 1, price: e.base, category: e.category || 'Other', store: e.store, date: e.date, productType: e.title }))]
    : transactions
  const inSupplies = !!supplies && at.pot === supplies.id, pot = at.pot && !inSupplies ? m.pot(at.pot) : null
  const potTab = pot && (potTabs(pot).some((t) => t[0] === at.potTab) ? at.potTab : 'home')
  const page = inSupplies ? (SUPPLY_TABS.some((t) => t[0] === at.potTab) ? at.potTab : 'dashboard') : null
  // Screens and Butler ask for House supplies pages by name
  const setPage = (p) => { setMenuOpen(false); setSheet(null); if (supplies && p !== 'assistant') money.openPot(supplies.id, p); else money.go({ tab: p === 'assistant' ? 'butler' : 'home' }) }
  const header = inSupplies
    ? { back: { label: supplies.name, onClick: money.back }, onMenu: () => setMenuOpen((o) => !o), menuOpen }
    : pot ? { back: { label: pot.name, onClick: money.back }, onMenu: () => money.open('tune', { id: pot.id }) }
    : { initials: toInitials(myName), onMenu: () => money.go({ page: 'settings' }) }
  const data = { profile, transactions, inventory, budgets, shoppingList }
  const account = { email: store.session?.user?.email, name: myName, sync: store.sync, signOut: store.signOut, canSwitch: store.canSwitch, switchHousehold: () => { setChats({}); return store.switchHousehold() } }
  // `bought`: the shopping list rows these came from, which are done with now
  const logPurchases = (items, shop, date, { bought, ...opts } = {}) => money.act(() => {
    addTransaction(items, shop, date, opts)
    if (bought?.length) store.update('shoppingList', (l) => l.filter((s) => !bought.includes(s.id)))
  }, `${many(items.length, 'item')} logged`)
  // Which butler is being talked to: the one for this pot, or the main one
  const room = page === 'assistant' ? supplies : potTab === 'butler' ? pot : null, roomKey = room?.id || 'main'
  const openChat = ({ id, pot: about }, stay) => {
    const p = about && m.pot(about)
    setChat(p ? p.id : 'main', id)
    if (!stay) p ? money.openPot(p.id, p.kind === 'supplies' ? 'assistant' : 'butler') : money.go({ tab: 'butler' })
  }
  const actions = {
    saveProfile, saveTx, saveInv, saveBudgets, saveSL, saveLearning, addTransaction, addToShoppingList, genShoppingList,
    recordCount, markProgress, setPage, openSheet, account, model, learning, money, removePurchase,
    butler, room, chatId: chats[roomKey] || null, setChatId: (id) => setChat(roomKey, id), isOpen: (id) => !!id && Object.values(chats).includes(id), openChat, recentChats: room ? recentChats.filter((c) => c.pot === room.id) : recentChats, refreshChats,
    ask: room ? '' : ask, asked: () => setAsk(''), passOn: (q) => { setChat('main', null); setAsk(q); money.go({ tab: 'butler' }) }, toggleDisplayCheck: () => setDisplayCheck((v) => !v),
  }

  const shop = {
    dashboard: () => <Dashboard {...data} {...derived} {...actions} header={header} />,
    inventory: () => <InventoryPage {...data} {...actions} header={header} />,
    transactions: () => <TransactionsPage {...data} {...actions} transactions={spending} header={header} />,
    analytics: () => <AnalyticsPage {...data} {...actions} transactions={spending} header={header} />,
    shopping: () => <ShoppingPage {...data} {...actions} header={header} />,
    assistant: () => <AssistantPage {...data} {...derived} {...actions} spending={spending} header={header} />,
  }
  const chat = !!room || (!page && !pot && !at.page && at.tab === 'butler')
  const key = page ? `s:${page}` : pot ? `p:${pot.id}:${potTab}` : at.page || at.tab
  const Page = { settings: Settings, wallets: Wallets, search: Search, texts: Texts, features: Features }[at.page] || { up: ComingUp, review: Review }[at.tab] || Home

  // Which section is on screen, for the first look round. It waits while anything else is open.
  const kind = page ? 'supplies' : pot ? (pot.kind === 'save' ? 'save' : pot.type) : 'main', adding = money.sheet?.type === 'money' && money.sheet.mode === 'out' && !money.sheet.pot
  const section = adding ? 'add' : chat ? 'butler' : page ? { dashboard: 'pot', inventory: 'stock', transactions: 'spend', analytics: 'insights', shopping: 'list' }[page] : pot ? (potTab === 'home' ? 'pot' : potTab) : at.page || (at.tab === 'home' && money.view === 'wallets' ? 'wal' : at.tab)
  const waiting = !!sheet || (!!money.sheet && !adding) || !!money.picker || menuOpen || arrived || !!money.busy || !!invited() || (claude === undefined && !askedClaude.current)

  return (
    <MoneyCtx.Provider value={{ ...money, openSheet, switchTo: (k) => { wentTo.current = store.account; return money.switchTo(k) } }}>
      <div style={{ minHeight: '100dvh', background: C.cream, color: C.ink, display: 'flex', justifyContent: 'center' }}>
        <main style={{ position: 'relative', width: '100%', maxWidth: 480, minHeight: '100dvh', display: 'flex', flexDirection: 'column', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
          {page || chat
            ? <div key={key} className="pb-page-up" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>{shop[chat ? 'assistant' : page]()}</div>
            : <div key={`${store.account}:${key}`} className={`mb page ${arrived ? 'arrive' : 'in'}`}>{pot ? <PotPage p={pot} tab={potTab} cat={at.cat} /> : <Page />}</div>}
          {menuOpen && <OverflowMenu {...data} {...actions} onClose={() => setMenuOpen(false)} />}
        </main>
        <PullToRefresh onRefresh={() => Promise.all([store.refresh(), money.inbox.load()])} disabled={chat || !!sheet || !!money.sheet || !!money.picker || menuOpen} />
        <UpdateBanner />
        {displayCheck && <DisplayCheck onClose={() => setDisplayCheck(false)} />}
        {inSupplies ? <PotNav name={supplies.name} tabs={SUPPLY_TABS} tab={page} onTab={(k) => money.openPot(supplies.id, k)} />
          : pot ? <PotNav name={pot.name} tabs={potTabs(pot)} tab={potTab} onTab={(k) => money.go({ pot: pot.id, tab: k })} />
            : <MainNav tab={at.tab} waiting={money.inbox.rows.length} onTab={(tab) => money.go({ tab })} onAdd={() => money.open('money', { mode: 'out' })} />}
        {sheet && <Sheets sheet={sheet} onClose={closeSheet} {...data} {...actions} addTransaction={logPurchases} />}
        {overlays}
        <Tips on={section} v={kind} wait={waiting} />
      </div>
    </MoneyCtx.Provider>
  )
}
