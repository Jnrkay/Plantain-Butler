// Household data store: local-first with cloud sync.
//
// - The UI reads from React state, mirrored to localStorage (pb-* keys) so the app
//   opens instantly and keeps working offline.
// - Every save diffs the new list against the last synced snapshot and queues only
//   the rows that changed. The queue lives in localStorage, so edits made offline
//   survive a restart and upload when the connection returns.
// - When the app comes back into focus, it pulls the latest from the cloud so
//   changes made on another device show up.
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { DEFAULT_PROFILE } from './constants'
import { uid, today } from './utils'
import { hash, isImported, packRow, unpackRow } from './history'

/* ---------------- row mapping ---------------- */
const num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : d)
const numOrNull = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v))
const strOrNull = (v) => (v === null || v === undefined || !String(v).trim() ? null : String(v).trim())
const dateOrNull = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null)
const numUndef = (v) => (v === null || v === undefined ? undefined : Number(v))
const cut = (v, n) => String(v || '').trim().slice(0, n)
const cur = (v) => (/^[A-Z]{3}$/.test(v || '') ? v : 'GHS')
const STATUSES = ['high', 'medium', 'low']

export const COLLECTIONS = {
  inventory: {
    table: 'inventory_items', cacheKey: 'pb-inventory',
    toRow: (i, h) => ({
      id: String(i.id), household_id: h, name: String(i.name || 'Unnamed').trim() || 'Unnamed', qty: num(i.qty),
      category: i.category || 'Other', status: STATUSES.includes(i.status) ? i.status : 'high',
      last_price: numOrNull(i.lastPrice), last_purchased: dateOrNull(i.lastPurchased), store: i.store || null,
      full_qty: numOrNull(i.fullQty), due_ack: dateOrNull(i.dueAck),
      brand: strOrNull(i.brand), product_type: strOrNull(i.productType),
    }),
    fromRow: (r) => ({
      id: r.id, name: r.name, qty: Number(r.qty), category: r.category, status: r.status,
      lastPrice: r.last_price === null ? undefined : Number(r.last_price),
      lastPurchased: r.last_purchased || undefined, store: r.store || '',
      fullQty: r.full_qty === null || r.full_qty === undefined ? undefined : Number(r.full_qty),
      dueAck: r.due_ack || undefined,
      brand: r.brand || '', productType: r.product_type || '',
    }),
  },
  transactions: {
    table: 'transactions', cacheKey: 'pb-transactions',
    toRow: (t, h) => ({
      id: String(t.id), household_id: h, item: String(t.item || t.name || 'Unnamed').trim() || 'Unnamed',
      qty: num(t.qty, 1), price: num(t.price), category: t.category || 'Other', store: t.store || null,
      date: dateOrNull(t.date) || today(),
      brand: strOrNull(t.brand), product_type: strOrNull(t.productType),
      wallet_id: t.walletId || null, paid: numOrNull(t.paid),
      ...(t.createdAt ? { created_at: t.createdAt } : {}), // when it was logged, even if that was offline
    }),
    fromRow: (r) => ({
      id: r.id, item: r.item, qty: Number(r.qty), price: Number(r.price), category: r.category,
      store: r.store || '', date: r.date, brand: r.brand || '', productType: r.product_type || '',
      walletId: r.wallet_id || null, paid: numUndef(r.paid), createdAt: r.created_at, createdBy: r.created_by || null,
    }),
  },
  shoppingList: {
    table: 'shopping_items', cacheKey: 'pb-shopping-list',
    toRow: (s, h) => ({
      id: String(s.id), household_id: h, name: String(s.name || 'Unnamed').trim() || 'Unnamed', qty: num(s.qty, 1),
      est_price: num(s.estPrice), category: s.category || 'Other', store: s.store || null, checked: !!s.checked,
    }),
    fromRow: (r) => ({
      id: r.id, name: r.name, qty: Number(r.qty), estPrice: Number(r.est_price), category: r.category,
      store: r.store || '', checked: r.checked,
    }),
  },
  wallets: {
    table: 'wallets', cacheKey: 'pb-wallets',
    toRow: (w, h) => ({
      id: String(w.id), household_id: h, name: cut(w.name, 60) || 'Wallet', currency: cur(w.currency), opening: num(w.opening), opened_at: w.openedAt, sort: num(w.sort),
    }),
    fromRow: (r) => ({ id: r.id, name: r.name, currency: r.currency, opening: Number(r.opening), openedAt: r.opened_at, sort: r.sort }),
  },
  pots: {
    table: 'pots', cacheKey: 'pb-pots',
    toRow: (p, h) => ({
      id: String(p.id), household_id: h, kind: p.kind || 'own', type: ['stock', 'due', 'plain'].includes(p.type) ? p.type : 'plain', name: cut(p.name, 40) || 'Pot',
      plan: num(p.plan), opening: num(p.opening), opened_at: p.openedAt, categories: p.categories || [], butler_name: strOrNull(p.butlerName), sort: num(p.sort),
    }),
    fromRow: (r) => ({
      id: r.id, kind: r.kind, type: r.type, name: r.name, plan: Number(r.plan), opening: Number(r.opening), openedAt: r.opened_at,
      categories: Array.isArray(r.categories) ? r.categories : [], butlerName: r.butler_name || '', sort: r.sort,
    }),
  },
  entries: {
    table: 'entries', cacheKey: 'pb-entries',
    toRow: (e, h) => ({
      id: String(e.id), household_id: h, kind: e.kind, title: cut(e.title, 120), amount: num(e.amount), currency: cur(e.currency), base: num(e.base),
      wallet_id: e.walletId || null, to_wallet_id: e.toWalletId || null, to_amount: numOrNull(e.toAmount), pot_id: e.potId || null, to_pot_id: e.toPotId || null,
      category: strOrNull(e.category), store: strOrNull(e.store), one_off: !!e.oneOff, bill_id: e.billId || null, source: e.source || 'typed',
      date: dateOrNull(e.date) || today(), logged_at: e.loggedAt,
    }),
    fromRow: (r) => ({
      id: r.id, kind: r.kind, title: r.title, amount: Number(r.amount), currency: r.currency, base: Number(r.base),
      walletId: r.wallet_id, toWalletId: r.to_wallet_id, toAmount: r.to_amount === null ? null : Number(r.to_amount), potId: r.pot_id, toPotId: r.to_pot_id,
      category: r.category || '', store: r.store || '', oneOff: r.one_off, billId: r.bill_id, source: r.source, date: r.date, loggedAt: r.logged_at, createdBy: r.created_by || null,
    }),
  },
  bills: {
    table: 'bills', cacheKey: 'pb-bills',
    toRow: (b, h) => ({
      id: String(b.id), household_id: h, name: cut(b.name, 80) || 'Bill', amount: num(b.amount), pot_id: b.potId || null, category: strOrNull(b.category),
      due: dateOrNull(b.due) || today(), day: Math.min(31, Math.max(1, num(b.day, 1))), repeats: ['once', 'month', 'year'].includes(b.repeats) ? b.repeats : 'month',
    }),
    fromRow: (r) => ({ id: r.id, name: r.name, amount: Number(r.amount), potId: r.pot_id, category: r.category || '', due: r.due, day: r.day, repeats: r.repeats }),
  },
}
const KEYS = Object.keys(COLLECTIONS)

/* ---------------- local cache ---------------- */
// Each person can have two accounts: the shared household and a private personal one.
// The personal account's copy on this phone sits under its own keys, so switching between
// them never mixes data and never drops an edit that is still waiting to upload.
const ACCOUNT_KEY = 'pb-account'
const readAccount = () => { try { return localStorage.getItem(ACCOUNT_KEY) === 'personal' ? 'personal' : 'household' } catch { return 'household' } }
let account = readAccount()
const nameFor = (acc, k) => (acc === 'personal' ? `me:${k}` : k)
const box = (acc) => ({
  get: (k, d) => { try { const v = localStorage.getItem(nameFor(acc(), k)); return v ? JSON.parse(v) : d } catch { return d } },
  // False when the phone's storage is full or blocked
  set: (k, v) => { try { localStorage.setItem(nameFor(acc(), k), JSON.stringify(v)); return true } catch { return false } },
  del: (k) => { try { localStorage.removeItem(nameFor(acc(), k)) } catch { /* ignore */ } },
})
const LS = box(() => account)
const otherAccount = () => (account === 'personal' ? 'household' : 'personal')
const LS2 = box(otherAccount)
const OPEN_FN = { household: 'ensure_household', personal: 'ensure_personal' }
const LINK_KEY = 'pb-linked-household'
const QUEUE_KEY = 'pb-sync-queue'
const PROFILE_KEY = 'pb-profile'
const BUDGETS_KEY = 'pb-budgets'
const LEARNING_KEY = 'pb-learning'
const SNAP_KEY = 'pb-last-synced'
const SETTINGS_KEY = 'pb-settings'
// Bump when the shape of synced rows changes, so an app update re-reads the account
// before trusting this phone's saved snapshot (prevents stale overwrites after updates).
const SNAP_V = 5
const HISTORY_KEY = 'pb-history'

const withIds = (list) => (Array.isArray(list) ? list : []).map((x) => (x && x.id ? x : { ...x, id: uid() }))

export function readLocalData() {
  return {
    profile: LS.get(PROFILE_KEY, null),
    budgets: LS.get(BUDGETS_KEY, {}),
    learning: LS.get(LEARNING_KEY, {}),
    settings: LS.get(SETTINGS_KEY, undefined),
    ...Object.fromEntries(KEYS.map((k) => [k, k === 'entries' ? [...withIds(LS.get(COLLECTIONS[k].cacheKey, [])), ...LS.get(HISTORY_KEY, []).map(unpackRow)] : withIds(LS.get(COLLECTIONS[k].cacheKey, []))])),
  }
}
const hasData = (d) => !!(d.inventory.length || d.transactions.length || d.shoppingList.length || d.profile?.onboarded)

// Keeps a list on the phone. Imported history sits apart in a short form, so years of it still fit.
// If the phone runs out of room, its saved snapshot goes too: the app then reads the account again
// next time, instead of taking the rows that did not fit for deleted ones.
const unsaved = new Set()
let kept = null // the imported rows last written, so everyday changes do not write them all again
function writeList(k, list) {
  let ok
  if (k === 'entries') {
    const old = list.filter(isImported), same = kept && kept.acc === account && kept.rows.length === old.length && kept.rows.every((x, i) => x === old[i])
    ok = LS.set(COLLECTIONS[k].cacheKey, old.length ? list.filter((x) => !isImported(x)) : list)
    if (ok && !same) { ok = LS.set(HISTORY_KEY, old.map(packRow)); kept = ok ? { acc: account, rows: old } : null }
  } else ok = LS.set(COLLECTIONS[k].cacheKey, list)
  const key = `${account}:${k}`
  if (ok) unsaved.delete(key); else { unsaved.add(key); LS.del(SNAP_KEY) }
}

function writeCache(data) {
  LS.set(PROFILE_KEY, data.profile)
  LS.set(BUDGETS_KEY, data.budgets)
  LS.set(LEARNING_KEY, data.learning || {})
  if (data.settings !== undefined) LS.set(SETTINGS_KEY, data.settings)
  KEYS.forEach((k) => writeList(k, data[k]))
}
// Conversations and memories on this phone belong to one account at a time
const clearButler = () => ['pb-chat-current', 'pb-chat-cache', 'pb-memories'].forEach((k) => { try { localStorage.removeItem(k) } catch { /* ignore */ } })
const ALL_KEYS = [PROFILE_KEY, BUDGETS_KEY, LEARNING_KEY, LINK_KEY, QUEUE_KEY, SNAP_KEY, SETTINGS_KEY, HISTORY_KEY, ...KEYS.map((k) => COLLECTIONS[k].cacheKey), 'pb-classified']
export function clearLocalData({ everything = false } = {}) {
  kept = null
  ALL_KEYS.forEach(LS.del)
  if (everything) { ALL_KEYS.forEach(LS2.del); account = 'household'; try { localStorage.removeItem(ACCOUNT_KEY) } catch { /* ignore */ } }
  clearButler()
  try { sessionStorage.removeItem('pb-butler-chat') } catch { /* ignore */ }
}

/* ---------------- cloud I/O ---------------- */
async function fetchAll(table, hid, only = (q) => q) {
  const rows = []
  const page = 1000
  for (let from = 0; ; from += page) {
    // Rows added together share a moment, so the id settles the order between pages
    const { data, error } = await only(supabase.from(table).select('*').eq('household_id', hid)).order('created_at').order('id').range(from, from + page - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < page) break
  }
  return rows
}

const settingsFrom = (r) => (r ? { setupAt: r.setup_at, main: r.main_currency, remindDays: r.remind_days } : null)
const settingsRow = (s, hid, userId) => ({ household_id: hid, user_id: userId, setup_at: s.setupAt || null, main_currency: cur(s.main), remind_days: num(s.remindDays, 3) })

// Imported history hardly ever changes, so it is read once each time the app opens and again when a file
// is added or removed. `have` is what this phone already read: { hid, mark, rows }.
const importsMark = (profile) => (profile?.imports || []).map((x) => x.id).join()
async function loadCloud(hid, userId, have) {
  const [{ data: hh, error }, { data: mine, error: e2 }, ...lists] = await Promise.all([
    supabase.from('households').select('profile,budgets,learning').eq('id', hid).single(),
    supabase.from('member_settings').select('*').eq('household_id', hid).eq('user_id', userId).maybeSingle(),
    ...KEYS.map((k) => fetchAll(COLLECTIONS[k].table, hid, k === 'entries' ? (q) => q.not('source', 'like', 'import:%') : undefined)),
  ])
  if (error || e2) throw error || e2
  const mark = importsMark(hh.profile)
  const out = { settings: settingsFrom(mine), profile: hh.profile && Object.keys(hh.profile).length ? hh.profile : null, budgets: hh.budgets || {}, learning: hh.learning || {} }
  KEYS.forEach((k, i) => { out[k] = lists[i].map(COLLECTIONS[k].fromRow) })
  if (mark) out.entries.push(...(have?.hid === hid && have.mark === mark ? have.rows : (await fetchAll('entries', hid, (q) => q.like('source', 'import:%'))).map(COLLECTIONS.entries.fromRow)))
  return out
}

async function uploadAll(hid, data) {
  const patch = {}
  if (data.profile) patch.profile = data.profile
  if (data.budgets && Object.keys(data.budgets).length) patch.budgets = data.budgets
  if (data.learning && Object.keys(data.learning).length) patch.learning = data.learning
  if (Object.keys(patch).length) {
    const { error } = await supabase.from('households').update(patch).eq('id', hid)
    if (error) throw error
  }
  for (const k of KEYS) {
    const rows = data[k].map((x) => COLLECTIONS[k].toRow(x, hid))
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase.from(COLLECTIONS[k].table).upsert(rows.slice(i, i + 500))
      if (error) throw error
    }
  }
}

// What each row looked like when it was last in step with the account, as a short fingerprint
const snapshotOf = (k, list, hid) => new Map(list.map((x) => [String(x.id), hash(JSON.stringify(COLLECTIONS[k].toRow(x, hid)))]))

// settings: undefined = not known yet, null = this person hasn't set this account up
const EMPTY = { settings: undefined, profile: null, budgets: {}, learning: {}, ...Object.fromEntries(KEYS.map((k) => [k, []])) }

const writeSnap = (snap) => {
  if (KEYS.some((k) => unsaved.has(`${account}:${k}`)) || !LS.set(SNAP_KEY, { _v: SNAP_V, ...Object.fromEntries(KEYS.map((k) => [k, Object.fromEntries(snap[k] || [])])) })) LS.del(SNAP_KEY)
}
// The saved snapshot, if it can be trusted. Version 4 kept whole rows, so those are turned into fingerprints.
const readSnap = (ls) => {
  const last = ls.get(SNAP_KEY, null)
  if (!last || (last._v !== SNAP_V && last._v !== 4)) return null
  return Object.fromEntries(KEYS.map((k) => [k, new Map(Object.entries(last[k] || {}).map(([id, v]) => [id, last._v === 4 ? hash(v) : v]))]))
}

/* ---------------- uploading queued edits ---------------- */
// Sends what's in `q` and removes each edit once the account has it. Returns true if all went through.
async function push(q, hid) {
  let ok = true
  const groups = {}
  // Rows saved by different app versions can have different columns; mixing them in one request
  // would blank the missing ones, so each shape goes on its own.
  Object.entries(q).forEach(([key, op]) => { (groups[`${op.t}|${op.op}|${op.row ? Object.keys(op.row).sort().join() : ''}`] ||= []).push([key, op]) })
  // Big changes go up in parts, so one never gets too large to send
  const parts = Object.entries(groups).flatMap(([g, items]) => {
    const kind = g.split('|')[1], size = kind === 'upsert' ? 500 : kind === 'delete' ? 100 : items.length
    return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => [g, items.slice(i * size, (i + 1) * size)])
  })
  for (const [g, items] of parts) {
    const [table, kind] = g.split('|')
    let res
    if (kind === 'upsert') res = await supabase.from(table).upsert(items.map(([, o]) => o.row))
    else if (kind === 'delete') res = await supabase.from(table).delete().in('id', items.map(([, o]) => o.id))
    else if (kind === 'patch') { for (const [, o] of items) { res = await supabase.from(table).update(o.patch).eq('id', o.id); if (res.error) break } }
    else if (kind === 'update') res = await supabase.from('households').update(Object.assign({}, ...items.map(([, o]) => o.patch))).eq('id', hid)
    if (res?.error) {
      ok = false
      // Only a row that breaks a rule for good (wrong value, or not allowed) is ever given up on.
      // Anything else, like a database that isn't updated yet, waits in the queue.
      const refused = /^(22|23|42501)/.test(res.error.code || '') && res.status < 500
      items.forEach(([key, o]) => {
        if (q[key] !== o) return
        o.tries = (o.tries || 0) + 1
        if (refused && o.tries >= 3) delete q[key]
      })
    } else {
      items.forEach(([key, o]) => { if (q[key] === o) delete q[key] }) // keep newer edits made meanwhile
    }
  }
  return ok
}
// Edits left behind in the account that isn't open right now
async function pushOther() {
  const q = LS2.get(QUEUE_KEY, {}), hid = LS2.get(LINK_KEY, null)
  if (!hid || !Object.keys(q).length) return
  const acc = account
  try { await push(q, hid) } catch { /* next time */ }
  if (acc === account) LS2.set(QUEUE_KEY, q)
}

/* ---------------- the hook ---------------- */
// phase: 'loading' | 'signedOut' | 'syncing' | 'link' | 'ready' | 'error'
export function useHouseholdStore() {
  const [session, setSession] = useState(undefined)
  const [phase, setPhase] = useState('loading')
  const [error, setError] = useState('')
  const [data, setData] = useState(EMPTY)
  const [sync, setSync] = useState({ state: 'idle', pending: 0, lastSynced: null })
  const [pendingLocal, setPendingLocal] = useState(null) // pre-account data awaiting a merge/discard decision

  const hidRef = useRef(null)
  const snap = useRef({})
  const queue = useRef(LS.get(QUEUE_KEY, {})) // key -> { t, op, id?, row?, patch?, tries }
  const flushing = useRef(null) // the upload in progress, if any
  const flushTimer = useRef(null)
  const editVersion = useRef(0)
  const userRef = useRef(null)
  const historyRef = useRef(null) // the imported history read so far: { hid, mark }
  const [acc, setAcc] = useState(account)
  const dataRef = useRef(data)
  dataRef.current = data

  const setPendingCount = () => setSync((s) => ({ ...s, pending: Object.keys(queue.current).length }))
  const persistQueue = () => { LS.set(QUEUE_KEY, queue.current); setPendingCount() }

  /* ----- session ----- */
  useEffect(() => {
    supabase.auth.getSession().then(({ data: d }) => setSession(d.session || null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s || null))
    return () => sub.subscription.unsubscribe()
  }, [])

  /* ----- flushing ----- */
  const flush = useCallback(() => {
    if (flushing.current) return flushing.current
    const run = (async () => {
      const hid = hidRef.current, q = queue.current
      if (!hid) return
      if (!Object.keys(q).length) { setSync((s) => ({ ...s, state: 'synced', pending: 0 })); return }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { setSync((s) => ({ ...s, state: 'offline' })); return }
      setSync((s) => ({ ...s, state: 'syncing' }))
      let ok = false
      try { ok = await push(q, hid) } catch { /* offline or interrupted */ }
      persistQueue()
      const left = Object.keys(q).length
      setSync((s) => ({ state: !ok ? (navigator.onLine === false ? 'offline' : 'error') : left ? 'syncing' : 'synced', pending: left, lastSynced: ok ? new Date() : s.lastSynced }))
      if (left && ok) setTimeout(() => flush(), 50)
    })().finally(() => { flushing.current = null })
    flushing.current = run
    return run
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const scheduleFlush = useCallback(() => {
    clearTimeout(flushTimer.current)
    flushTimer.current = setTimeout(() => flush(), 400)
  }, [flush])

  useEffect(() => {
    const onOnline = () => { flush(); pushOther() }
    window.addEventListener('online', onOnline)
    const iv = setInterval(() => { if (Object.keys(queue.current).length) flush(); pushOther() }, 30000)
    return () => { window.removeEventListener('online', onOnline); clearInterval(iv) }
  }, [flush])

  /* ----- applying data ----- */
  const applyData = useCallback((d, { fromCloud } = {}) => {
    const hid = hidRef.current
    const next = {
      settings: d.settings, profile: d.profile || null, budgets: d.budgets || {}, learning: d.learning || {},
      ...Object.fromEntries(KEYS.map((k) => [k, withIds(d[k])])),
    }
    if (fromCloud) { KEYS.forEach((k) => { snap.current[k] = snapshotOf(k, next[k], hid) }); historyRef.current = { hid, mark: importsMark(next.profile) } }
    dataRef.current = next
    setData(next)
    writeCache(next)
  }, [])

  const refresh = useCallback(async () => {
    const hid = hidRef.current
    if (!hid) return
    if (Object.keys(queue.current).length) { await flush(); if (Object.keys(queue.current).length) return }
    const v = editVersion.current
    try {
      const cloud = await loadCloud(hid, userRef.current, historyRef.current && { ...historyRef.current, rows: dataRef.current.entries.filter(isImported) })
      if (hidRef.current !== hid) return
      if (editVersion.current !== v || Object.keys(queue.current).length) return // a local edit happened meanwhile
      applyData(cloud, { fromCloud: true })
      setSync((s) => ({ ...s, state: 'synced', lastSynced: new Date() }))
    } catch {
      setSync((s) => ({ ...s, state: navigator.onLine === false ? 'offline' : 'error' }))
    }
  }, [applyData, flush])

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && phase === 'ready') refresh() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis) }
  }, [phase, refresh])

  /* ----- boot after sign-in ----- */
  const booted = useRef(null)
  useEffect(() => {
    if (session === undefined) return
    if (!session) { setPhase('signedOut'); booted.current = null; return }
    if (booted.current === session.user.id) return
    booted.current = session.user.id
    userRef.current = session.user.id
    ;(async () => {
      const linked = LS.get(LINK_KEY, null)
      const local = readLocalData()
      // Fast path: this device already belongs to the user's household — show the cache, then refresh.
      const last = linked ? readSnap(LS) : null, trusted = !!last
      if (linked) {
        hidRef.current = linked
        KEYS.forEach((k) => { snap.current[k] = snapshotOf(k, [], linked) })
        // Snapshot reflects what the cloud had at last sync; queued ops cover the rest.
        if (trusted) KEYS.forEach((k) => { snap.current[k] = last[k] })
        applyData(local)
        // After an app update the saved snapshot can't be trusted: re-read the account first
        setPhase(trusted ? 'ready' : 'syncing')
      } else {
        setPhase('syncing')
      }
      try {
        const { data: hid, error: e1 } = await supabase.rpc(OPEN_FN[account])
        if (e1) throw e1
        if (linked && linked !== hid) { await push(queue.current, linked).catch(() => {}); clearLocalData(); queue.current = {}; persistQueue() }
        hidRef.current = hid
        if (linked === hid) { await flush(); await refresh(); setPhase('ready'); return }

        const cloud = await loadCloud(hid, session.user.id)
        const cloudEmpty = !hasData(cloud)
        if (hasData(local) && !linked) {
          if (cloudEmpty) {
            await uploadAll(hid, local)
            LS.set(LINK_KEY, hid)
            applyData({ ...local, settings: cloud.settings }, { fromCloud: true })
          } else {
            applyData(cloud, { fromCloud: true })
            LS.set(LINK_KEY, hid)
            setPendingLocal(local)
            setPhase('link')
            return
          }
        } else {
          LS.set(LINK_KEY, hid)
          applyData(cloud, { fromCloud: true })
        }
        setSync({ state: 'synced', pending: 0, lastSynced: new Date() })
        setPhase('ready')
      } catch (e) {
        if (linked) { setSync((s) => ({ ...s, state: 'offline' })); setPhase('ready'); return } // keep working from the cache
        setError(e?.message || 'Could not reach your account.')
        setPhase('error')
        booted.current = null
      }
    })()
  }, [session, applyData, flush, refresh])

  // Remember the cloud snapshot so a cold start offline still diffs correctly
  useEffect(() => { if (phase === 'ready') writeSnap(snap.current) }, [sync.lastSynced, phase])

  /* ----- saving ----- */
  const saveCollection = useCallback((key) => (list) => {
    const hid = hidRef.current
    const cfg = COLLECTIONS[key]
    const items = withIds(list)
    editVersion.current++
    dataRef.current = { ...dataRef.current, [key]: items }
    setData(dataRef.current)
    writeList(key, items)
    if (!hid) return
    const prev = snap.current[key] || new Map()
    const next = snapshotOf(key, items, hid)
    items.forEach((x) => {
      const id = String(x.id)
      if (prev.get(id) !== next.get(id)) queue.current[`${cfg.table}:${id}`] = { t: cfg.table, op: 'upsert', row: cfg.toRow(x, hid) }
    })
    prev.forEach((_, id) => {
      if (!next.has(id)) queue.current[`${cfg.table}:${id}`] = { t: cfg.table, op: 'delete', id }
    })
    snap.current[key] = next
    persistQueue()
    scheduleFlush()
  }, [scheduleFlush])

  const saveHouseholdField = useCallback((field, cacheKey) => (value) => {
    editVersion.current++
    dataRef.current = { ...dataRef.current, [field]: value }
    setData(dataRef.current)
    LS.set(cacheKey, value)
    if (!hidRef.current) return
    queue.current[`households:${field}`] = { t: 'households', op: 'update', patch: { [field]: value } }
    persistQueue()
    scheduleFlush()
  }, [scheduleFlush])

  const saveSettings = useCallback((patch) => {
    editVersion.current++
    const next = { setupAt: null, main: 'GHS', remindDays: 3, ...(dataRef.current.settings || {}), ...patch }
    dataRef.current = { ...dataRef.current, settings: next }
    setData(dataRef.current)
    LS.set(SETTINGS_KEY, next)
    if (!hidRef.current || !userRef.current) return
    queue.current['member_settings:me'] = { t: 'member_settings', op: 'upsert', row: settingsRow(next, hidRef.current, userRef.current) }
    persistQueue()
    scheduleFlush()
  }, [scheduleFlush]) // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((key, fn) => saveCollection(key)(fn(dataRef.current[key])), [saveCollection])

  // Runs a change and returns a way to undo exactly that change, without touching anything
  // else that was added (here or by someone else) in the meantime.
  const track = useCallback((change) => {
    const hid = hidRef.current, was = dataRef.current
    change()
    const now = dataRef.current, undo = KEYS.map((key) => {
      if (was[key] === now[key]) return null
      const a = snapshotOf(key, was[key], hid), b = snapshotOf(key, now[key], hid)
      return { key, added: now[key].filter((x) => !a.has(String(x.id))).map((x) => x.id), before: was[key].filter((x) => a.get(String(x.id)) !== b.get(String(x.id))) }
    }).filter(Boolean)
    return () => {
      if (hidRef.current !== hid) return
      undo.forEach(({ key, added, before }) => update(key, (list) => {
        const gone = new Set(added), back = new Map(before.map((x) => [x.id, x]))
        const kept = list.filter((x) => !gone.has(x.id)).map((x) => { const o = back.get(x.id); back.delete(x.id); return o || x })
        return [...back.values(), ...kept]
      }))
      if (now.profile !== was.profile) saveHouseholdField('profile', PROFILE_KEY)(was.profile)
    }
  }, [update, saveHouseholdField])

  // Imported history goes straight to the account, in parts, and only then onto this phone: all of it or none.
  const addHistory = useCallback(async (id, rows) => {
    const hid = hidRef.current, cfg = COLLECTIONS.entries, drop = () => supabase.from('entries').delete().eq('household_id', hid).eq('source', `import:${id}`)
    try {
      for (let i = 0; i < rows.length; i += 500) {
        const { error: e } = await supabase.from('entries').upsert(rows.slice(i, i + 500).map((x) => cfg.toRow(x, hid)))
        if (e) throw e
      }
      if (hidRef.current !== hid) throw new Error('moved')
    } catch (e) { await drop().then(() => {}, () => {}); throw e }
    editVersion.current++
    snap.current.entries = new Map([...(snap.current.entries || []), ...snapshotOf('entries', rows, hid)])
    dataRef.current = { ...dataRef.current, entries: [...dataRef.current.entries, ...rows] }
    setData(dataRef.current)
    writeList('entries', dataRef.current.entries)
  }, [])
  const removeHistory = useCallback(async (id) => {
    const hid = hidRef.current, source = `import:${id}`
    const { error: e } = await supabase.from('entries').delete().eq('household_id', hid).eq('source', source)
    if (e) throw e
    if (hidRef.current !== hid) return
    editVersion.current++
    const gone = new Set(dataRef.current.entries.filter((x) => x.source === source).map((x) => String(x.id)))
    gone.forEach((x) => { snap.current.entries?.delete(x); delete queue.current[`entries:${x}`] })
    persistQueue()
    dataRef.current = { ...dataRef.current, entries: dataRef.current.entries.filter((x) => !gone.has(String(x.id))) }
    setData(dataRef.current)
    writeList('entries', dataRef.current.entries)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Money moved to this person's other account lands there straight away. Returns a way to take it back.
  const sendAcross = useCallback(async (entry) => {
    const hid = LS2.get(LINK_KEY, null)
    if (!hid) throw new Error('not open yet')
    const { error: e } = await supabase.from('entries').upsert(COLLECTIONS.entries.toRow(entry, hid))
    if (e) throw e
    return async () => { const { error: e2 } = await supabase.from('entries').delete().eq('id', entry.id); if (e2) throw e2 }
  }, [])
  const walletsAcross = useCallback(async () => {
    const hid = LS2.get(LINK_KEY, null)
    return hid ? (await fetchAll('wallets', hid)).map(COLLECTIONS.wallets.fromRow).sort((a, b) => a.sort - b.sort) : []
  }, [])

  // A change to one row outside the lists above (what's waiting in Review). Works offline like the rest.
  // The same function every time: Review reloads whenever this changes
  const waitingFor = useCallback((key) => !!queue.current[key] || !!LS2.get(QUEUE_KEY, {})[key], [])
  const patchRow = useCallback((table, id, patch) => {
    const key = `${table}:${id}`
    queue.current[key] = { t: table, op: 'patch', id, patch: { ...(queue.current[key]?.patch || {}), ...patch } }
    persistQueue()
    scheduleFlush()
  }, [scheduleFlush]) // eslint-disable-line react-hooks/exhaustive-deps

  const actions = {
    patchRow, waitingFor, addHistory, removeHistory, sendAcross, walletsAcross, otherHousehold: () => LS2.get(LINK_KEY, null), saveSettings, update, track, saveList: (key, list) => saveCollection(key)(list),
    saveProfile: saveHouseholdField('profile', PROFILE_KEY),
    saveBudgets: saveHouseholdField('budgets', BUDGETS_KEY),
    saveLearning: saveHouseholdField('learning', LEARNING_KEY),
    saveInv: saveCollection('inventory'),
    saveTx: saveCollection('transactions'),
    saveSL: saveCollection('shoppingList'),
  }

  /* ----- pre-account data decision ----- */
  const resolveLocal = useCallback(async (merge) => {
    const local = pendingLocal
    setPendingLocal(null)
    if (merge && local) {
      const cur = dataRef.current
      const mergeList = (a, b) => { const ids = new Set(a.map((x) => String(x.id))); return [...a, ...b.filter((x) => !ids.has(String(x.id)))] }
      ['inventory', 'transactions', 'shoppingList'].forEach((k) => actions[{ inventory: 'saveInv', transactions: 'saveTx', shoppingList: 'saveSL' }[k]](mergeList(cur[k], local[k])))
      if (!cur.profile?.onboarded && local.profile) actions.saveProfile(local.profile)
      if (!Object.keys(cur.budgets || {}).length && local.budgets && Object.keys(local.budgets).length) actions.saveBudgets(local.budgets)
    }
    setPhase('ready')
  }, [pendingLocal]) // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(async () => {
    await flush()
    await pushOther()
    await supabase.auth.signOut().catch(() => {})
    forgetPhone()
  }, [flush]) // eslint-disable-line react-hooks/exhaustive-deps

  // Everything this phone holds for the person who was signed in
  const forgetPhone = () => {
    clearLocalData({ everything: true })
    try { localStorage.removeItem('pb-inbox') } catch { /* ignore */ }
    setAcc('household')
    queue.current = {}
    hidRef.current = null
    snap.current = {}
    setData(EMPTY)
    setSync({ state: 'idle', pending: 0, lastSynced: null })
  }

  const deleteAccount = useCallback(async () => {
    const { data: d, error: e } = await supabase.rpc('delete_account')
    if (e || d?.status !== 'ok') throw e || new Error('not deleted')
    clearTimeout(flushTimer.current)
    queue.current = {}
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    forgetPhone()
    const sweep = () => { try { Object.keys(localStorage).filter((k) => /^(pb-|me:)/.test(k) && k !== 'pb-auth').forEach((k) => localStorage.removeItem(k)) } catch { /* ignore */ } }
    sweep()
    setTimeout(sweep, 600) // anything that was still being written
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // After joining or leaving a household: save pending edits, forget this phone's copy
  // of the old household, and load the new active one from the account.
  // Resolves to false, changing nothing, while there are edits that haven't reached the account.
  const canSwitch = useCallback(async () => { await flush(); return !Object.keys(queue.current).length }, [flush])
  const switchHousehold = useCallback(async () => {
    if (!(await canSwitch())) return false
    clearLocalData()
    queue.current = {}
    persistQueue()
    hidRef.current = null
    snap.current = {}
    setData(EMPTY)
    setPhase('syncing')
    booted.current = null
    setSession((s) => (s ? { ...s } : s))
    return true
  }, [canSwitch]) // eslint-disable-line react-hooks/exhaustive-deps

  // Move between Household and Personal. Edits still waiting to upload stay in their own
  // account's queue. The first time needs a connection; after that it opens from this phone.
  const openAccount = useCallback(async (kind) => {
    if (kind === account) return true
    await flush()
    const known = LS2.get(LINK_KEY, null), lastSnap = readSnap(LS2)
    let hid = known, cloud = null
    if (!known || !lastSnap) {
      if (known) await pushOther()
      const { data: h, error: e } = await supabase.rpc(OPEN_FN[kind])
      if (e) throw e
      hid = h
      cloud = await loadCloud(hid, userRef.current)
    }
    editVersion.current++
    clearTimeout(flushTimer.current)
    writeSnap(snap.current)
    account = kind
    try { localStorage.setItem(ACCOUNT_KEY, kind) } catch { /* ignore */ }
    clearButler()
    hidRef.current = hid
    queue.current = LS.get(QUEUE_KEY, {})
    if (cloud) { LS.set(LINK_KEY, hid); applyData(cloud, { fromCloud: true }) } else {
      KEYS.forEach((k) => { snap.current[k] = lastSnap[k] })
      applyData(readLocalData())
    }
    setAcc(kind)
    setSync({ state: cloud ? 'synced' : 'idle', pending: Object.keys(queue.current).length, lastSynced: cloud ? new Date() : null })
    if (!cloud) refresh()
    return true
  }, [flush, applyData, refresh])

  const retry = useCallback(() => { setError(''); booted.current = null; setSession((s) => (s ? { ...s } : s)) }, [])

  return {
    session, phase, error, sync, pendingLocal, retry, signOut, deleteAccount, resolveLocal, refresh, switchHousehold, canSwitch, openAccount, account: acc,
    current: () => dataRef.current,
    householdId: hidRef.current,
    settings: data.settings,
    profile: data.profile || null,
    budgets: data.budgets || {},
    learning: data.learning || {},
    inventory: data.inventory, transactions: data.transactions, shoppingList: data.shoppingList,
    wallets: data.wallets, pots: data.pots, entries: data.entries, bills: data.bills,
    ...actions,
    defaultProfile: DEFAULT_PROFILE,
  }
}
