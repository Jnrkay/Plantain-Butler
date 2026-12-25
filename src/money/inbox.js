// Payment texts waiting in Review: private to this person, in both of their accounts
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, accessToken } from '../lib/supabase'
import { newEntry, newWallet, r2, localDay, many } from '../lib/money'
import { review } from '../lib/review'

const KEY = 'pb-inbox', EMPTY = { items: [], sources: [], rules: [], link: null, apart: [] }
const read = () => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY)) } } catch { return EMPTY } }
const num = (r) => ({ ...r, amount: Number(r.amount), fee: Number(r.fee) || 0, balance: r.balance == null ? null : Number(r.balance) })

export function useInbox({ store, m, rates, act, say, asPurchase, addPurchase, learnCategory }) {
  const [data, setData] = useState(read), ready = store.phase === 'ready', hid = store.householdId, me = store.session?.user?.id
  const keep = useCallback((fn) => setData((d) => { const n = fn(d); try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* storage full or blocked */ } return n }), [])
  const load = useCallback(async () => {
    const since = new Date(Date.now() - 45 * 864e5).toISOString()
    const [a, b, c, d] = await Promise.all([
      supabase.from('inbox').select('*').or(`status.eq.new,created_at.gt.${since}`).order('happened_at', { ascending: false }).limit(400),
      supabase.from('text_sources').select('*'), supabase.from('text_rules').select('*'), supabase.from('text_links').select('created_at,last_at').maybeSingle(),
    ])
    if (a.error || b.error || c.error || d.error) return
    // A choice made here that hasn't uploaded yet wins over what the account still says
    keep((old) => ({ apart: (old.apart || []).filter((id) => a.data.some((x) => x.id === id)), items: a.data.map(num).map((x) => (store.waitingFor(`inbox:${x.id}`) ? old.items.find((y) => y.id === x.id) || x : x)), sources: b.data.map((s) => ({ ...s, balance: s.balance == null ? null : Number(s.balance) })), rules: c.data, link: d.data }))
  }, [keep, store.waitingFor]) // eslint-disable-line react-hooks/exhaustive-deps
  // One person's Review never waits on the phone for the next one to sign in
  const was = useRef(me)
  useEffect(() => { if (was.current && was.current !== me) { setData(EMPTY); try { localStorage.removeItem(KEY) } catch { /* ignore */ } } was.current = me }, [me])
  useEffect(() => { if (ready && me) load().catch(() => {}) }, [ready, me, store.sync.lastSynced, load])

  const moves = useMemo(() => new Set(store.entries.filter((e) => e.kind === 'swap').map((e) => e.id)), [store.entries])
  const known = [hid, store.otherHousehold?.()].filter(Boolean)
  const { rows, elsewhere } = useMemo(() => review({ m: { ...m, moves, typedMoves: store.entries.filter((e) => e.kind === 'swap' && e.source !== 'text') }, ...data, householdId: hid, known }), [m, moves, data, hid, known.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  // Everything one row stands for: both halves of a move, and any second report of the same payment
  const idsOf = (row) => [row.x, row.pair, ...(row.twins || [])].filter(Boolean).map((x) => x.id)
  const split = (row) => { keep((d) => ({ ...d, apart: [...(d.apart || []), row.x.id] })); say('Now two payments') }
  const mark = (ids, patch) => {
    const was = data.items.filter((x) => ids.includes(x.id)).map(({ id, status, entry_id, note, household_id }) => ({ id, status, entry_id, note, household_id }))
    const put = (list) => { keep((d) => ({ ...d, items: d.items.map((x) => { const p = list.find((y) => y.id === x.id); return p ? { ...x, ...p } : x }) })); list.forEach(({ id, ...p }) => store.patchRow('inbox', id, p)) }
    put(ids.map((id) => ({ id, ...patch })))
    return () => put(was)
  }
  const save = (table, row, key) => {
    keep((d) => ({ ...d, [key]: [...d[key].filter((x) => !(x[key === 'rules' ? 'key' : 'source'] === row[key === 'rules' ? 'key' : 'source'] && (key !== 'rules' || x.household_id === row.household_id))), { ...(d[key].find((x) => key === 'sources' && x.source === row.source) || {}), ...row }] }))
    return supabase.from(table).upsert(row).then(() => {}, () => {})
  }
  // The first confirmed text settles which wallet, in which account, this bank's texts belong to.
  // One payment put in the other account doesn't take the rest with it.
  const link = (source, walletId) => { const s = data.sources.find((x) => x.source === source); if (!s?.wallet_id || (s.household_id === hid && s.wallet_id !== walletId) || !known.includes(s.household_id)) save('text_sources', { user_id: me, source, label: s?.label || source, household_id: hid, wallet_id: walletId }, 'sources') }

  // Turns one row into a payment, income or a move. `row` may carry the person's changes.
  const file = (row) => {
    const { x, wallet } = row, id = `txt-${x.id}`, currency = x.currency, base = r2(x.amount * (rates[currency] || 1)), when = { date: localDay(x.happened_at), loggedAt: x.happened_at, source: 'text' }
    // A text in one currency from a wallet in another leaves that wallet in its own currency
    const inWallet = (w, b) => (w.currency === currency ? null : r2(b / (rates[w.currency] || 1)))
    const amount = wallet ? inWallet(wallet, base) ?? x.amount : x.amount, add = (e) => store.update('entries', (l) => [newEntry({ id, title: row.title, amount, currency: wallet.currency, base, walletId: wallet.id, ...when, ...e }), ...l.filter((y) => y.id !== id)])
    if (row.kind === 'swap') { const got = r2(row.received * (rates[currency] || 1)); add({ kind: 'swap', title: '', toWalletId: row.to.id, toAmount: inWallet(row.to, got) ?? row.received }) }
    else if (row.kind === 'in') add({ kind: 'in' })
    else if (row.pot?.kind === 'supplies') addPurchase([asPurchase({ title: row.title, amount, base, category: row.category, currency: wallet.currency })], '', when.date, { walletId: wallet.id, stock: false, createdAt: x.happened_at, id })
    else { if (row.newCategory) learnCategory(row.pot, row.category); add({ kind: 'out', potId: row.pot?.id || null, category: row.category || '', store: x.party && x.party.toLowerCase() !== row.title.toLowerCase() ? x.party : '' }) }
    return id
  }
  const confirm = (list, text) => {
    const back = []
    act(() => list.forEach((row) => {
      const id = file(row), ids = idsOf(row)
      back.push(mark(ids, { status: 'done', entry_id: id, note: null, household_id: hid }))
      const home = (x) => (row.pair ? (x.kind === 'in' ? row.to : row.wallet) : row.kind === 'swap' && row.x.kind === 'in' ? row.to : row.wallet).id
      for (const x of [row.x, row.pair, ...(row.twins || [])]) if (x) link(x.source, home(x))
      // A name is remembered only if they changed it: the same person can be Delivery one day and Parcel the next
      if (!row.pair && row.x.key) save('text_rules', { user_id: me, key: row.x.key, household_id: hid, title: row.kind === 'swap' || row.title === row.x.title ? '' : row.title, pot_id: row.kind === 'out' ? row.pot?.id || null : null, category: row.kind === 'out' ? row.category || null : null, to_wallet_id: row.kind === 'swap' ? (row.x.kind === 'in' ? row.wallet.id : row.to.id) : null, auto: !!row.auto }, 'rules')
    }), text, () => back.forEach((f) => f()))
  }
  const skip = (row) => { const back = mark(idsOf(row), { status: 'skipped', note: null }); say('Skipped', back) }
  const moveTo = (row, household, name) => {
    const back = mark(idsOf(row), { household_id: household }), s = data.sources.find((q) => q.source === row.x.source)
    if (s && !s.wallet_id) save('text_sources', { user_id: me, source: s.source, label: s.label, household_id: household, wallet_id: null }, 'sources')
    say(`Moved to ${name}`, back)
  }
  const addWallet = (row) => {
    const s = data.sources.find((q) => q.source === row.x.source), w = newWallet({ name: s?.label || row.label, currency: row.currency, sort: Math.max(0, ...m.wallets.map((q) => q.sort + 1)), opening: s?.balance || 0, openedAt: s?.balance_at ? new Date(Date.parse(s.balance_at) + 1000).toISOString() : new Date().toISOString() })
    act(() => store.update('wallets', (l) => [...l, w]), `${w.name} added`)
    link(row.x.source, w.id)
    return w
  }

  // The ones they asked to always confirm
  const did = useRef(new Set())
  useEffect(() => {
    if (!ready || !store.settings?.setupAt) return
    const l = rows.filter((r) => r.auto && r.ready && !did.current.has(r.id))
    if (!l.length) return
    l.forEach((r) => did.current.add(r.id))
    confirm(l, `${many(l.length, 'payment')} confirmed for you`)
  }, [rows, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const paste = async (text) => {
    const token = await accessToken()
    const r = await fetch('/api/texts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ text, tz: new Date().getTimezoneOffset() }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error || 'That did not go through. Try again.')
    await load()
    return d
  }
  const newLink = async () => {
    const { data: t, error } = await supabase.rpc('new_text_link')
    if (error) throw error
    await load()
    return `${window.location.origin}/api/texts?k=${t}`
  }
  const stopLink = async () => { const { error } = await supabase.from('text_links').delete().eq('user_id', me); if (error) throw error; await load() }
  const unlink = (s) => save('text_sources', { user_id: me, source: s.source, label: s.label, household_id: null, wallet_id: null }, 'sources')
  const stopRule = (r) => save('text_rules', { ...r, auto: false }, 'rules')
  return { rows, elsewhere, ...data, load, confirm, skip, split, moveTo, addWallet, paste, newLink, stopLink, stopRule, unlink, autos: data.rules.filter((r) => r.auto && r.household_id === hid) }
}
