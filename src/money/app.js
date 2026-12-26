// Joins the store to the money screens: balances, what each tap does, and small per-phone choices
import { ownName, saveName } from '../lib/me'
import { answerClaude, claudeOf } from '../lib/consent'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BASE, buildMoney, formatter, newEntry, newPot, nextDue, dayLabel, potCats, r2, recall, today } from '../lib/money'
import { useRates } from '../lib/rates'
import { supabase } from '../lib/supabase'
import { isImported } from '../lib/history'
import { uid } from '../lib/utils'
import { initials, monthlyBudget } from '../lib/derive'
import { forgetFigures } from './parts'
import { useInbox } from './inbox'

const UI_KEY = 'pb-ui', PEOPLE_KEY = 'pb-people'
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage full or blocked */ } }
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

function useToday() {
  const [d, setD] = useState(today())
  useEffect(() => { const t = () => setD(today()); const iv = setInterval(t, 60000); document.addEventListener('visibilitychange', t); return () => { clearInterval(iv); document.removeEventListener('visibilitychange', t) } }, [])
  return d
}

const NOBODY = []
function usePeople(store) {
  const ready = store.phase === 'ready' && store.account === 'household', hid = store.householdId, [seen, setSeen] = useState(() => read(PEOPLE_KEY, null))
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_members')
    if (!error && data) { const x = { hid, list: data }; setSeen(x); write(PEOPLE_KEY, x) }
  }, [hid])
  useEffect(() => { if (ready) load().catch(() => {}) }, [ready, store.householdId, store.sync.lastSynced, load])
  // Only ever the people of the household that is open, so nobody carries a role or a name into another one
  return store.account === 'household' && hid && seen?.hid === hid ? seen.list : NOBODY
}

export function useMoneyApp({ store, addPurchase, removePurchase }) {
  const rates = useRates(), now = useToday(), people = usePeople(store)
  // The household keeps the name its owner gave at the start. It is theirs alone, never a member's.
  const user = store.session?.user, own = ownName(store.session), owner = people.some((p) => p.is_me && p.role === 'owner' && p.user_id === user?.id), name = own || (owner && store.profile?.name) || ''
  useEffect(() => { if (store.phase === 'ready' && user && name && user.user_metadata?.name !== name) saveName(name).then(() => store.refresh(), () => {}) }, [store.phase, user?.id, name, user?.user_metadata?.name]) // eslint-disable-line react-hooks/exhaustive-deps
  const settings = store.settings || { main: BASE, remindDays: 3 }, { savings, goals } = store.profile || {}, { wallets, pots, entries, bills, transactions } = store, budget = monthlyBudget(store.profile)
  const [ui, setUi] = useState(() => ({ hide: false, view: 'pots', range: '6', ...read(UI_KEY, {}) }))
  const choose = useCallback((patch) => setUi((u) => { const n = { ...u, ...patch }; write(UI_KEY, n); return n }), [])
  const [spent, setSpent] = useState(false), [sheet, setSheet] = useState(null), [picker, setPicker] = useState(null), [toast, setToast] = useState(null), [jump, setJump] = useState(null), [busy, setBusy] = useState('')
  const [at, setAt] = useState({ tab: 'home', page: null, pot: null, potTab: 'home', cat: '' })

  const m = useMemo(() => buildMoney({ pots, wallets, entries, bills, transactions, rates, budget, now, remindDays: settings.remindDays, savings, goals }), [pots, wallets, entries, bills, transactions, rates, budget, now, settings.remindDays, savings, goals])
  const f = useMemo(() => formatter({ main: settings.main, rates, hide: ui.hide }), [settings.main, rates, ui.hide])
  const live = useRef(m); live.current = m

  const say = useCallback((text, undo) => setToast({ text, undo, at: Date.now() }), [])
  const act = useCallback((change, text, also) => { const undo = store.track(change); say(text, () => { undo(); also?.() }) }, [store.track, say]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = useCallback(({ tab, page, pot, cat }) => {
    setSheet(null)
    setAt((a) => (pot ? { ...a, tab: 'home', page: null, pot, potTab: tab || 'home', cat: cat || '' } : page ? { ...a, tab: 'home', page, pot: null } : { ...a, tab: tab || a.tab, page: null, pot: null }))
    window.scrollTo(0, 0)
  }, [])

  // Shared by everyone in the account: its name, which wallets are savings, and savings goals
  const share = useCallback((patch) => store.saveProfile({ ...(store.current().profile || { ...store.defaultProfile, onboarded: true }), ...patch }), [store.saveProfile, store.current, store.defaultProfile])
  const shared = () => store.current().profile || {}
  const setGoal = (potId, amount) => { if ((shared().goals?.[potId] || 0) !== amount) share({ goals: { ...shared().goals, [potId]: amount } }) }
  const markSavings = (walletId, on, potId) => {
    const was = shared().savings || {}
    if (!on) { if (was[walletId]) { const { [walletId]: _gone, ...left } = was; share({ savings: left }) } return }
    let id = potId || m.pots.find((p) => p.kind === 'save')?.id
    if (!id) { const p = newPot('save', store.householdId); id = p.id; store.update('pots', (l) => [...l, p]) }
    if (was[walletId] !== id) share({ savings: { ...was, [walletId]: id } })
  }
  const rename = (name) => { const n = name.trim().slice(0, 30); if (n !== (shared().household || '')) act(() => share({ household: n }), n ? `Now called ${n}` : 'Name removed') }

  // Each butler can have a name of its own: the main one, and the one inside each pot
  const potName = (id) => m.pot(id)?.butlerName || '', named = { main: store.profile?.butlerName || '', ...Object.fromEntries(m.pots.map((p) => [p.id, potName(p.id)])) }
  const butlerName = (potId) => (potId ? potName(potId) : named.main) || 'Butler'
  const nameButlers = (x) => {
    const n = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.trim().slice(0, 16)])), changed = Object.keys(n).filter((k) => n[k] !== (named[k] || ''))
    if (!changed.length) return
    act(() => {
      if (changed.includes('main')) share({ butlerName: n.main })
      if (changed.some((k) => k !== 'main')) store.update('pots', (l) => l.map((p) => (changed.includes(p.id) ? { ...p, butlerName: n[p.id] } : p)))
    }, 'Names saved')
  }

  const learnCategory = (pot, category) => { if (category && !potCats(pot).includes(category)) store.update('pots', (l) => l.map((p) => (p.id === pot.id ? { ...p, categories: [...p.categories, category] } : p))) }
  // What House supplies buys lives with the stock, so its own screens keep working
  const asPurchase = (x) => ({ item: x.title || 'Shopping', qty: 1, price: x.base, category: x.category || 'Other', ...(x.currency === BASE ? {} : { paid: x.amount }) })

  const spend = ({ title, amount, base, wallet, pot, category, newCategory, oneOff, date, toStock }) => act(() => {
    if (pot?.kind === 'supplies') return addPurchase([asPurchase({ title, amount, base, category, currency: wallet.currency })], '', date, { walletId: wallet.id, stock: toStock })
    if (newCategory) learnCategory(pot, category)
    store.update('entries', (l) => [newEntry({ title: title || category || pot?.name || 'Payment', amount, currency: wallet.currency, base, walletId: wallet.id, potId: pot?.id || null, category, oneOff, date }), ...l])
  }, `${f.of(amount, wallet.currency)} from ${pot?.name || wallet.name}`)

  const earn = ({ title, amount, base, wallet, date, fill }) => act(() => {
    const rows = [newEntry({ kind: 'in', title: title || 'Money in', amount, currency: wallet.currency, base, walletId: wallet.id, date })]
    let left = base
    if (fill) m.pots.filter((p) => p.kind !== 'other' && p.plan > 0).forEach((p) => { const a = r2(Math.min(p.plan, left)); if (a > 0) { rows.push(newEntry({ kind: 'move', amount: a, base: a, potId: m.other?.id || null, toPotId: p.id })); left = r2(left - a) } })
    store.update('entries', (l) => [...rows.reverse(), ...l])
  }, fill ? 'Pots filled' : `${f.of(amount, wallet.currency)} added to ${wallet.name}`)

  // Payments from before, read from a file. They go to the account first, so nothing is half added.
  const removeImport = async (id, quiet) => {
    try {
      await store.removeHistory(id)
      share({ imports: (shared().imports || []).filter((x) => x.id !== id) })
      say(quiet ? 'Undone' : 'Taken out')
    } catch { say('Connect to the internet first') }
  }
  const addImport = async (name, make) => {
    const id = uid(), { rows, categories, left } = make(id)
    if (!rows.length) { say('Everything is set to leave out'); return false }
    try { await store.addHistory(id, rows) } catch { say(navigator.onLine === false ? 'Connect to the internet first' : 'That did not go through. Nothing was added'); return false }
    share({ imports: [...(shared().imports || []), { id, name: String(name).slice(0, 60), count: rows.length, at: now }] })
    if (Object.keys(categories).length) store.update('pots', (l) => l.map((p) => (categories[p.id] ? { ...p, categories: [...new Set([...p.categories, ...categories[p.id]])] } : p)))
    choose({ range: rows.some((r) => r.date.slice(0, 4) < now.slice(0, 4)) ? 'all' : '12', view: 'pots' })
    go({ tab: 'home' })
    setTimeout(() => document.querySelector('.id-rep')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350)
    say(`${rows.length.toLocaleString('en-GB')} ${rows.length === 1 ? 'payment' : 'payments'} added${left ? `, ${left} left out` : ''}`, () => removeImport(id, true))
    return true
  }

  // Money that goes to this person's other account leaves here and lands there
  const moveAcross = async ({ amount, base, wallet, pot, to, got }) => {
    const mine = store.account === 'personal', there = mine ? 'Household' : 'Personal'
    let back
    try { back = await store.sendAcross(newEntry({ kind: 'in', title: `From ${mine ? 'Personal' : store.profile?.household || 'Household'}`, amount: got, currency: to.currency, base, walletId: to.id })) } catch { say('Connect to the internet first'); return false }
    act(() => store.update('entries', (l) => [newEntry({ title: `To ${there}`, amount, currency: wallet.currency, base, walletId: wallet.id, potId: pot?.id || null }), ...l]), `${f.of(amount, wallet.currency)} moved to ${there}`, () => back().catch(() => say(`Take it out of ${there} too. It could not be reached`)))
    return true
  }

  // A payment that keeps coming round: make it a bill, or stop asking
  const addRegular = (r) => { act(() => store.update('bills', (l) => [...l, { id: newId(), name: r.title, amount: r.base, potId: r.potId, category: r.category, due: r.due, day: r.day, repeats: 'month' }]), `Added for ${dayLabel(r.due, now)}`) }
  const notRegular = (r) => act(() => share({ notBills: [...(shared().notBills || []), r.title.toLowerCase()].slice(-60) }), 'I will not ask again')
  // One category for every payment with this name that has none
  const sortName = ({ title, pot, category, newCategory }) => act(() => {
    if (newCategory) learnCategory(pot, category)
    store.update('entries', (l) => l.map((e) => (e.kind === 'out' && !e.category && m.pot(e.potId || m.other?.id)?.id === pot.id && e.title.toLowerCase() === title.toLowerCase() ? { ...e, category } : e)))
  }, `${title} goes in ${category}`)

  const inbox = useInbox({ store, m, rates, act, say, asPurchase, addPurchase, learnCategory })

  // Where this bill was paid from last time, else the first wallet
  const usualWallet = (b) => m.wallet(m.tx.find((t) => t.ref.billId === b.id)?.walletId) || m.wallet(recall(m, b.name)?.walletId) || m.payFrom[0]
  const payBill = (b, walletId) => {
    const w = m.wallet(walletId) || usualWallet(b), p = m.pot(b.potId)
    if (b.amount && !w) return say('Add a wallet first')
    act(() => {
      if (b.amount) store.update('entries', (l) => [newEntry({ title: b.name, amount: r2(b.amount / f.rates[w.currency]), currency: w.currency, base: b.amount, walletId: w.id, potId: b.potId, category: b.category, billId: b.id }), ...l])
      store.update('bills', (l) => (b.repeats === 'once' ? l.filter((x) => x.id !== b.id) : l.map((x) => (x.id === b.id ? { ...x, due: nextDue(x) } : x))))
    }, b.amount ? `${f.money(b.amount)} from ${p?.name || w.name}` : 'Marked done')
  }

  const editTx = (t, x) => {
    const pot = m.pot(x.potId), from = t.ref
    act(() => {
      if (x.newCategory) learnCategory(pot, x.category)
      if (t.src === 'shop') {
        if (pot?.kind === 'supplies' || !pot) return store.update('transactions', (l) => l.map((r) => (r.id === from.id ? { ...r, category: x.category || 'Other' } : r)))
        store.update('transactions', (l) => l.filter((r) => r.id !== from.id))
        return store.update('entries', (l) => [newEntry({ title: t.title, amount: t.amount, currency: t.currency, base: t.base, walletId: t.walletId, potId: pot.id, category: x.category, oneOff: x.oneOff, store: t.store, date: t.date, loggedAt: t.loggedAt }), ...l])
      }
      const base = x.amount === t.amount ? t.base : r2(t.amount ? (x.amount * t.base) / t.amount : x.amount * f.rates[t.currency])
      if (!t.in && pot?.kind === 'supplies' && pot.id !== t.potId && !isImported(from)) {
        store.update('entries', (l) => l.filter((r) => r.id !== from.id))
        return store.update('transactions', (l) => [{ id: newId(), store: t.store, date: x.date, createdAt: t.loggedAt, brand: '', productType: '', walletId: t.walletId, ...asPurchase({ title: x.title, amount: x.amount, base, category: x.category, currency: t.currency }) }, ...l])
      }
      store.update('entries', (l) => l.map((r) => (r.id === from.id ? { ...r, title: x.title, amount: x.amount, base, date: x.date, ...(t.in ? {} : { potId: x.potId, category: x.category, oneOff: x.oneOff }) } : r)))
    }, 'Saved')
  }
  const deleteTx = (t) => act(() => (t.src === 'shop' ? removePurchase(t.ref) : store.update('entries', (l) => l.filter((r) => r.id !== t.ref.id))), 'Deleted')

  const tunePot = (p, { goal, ...x }, into) => {
    const target = into && m.pot(into)
    act(() => {
      if (goal !== undefined && !target) setGoal(p.id, goal)
      if (p.kind === 'supplies') { store.saveProfile({ ...(store.profile || {}), monthlyBudget: x.plan }); return store.update('pots', (l) => l.map((r) => (r.id === p.id ? { ...r, name: x.name, plan: x.plan } : r))) }
      if (!target) return store.update('pots', (l) => l.map((r) => (r.id === p.id ? { ...r, ...x } : r)))
      const to = (id) => (id === p.id ? target.id : id)
      store.update('entries', (l) => l.map((e) => (e.potId === p.id || e.toPotId === p.id ? { ...e, potId: to(e.potId), toPotId: to(e.toPotId), category: e.potId === p.id && e.kind === 'out' && !e.category ? p.name.slice(0, 24) : e.category } : e)))
      store.update('bills', (l) => l.map((b) => (b.potId === p.id ? { ...b, potId: target.id } : b)))
      const mine = shared().savings || {}
      if (Object.values(mine).includes(p.id)) share({ savings: Object.fromEntries(Object.entries(mine).filter(([, v]) => v !== p.id || target.kind === 'save').map(([k, v]) => [k, to(v)])) })
      store.update('pots', (l) => l.filter((r) => r.id !== p.id).map((r) => (r.id === target.id ? { ...r, plan: r2((r.plan || 0) + (p.plan || 0)), categories: [...new Set([...r.categories, ...(p.categories.length ? p.categories : [p.name])])] } : r)))
      // The two balances add up exactly, whenever each pot was opened
      const s = store.current(), was = r2(target.balance + p.balance), is = buildMoney({ ...s, rates, budget, now, savings: s.profile?.savings, goals }).pot(target.id).balance
      if (target.kind !== 'other' && r2(was - is)) store.update('pots', (l) => l.map((r) => (r.id === target.id ? { ...r, opening: r2(r.opening + was - is) } : r)))
    }, target ? `Merged into ${target.name}` : 'Saved')
    if (target) go({ pot: target.id })
  }

  const removeWallet = (w) => act(() => {
    // Shopping from before wallets existed counts against the first wallet; it leaves with it
    if (m.wallets[0]?.id === w.id) store.update('transactions', (l) => (l.some((t) => !t.walletId) ? l.map((t) => (t.walletId ? t : { ...t, walletId: w.id })) : l))
    store.update('wallets', (l) => l.filter((x) => x.id !== w.id))
  }, `${w.name} removed`)

  const switchTo = async (kind) => {
    if (kind === store.account || busy) return
    setBusy(kind); setToast(null)
    try {
      await store.openAccount(kind)
      forgetFigures(); setSpent(false)
      const ready = !!store.current().settings?.setupAt
      setAt({ tab: 'home', page: null, pot: null, potTab: 'home', cat: '' })
      window.scrollTo(0, 0)
      if (ready) say(`Now in ${kind === 'personal' ? 'Personal' : store.current().profile?.household || 'Household'}`)
    } catch { say('Connect to the internet first') }
    setBusy('')
  }

  return {
    store, m, f, now, rates, people, settings, account: store.account, householdId: store.householdId, me: store.session?.user?.id, email: store.session?.user?.email, claude: claudeOf(store.session), answerClaude, deleteAccount: store.deleteAccount, sync: store.sync, myName: name, setMyName: async (v) => { if (!v.trim() || v.trim() === name) return; try { await saveName(v); store.refresh(); say('Name saved') } catch { say('Connect to the internet first') } }, initials: initials(name) || 'PB',
    hide: ui.hide, setHide: (hide) => choose({ hide }), view: ui.view, setView: (view) => choose({ view }), range: ui.range, setRange: (range) => choose({ range }), spent, setSpent, jump, setJump, busy,
    at, tab: at.tab, go, back: () => { setAt((a) => ({ ...a, page: null, pot: null })); window.scrollTo(0, 0) }, openPot: (pot, potTab) => { setSheet(null); setAt((a) => ({ ...a, tab: 'home', page: null, pot, potTab: potTab || 'home', cat: '' })); window.scrollTo(0, 0) },
    sheet, open: (type, props = {}) => { setToast(null); setSheet({ type, n: Date.now(), ...props }) }, close: () => setSheet(null),
    picker, closePicker: () => setPicker(null), pickCurrency: (value, pick) => setPicker({ value, pick: pick === 'main' ? (main) => store.saveSettings({ main }) : pick }),
    homeName: store.account === 'household' ? store.profile?.household || 'Household' : 'Personal', rename, named, butlerName, nameButlers, setGoal, markSavings, addImport, removeImport, moveAcross, addRegular, notRegular, notBills: store.profile?.notBills || [], sortName,
    inbox, toast, clearToast: () => setToast(null), say, act, spend, earn, payBill, usualWallet, editTx, deleteTx, tunePot, removeWallet, switchTo, saveSettings: store.saveSettings, dayLabel,
  }
}
