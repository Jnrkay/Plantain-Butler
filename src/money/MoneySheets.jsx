// Everything that slides up: money in, out and moves, payments, bills, wallets, pots and currency
import { useEffect, useState } from 'react'
import { CURRENCIES } from '../lib/currencies'
import { BASE, HIDDEN, curName, dayLabel, guess, localDay, many, newEntry, newPot, newWallet, plain, plusDays, potCats, potIcon, r2, readLine, recall, today, at } from '../lib/money'
import { ruleType } from '../lib/learn'
import { balanceCheck } from '../lib/review'
import { supabase } from '../lib/supabase'
import { sendFeedback } from '../lib/feedback'
import { exportBackup } from '../components/OverflowMenu'
import { Sheet, useSheetClose } from '../components/ui'
import { importOf, isImported } from '../lib/history'
import { useMoney } from './ctx'
import ImportSheet from './ImportSheet'
import { Ic } from './icons'
import { Amt, Btn, Check, Chip, CurPill, DateBox, F, Flag, NumInput, Opts, Roll, Seg, Select, Suggest, Tx, example, numberOf, withCommas } from './parts'
import { TxRow } from './rows'
import { DOLLAR_WALLET, SAVING_KINDS, SAVING_WALLET, WALLET_KINDS, billIdeas, catIdeas, incomeIdeas, potIdeas, spendIdeas, uniqueName, walletIdeas } from './ideas'

const Close = () => { const close = useSheetClose(); return <button type="button" className="sq" onClick={close} aria-label="Close"><Ic k="x" /></button> }
export function Panel({ title, children, onClose, gap = 0 }) {
  return <Sheet onClose={onClose} label={title} gap={gap}><div className="mb id-sheet"><div className="hd"><h3>{title}</h3><Close /></div>{children}</div></Sheet>
}
const NEW = '+'
const str = (n) => (n ? withCommas(String(r2(n))) : '')
const catList = (p, blank) => [['', blank], ...potCats(p).map((c) => [c, c]), ...(p?.kind === 'supplies' ? [] : [[NEW, 'New category']])]

function NewCategory({ pot, words, value, onChange }) {
  const l = catIdeas(pot, words)
  return <><F label="New category"><input value={value} onChange={(e) => onChange(e.target.value)} maxLength={24} autoComplete="off" autoFocus placeholder={example(l)} /></F><Suggest options={l} value={value} onPick={(x) => onChange(x.v)} /></>
}

/* ---------- money in, money out, move ---------- */
function MoneySheet({ mode: start = 'out', pot, fromPot, toPot, amount, between = 'pots', wallet, onClose }) {
  const M = useMoney(), { m, f, say } = M
  const [mode, setMode] = useState(start), [bt, setBt] = useState(between)
  const [quick, setQuick] = useState(''), [amt, setAmt] = useState(''), [what, setWhat] = useState(''), [date, setDate] = useState(today())
  const [wid, setWid] = useState(wallet || m.payFrom[0]?.id || ''), [pid, setPid] = useState(pot || ''), [cat, setCat] = useState(''), [ncat, setNcat] = useState('')
  const [once, setOnce] = useState(false), [fillPots, setFill] = useState(false), [stock, setStock] = useState(null)
  const w = m.wallet(wid) || m.wallets[0], p = m.pot(pid) || m.other || m.pots[0], known = recall(m, what)
  const inWallet = (base) => str(base / (m.wallets.length ? f.rates[w.currency] : 1))
  const spend = spendIdeas(m, f, pot ? p : null).map((x) => ({ ...x, x: x.habit ? inWallet(x.habit.base) : '' })), income = incomeIdeas(m)
  const toStock = stock ?? !!(p?.kind === 'supplies' && ruleType(what))
  // A name we know brings its pot and category; a new one is matched on its words
  const place = (h) => { if (pot && h.potId !== pot) return; const x = m.pot(h.potId); if (x) { setPid(x.id); setCat(potCats(x).includes(h.category) ? h.category : '') } if (m.wallet(h.walletId)) setWid(h.walletId) }
  const name = (v) => {
    setWhat(v)
    if (mode !== 'out') return
    const h = recall(m, v), g = !h && guess(m, v)
    if (h) place(h); else if (g && !pot) { setPid(g.pot.id); setCat(g.category) }
  }
  const words = (v) => {
    setQuick(v)
    const r = readLine(m, v)
    if (r.amount) setAmt(withCommas(String(r.amount)))
    if (r.title) { setWhat(r.title); const h = recall(m, r.title); if (h?.walletId && m.wallet(h.walletId)) setWid(h.walletId) }
    if (!pot && r.pot) { setPid(r.pot.id); setCat(r.category) }
    if (r.usd) { const d = m.wallets.find((x) => x.currency === 'USD'); if (d) setWid(d.id) }
  }
  const early = w && date < localDay(w.openedAt)
  const save = () => {
    const a = numberOf(amt)
    if (!(a > 0)) return say('Add an amount first')
    if (!w) return say('Add a wallet first')
    const base = r2(a * f.rates[w.currency])
    if (mode === 'out') {
      const nc = cat === NEW ? ncat.trim() : ''
      if (cat === NEW && !nc) return say('Name the category first')
      M.spend({ title: what.trim(), amount: a, base, wallet: w, pot: p, category: nc || cat, newCategory: !!nc, oneOff: once && p.kind === 'other', date, toStock })
    } else M.earn({ title: what.trim(), amount: a, base, wallet: w, date, fill: fillPots && !w.saves })
    onClose()
  }
  const walletPick = (label, list = m.wallets) => <Select label={label} value={w?.id || ''} onChange={setWid} list={(list.includes(w) || !w ? list : [w, ...list]).map((x) => [x.id, x.name + (x.currency === f.main ? '' : `, ${x.currency}`)])} />
  const datePick = <F label="Date"><DateBox value={date} max={today()} onChange={(v) => setDate(v || today())} /></F>
  const amount1 = <F label={`Amount, ${w?.currency || f.main}`}><NumInput className="big n" value={amt} onChange={setAmt} placeholder={mode === 'out' && known ? inWallet(known.base) : '0'} /></F>
  return (
    <Panel title={{ out: 'Money out', in: 'Money in', move: 'Move money' }[mode]} onClose={onClose}>
      <Seg value={mode} onChange={setMode} label="Kind" options={[['out', 'Money out'], ['in', 'Money in'], ['move', 'Move']]} />
      {mode === 'out' && (
        <>
          {!pot && <>
            {m.supplies && <div className="bs" data-tip="scan"><Btn kind="o" icon="cam" onClick={() => M.openSheet('receipt')}>Scan receipt</Btn><Btn kind="o" icon="paste" onClick={() => M.open('paste')}>Paste a text</Btn></div>}
            <F label="Quick entry" tip="quick"><input value={quick} onChange={(e) => words(e.target.value)} placeholder={spend[0] ? `${spend[0].v} ${spend[0].x || 50}`.toLowerCase() : 'fuel 200'} autoComplete="off" /></F>
            <Suggest options={spend.map((x) => ({ v: x.x ? `${x.v} ${x.x}` : x.v }))} value={quick} quiet={/\d/.test(quick)} onPick={(x) => words(x.v)} />
          </>}
          <div className="g2">{amount1}<F label="What for"><input value={what} onChange={(e) => name(e.target.value)} placeholder={example(spend)} autoComplete="off" maxLength={80} /></F></div>
          {(pot || what) && <Suggest options={spend} value={what} quiet={!!known} onPick={(x) => { name(x.v); if (x.habit) setAmt(inWallet(x.habit.base)) }} />}
          <div className="g2">{walletPick('Paid from', m.payFrom)}<Select label="Pot" value={p?.id || ''} onChange={(v) => { setPid(v); setCat('') }} list={m.pots.map((x) => [x.id, x.name])} /></div>
          <div className="g2"><Select label="Category" value={cat} onChange={setCat} list={catList(p, 'None')} />{datePick}</div>
          {cat === NEW && <NewCategory pot={p} words={what} value={ncat} onChange={setNcat} />}
          {p?.kind === 'supplies' && <Check on={toStock} onChange={setStock}>Add it to stock</Check>}
          {p?.kind === 'other' && <Check on={once} onChange={setOnce}>One-off</Check>}
        </>
      )}
      {mode === 'in' && (
        <>
          <div className="g2">{amount1}<F label="What is it"><input value={what} onChange={(e) => setWhat(e.target.value)} placeholder={example(income)} autoComplete="off" maxLength={80} /></F></div>
          <Suggest options={income.map((x) => ({ ...x, x: x.habit ? inWallet(x.habit.base) : '' }))} value={what} onPick={(x) => { setWhat(x.v); if (x.habit) { if (!numberOf(amt)) setAmt(inWallet(x.habit.base)); if (m.wallet(x.habit.walletId)) setWid(x.habit.walletId) } }} />
          <div className="g2">{walletPick('Wallet')}{datePick}</div>
          {!w?.saves && m.pots.some((x) => x.kind !== 'other' && x.plan > 0) && <Check on={fillPots} onChange={setFill}>Fill pots with monthly amounts</Check>}
        </>
      )}
      {mode !== 'move' && early && <p>That is before you added {w.name}, so its balance stays the same.</p>}
      {mode === 'move'
        ? <><div style={{ height: 8 }} /><Seg small value={bt} onChange={setBt} label="Between" options={[['pots', 'Pots'], ['wallets', 'Wallets'], ['across', M.account === 'personal' ? 'To Household' : 'To Personal']]} />{bt === 'pots' ? <MovePots from={fromPot} to={toPot} amount={amount} onClose={onClose} /> : bt === 'across' ? <MoveAcross from={wallet} pot={fromPot} onClose={onClose} /> : <MoveWallets from={wallet} onClose={onClose} />}</>
        : <div className="bs" style={{ marginTop: 20 }}><Btn onClick={save}>Save</Btn></div>}
    </Panel>
  )
}

function MovePots({ from, to, amount, onClose }) {
  const { m, f, say, act, store } = useMoney()
  const other = m.other?.id
  const [amt, setAmt] = useState(amount ? str(f.toMain(amount)) : ''), [a, setA] = useState(from || (to === other ? m.pots[0].id : other) || m.pots[0]?.id), [b, setB] = useState(to || m.pots.find((p) => p.id !== (from || other))?.id || '')
  const list = m.pots.map((p) => [p.id, `${p.name}, ${f.money(p.balance)}`])
  const save = () => {
    const v = numberOf(amt), base = r2(f.toBase(v)), src = m.pot(a)
    if (!(v > 0)) return say('Add an amount first')
    if (a === b) return say('Pick two different pots')
    const free = src.kind === 'save' ? src.aside : src.balance
    if (base > free + 0.01) return say(src.held?.length ? `Only ${f.money(Math.max(0, free))} is set aside. The rest is in ${src.held.map((w) => w.name).join(' and ')}` : `Only ${f.money(free)} there`)
    act(() => store.update('entries', (l) => [newEntry({ kind: 'move', amount: base, base, potId: a, toPotId: b }), ...l]), `Moved ${f.money(base)}`)
    onClose()
  }
  if (m.pots.length < 2) return <p>Add another pot first.</p>
  return (
    <>
      <F label={`Amount, ${f.main}`}><NumInput className="big n" value={amt} onChange={setAmt} /></F>
      <Select label="From" value={a} onChange={setA} list={list} /><Select label="To" value={b} onChange={setB} list={list} />
      <div className="bs" style={{ marginTop: 20 }}><Btn onClick={save}>Move it</Btn></div>
    </>
  )
}

function MoveWallets({ from, onClose }) {
  const { m, f, say, act, store } = useMoney(), W = m.wallets
  const [a, setA] = useState(from || W[0]?.id), [b, setB] = useState(W.find((w) => w.id !== (from || W[0]?.id))?.id)
  const [sent, setSent] = useState(''), [got, setGot] = useState(''), [useAside, setUseAside] = useState(true)
  const x = m.wallet(a), y = m.wallet(b), into = !x?.saves && y?.saves ? m.pot(y.saves) : null
  if (W.length < 2 || !x || !y) return <p>Add another wallet first.</p>
  const rate = f.rates[x.currency] / f.rates[y.currency], s = numberOf(sent), g = numberOf(got)
  const change = (v) => { setSent(v); setGot(str(numberOf(v) * rate)) }
  const swap = (na, nb) => { setA(na); setB(nb); const p = m.wallet(na), q = m.wallet(nb); if (s && p && q) setGot(str((s * f.rates[p.currency]) / f.rates[q.currency])) }
  const cost = r2((s * rate - g) * f.rates[y.currency]), list = W.map((w) => [w.id, `${w.name}, ${f.of(w.balance, w.currency)}`])
  const save = () => {
    if (a === b) return say('Pick two different wallets')
    if (!s || !g) return say('Add both amounts first')
    if (s > x.balance + 0.004) return say(`Only ${f.of(x.balance, x.currency)} there`)
    // Money already set aside for savings is used first, so it isn't counted twice
    const worth = r2(s * f.rates[x.currency]), from = into && useAside ? r2(Math.min(into.aside, worth)) : 0
    act(() => store.update('entries', (l) => [newEntry({ kind: 'swap', amount: s, currency: x.currency, base: worth, walletId: a, toWalletId: b, toAmount: g }), ...(from > 0 ? [newEntry({ kind: 'move', amount: from, base: from, potId: into.id, toPotId: m.other?.id || null })] : []), ...l]), `${f.of(g, y.currency)} landed in ${y.name}`)
    onClose()
  }
  return (
    <>
      <Select label="From" value={a} onChange={(v) => swap(v, b)} list={list} /><Select label="To" value={b} onChange={(v) => swap(a, v)} list={list} />
      <div className="g2"><F label={`Sent, ${x.currency}`}><NumInput className="big n" value={sent} onChange={change} /></F><F label={`Received, ${y.currency}`}><NumInput className="big n" value={got} onChange={setGot} /></F></div>
      {s > 0 && g > 0 && x.currency !== y.currency && <p>Rate {plain(r2(rate >= 1 ? g / s : s / g))}.{Math.abs(cost) >= 0.01 && (cost > 0 ? <> Cost <span className="neg">{f.main} {plain(f.toMain(cost))}</span>.</> : ` Gain ${f.main} ${plain(f.toMain(-cost))}.`)}</p>}
      {into?.aside > 0.004 && m.other && <Check on={useAside} onChange={setUseAside}><span>Use the <Amt>{f.money(into.aside)}</Amt> set aside in {into.name}</span></Check>}
      <div className="bs" style={{ marginTop: 20 }}><Btn onClick={save}>Move it</Btn></div>
    </>
  )
}

/* ---------- one payment ---------- */
// To this person's other account: it leaves a wallet here and lands in one there
function MoveAcross({ from, pot, onClose }) {
  const { m, f, say, store, account, moveAcross, switchTo } = useMoney(), there = account === 'personal' ? 'Household' : 'Personal'
  const [list, setList] = useState(null), [a, setA] = useState(from || m.payFrom[0]?.id), [b, setB] = useState(''), [pid, setPid] = useState(pot || m.other?.id || ''), [sent, setSent] = useState(''), [got, setGot] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let live = true; store.walletsAcross().then((l) => { if (live) { setList(l); setB(l[0]?.id || '') } }, () => live && setList('offline')); return () => { live = false } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!m.payFrom.length) return <p>Add a wallet first.</p>
  if (list === 'offline') return <p>Connect to the internet to move money to {there}.</p>
  if (!list) return <p>One moment.</p>
  if (!list.length) return <><p>Add a wallet in {there} first, so the money has somewhere to land.</p><div className="bs"><Btn onClick={() => { onClose(); switchTo(there.toLowerCase()) }}>Open {there}</Btn></div></>
  const x = m.wallet(a), y = list.find((w) => w.id === b) || list[0], same = x.currency === y.currency, worth = (s, w = y, v = x) => str((numberOf(s) * f.rates[v.currency]) / f.rates[w.currency])
  const save = async () => {
    const s = numberOf(sent), g = same ? s : numberOf(got)
    if (!s || !g) return say('Add an amount first')
    if (s > x.balance + 0.004) return say(`Only ${f.of(x.balance, x.currency)} there`)
    setBusy(true)
    if (await moveAcross({ amount: s, base: r2(s * f.rates[x.currency]), wallet: x, pot: m.pot(pid), to: y, got: g })) onClose(); else setBusy(false)
  }
  return (
    <>
      <div className={same ? '' : 'g2'}><F label={`Amount, ${x.currency}`}><NumInput className="big n" value={sent} onChange={(v) => { setSent(v); setGot(worth(v)) }} /></F>{!same && <F label={`Received, ${y.currency}`}><NumInput className="big n" value={got} onChange={setGot} /></F>}</div>
      <div className="g2"><Select label="From" value={a} onChange={(v) => { setA(v); setGot(worth(sent, y, m.wallet(v))) }} list={m.payFrom.map((w) => [w.id, `${w.name}, ${f.of(w.balance, w.currency)}`])} /><Select label="Out of pot" value={pid} onChange={setPid} list={m.pots.filter((p) => p.kind !== 'supplies').map((p) => [p.id, p.name])} /></div>
      <Select label={`Into, in ${there}`} value={y.id} onChange={(v) => { setB(v); setGot(worth(sent, list.find((w) => w.id === v))) }} list={list.map((w) => [w.id, w.name + (w.currency === f.main ? '' : `, ${w.currency}`)])} />
      <div className="bs" style={{ marginTop: 20 }}><Btn onClick={save} disabled={busy}>{busy ? 'Moving' : 'Move it'}</Btn></div>
    </>
  )
}

function TxSheet({ id, onClose }) {
  const M = useMoney(), { m, f, people, me, say, openPot, store } = M, t = m.tx.find((x) => x.id === id)
  const [amt, setAmt] = useState(str(t?.amount)), [date, setDate] = useState(t?.date), [pid, setPid] = useState(t?.potId || ''), [cat, setCat] = useState(t?.category || ''), [ncat, setNcat] = useState(''), [once, setOnce] = useState(!!t?.oneOff), [title, setTitle] = useState(t?.title || '')
  if (!t) return null
  const p = m.pot(pid), w = m.wallet(t.walletId), who = !t.by || t.by === me ? 'You' : people.find((x) => x.user_id === t.by)?.name || 'Someone', shop = t.src === 'shop'
  const save = () => {
    const nc = cat === NEW ? ncat.trim() : '', a = numberOf(amt)
    if (cat === NEW && !nc) return say('Name the category first')
    if (!shop && !(a > 0)) return say('Add an amount first')
    M.editTx(t, { title: title.trim() || t.title, potId: pid, category: nc || cat, newCategory: !!nc, oneOff: once, ...(shop ? {} : { amount: a, date }) })
    onClose()
  }
  return (
    <Panel title={t.title || (t.in ? 'Money in' : 'Payment')} onClose={onClose}>
      <div className="rows"><div className="r"><span className="g"><b>{dayLabel(t.date, m.now)}</b><em>{isImported(t.ref) ? `From ${store.profile?.imports?.find((x) => x.id === importOf(t.ref))?.name || 'a file you imported'}` : `${who} ${t.in ? 'received it' : 'paid'}${w ? `, ${w.name}` : ''}${t.store ? `, ${t.store}` : ''}`}</em></span><span className="a n"><Amt>{f.money(t.base)}</Amt>{t.currency !== f.main && <em><Amt>{f.of(t.amount, t.currency)}</Amt></em>}</span></div></div>
      {!shop && <><F label="Name"><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoComplete="off" /></F>
        <div className="g2"><F label={`Amount, ${t.currency}`}><NumInput value={amt} onChange={setAmt} /></F><F label="Date"><DateBox value={date} max={today()} onChange={(v) => setDate(v || t.date)} /></F></div></>}
      {!t.in && <><Select label="Pot" value={pid} onChange={(v) => { setPid(v); setCat('') }} list={m.pots.map((x) => [x.id, x.name])} /><Select label="Category" value={cat} onChange={setCat} list={catList(p, 'Not sorted')} />
        {cat === NEW && <NewCategory pot={p} words={title} value={ncat} onChange={setNcat} />}
        {!shop && <Check on={once} onChange={setOnce}>One-off</Check>}</>}
      <div className="bs"><Btn onClick={save}>Save</Btn><Btn kind="o" onClick={() => { M.deleteTx(t); onClose() }}>Delete</Btn></div>
      {shop && m.supplies && <p>Bought for {m.supplies.name}. <button type="button" className="lnk" style={{ minHeight: 0 }} onClick={() => { onClose(); openPot(m.supplies.id, 'transactions') }}>See it there</button></p>}
    </Panel>
  )
}

/* ---------- bills ---------- */
const REPEATS = { month: 'Monthly', year: 'Yearly', once: 'Once' }
function BillSheet({ id, onClose }) {
  const { m, f, open, payBill, usualWallet } = useMoney(), b = m.bills.find((x) => x.id === id)
  const [wid, setWid] = useState(() => (b ? usualWallet(b)?.id : ''))
  if (!b) return null
  const p = m.pot(b.potId)
  return (
    <Panel title={b.name} onClose={onClose}>
      <div className="rows">
        <div className="r"><Ic k="cal" /><span className="g"><b>{b.n < 0 ? `Was due ${dayLabel(b.due, m.now)}` : dayLabel(b.due, m.now)}</b><em>{REPEATS[b.repeats]}, reminds {many(m.remindDays, 'day')} before</em></span><span className="a n">{b.amount ? <Amt>{f.money(b.amount)}</Amt> : ''}</span></div>
        {p && <div className="r"><Ic k={potIcon(p)} /><span className="g"><b>{p.name}</b><em className={b.short ? 'neg' : ''}>{b.short ? <><Amt>{f.money(b.short)}</Amt> short</> : b.amount ? 'Covered' : 'Free'}</em></span><span className="a n"><Amt>{f.money(p.balance)}</Amt></span></div>}
      </div>
      {b.amount > 0 && m.payFrom.length > 1 && <Select label="Pay from" value={wid} onChange={setWid} list={m.payFrom.map((w) => [w.id, `${w.name}, ${f.of(w.balance, w.currency)}`])} />}
      <div className="bs">
        {b.short > 0 && <Btn kind="y" onClick={() => open('money', { mode: 'move', toPot: b.potId, amount: b.short })}>Top up</Btn>}
        <Btn kind={b.short > 0 ? 'o' : ''} onClick={() => { payBill(b, wid); onClose() }}>{b.amount ? 'Mark paid' : 'Done'}</Btn>
        <Btn kind="o" onClick={() => open('billForm', { id: b.id })}>Edit</Btn>
      </div>
    </Panel>
  )
}

function BillForm({ id, pot, due, onClose }) {
  const { m, f, say, act, store, setJump, tab } = useMoney(), b = m.bills.find((x) => x.id === id)
  const [name, setName] = useState(b?.name || ''), [amt, setAmt] = useState(b ? str(f.toMain(b.amount)) : ''), [date, setDate] = useState(b?.due || due || plusDays(m.now, 7)), [pid, setPid] = useState(b?.potId || pot || m.other?.id || ''), [rep, setRep] = useState(b?.repeats || 'month')
  const p = m.pot(pid), ideas = billIdeas(m, b || pot ? p : null).map((x) => ({ ...x, x: x.habit ? str(f.toMain(x.habit.base)) : '' })), known = recall(m, name)
  const type = (v) => { setName(v); if (b || pot) return; const h = recall(m, v), g = h ? { pot: m.pot(h.potId) } : guess(m, v); if (g?.pot) setPid(g.pot.id) }
  const save = () => {
    const n = name.trim()
    if (!n) return say('Add a name first')
    if (!date) return say('Pick a date first')
    const g = guess(m, n), category = b && b.potId === pid ? b.category : g?.pot.id === pid ? g.category : ''
    // Saving a dollar amount and reading it back must not nudge the cedi figure
    const amount = b && amt === str(f.toMain(b.amount)) ? b.amount : r2(f.toBase(numberOf(amt)))
    const row = { name: n, amount, potId: pid, category, due: date, day: b && b.due === date ? b.day : at(date).getDate(), repeats: rep }
    act(() => store.update('bills', (l) => (b ? l.map((x) => (x.id === b.id ? { ...x, ...row } : x)) : [...l, { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, ...row }])), b ? 'Saved' : `Added for ${dayLabel(date, m.now)}`)
    if (tab === 'up') setJump(date)
    onClose()
  }
  return (
    <Panel title={b ? 'Edit bill' : 'New bill'} onClose={onClose}>
      <F label="Name" first><input value={name} onChange={(e) => type(e.target.value)} placeholder={example(ideas)} autoComplete="off" maxLength={80} /></F>
      <Suggest options={ideas} value={name} onPick={(x) => { type(x.v); if (x.habit) setAmt(str(f.toMain(x.habit.base))) }} />
      <div className="g2">
        <F label={`Amount, ${f.main}`}><NumInput value={amt} onChange={setAmt} placeholder={known ? str(f.toMain(known.base)) : '0'} /></F>
        <F label="Due"><DateBox value={date} onChange={setDate} /></F>
        <Select label="Pot" value={pid} onChange={setPid} list={m.pots.map((x) => [x.id, x.name])} />
        <Select label="Repeats" value={rep} onChange={setRep} list={Object.entries(REPEATS)} />
      </div>
      <div className="bs"><Btn onClick={save}>Save</Btn>{b && <Btn kind="o" onClick={() => { act(() => store.update('bills', (l) => l.filter((x) => x.id !== b.id)), 'Deleted'); onClose() }}>Delete</Btn>}</div>
    </Panel>
  )
}

/* ---------- wallets ---------- */
function WalletSheet({ id, onClose }) {
  const { m, f, open, pickCurrency, inbox, store, act, now } = useMoney(), w = m.wallet(id), [cur, setCur] = useState(w?.currency)
  if (!w) return null
  const check = balanceCheck({ m, wallet: w, sources: inbox.sources, items: inbox.items, entries: store.entries })
  // Count again from the moment the bank said it; anything logged after that still counts
  const match = () => act(() => store.update('wallets', (x) => x.map((y) => (y.id === id ? { ...y, opening: check.said, openedAt: new Date(Date.parse(check.at) + 1000).toISOString() } : y))), `${w.name} matches ${check.label}`)
  const l = m.tx.filter((t) => t.walletId === id).slice(0, 4), v = (w.balance * f.rates[w.currency]) / f.rates[cur], text = f.hide ? HIDDEN : `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return (
    <Panel title={w.name} onClose={onClose}>
      <div className="lr" style={{ alignItems: 'center' }}><Roll k={`view${id}`} className="n" style={{ fontSize: 40, fontWeight: 300, letterSpacing: '-.04em' }}>{text}</Roll><CurPill c={cur} onClick={() => pickCurrency(cur, setCur)} /></div>
      {check?.off && <div className="box" style={{ marginTop: 14 }}><span className="m">{check.label} said</span><div className="lr" style={{ alignItems: 'center', marginTop: 8 }}><span><b className="n" style={{ fontWeight: 500 }}><Amt>{f.of(check.said, w.currency)}</Amt></b>{localDay(check.at) === now ? ' today' : ` on ${dayLabel(localDay(check.at), now)}`}</span><Btn kind="s o" onClick={match}>Use it</Btn></div></div>}
      {l.length > 0 && <div className="rows" style={{ marginTop: 14 }}>{l.map((t) => <TxRow key={t.id} t={t} />)}</div>}
      <div className="bs">{w.saves && <Btn onClick={() => open('walletForm', { id, value: true })}>Update value</Btn>}<Btn kind={w.saves ? 'o' : ''} onClick={() => open('money', { mode: 'move', between: 'wallets', wallet: id })}>Move money</Btn>{!w.saves && <Btn kind="o" onClick={() => open('walletForm', { id })}>Edit</Btn>}</div>
    </Panel>
  )
}

function WalletForm({ id, saving = false, value, onClose }) {
  const { m, say, act, store, pickCurrency, removeWallet, markSavings } = useMoney(), w = m.wallet(id), saves = m.pots.filter((p) => p.kind === 'save')
  const [kind, setKind] = useState(saving ? SAVING_KINDS[0] : 'Bank'), [name, setName] = useState(w?.name || ''), [cur, setCur] = useState(w?.currency || BASE), [bal, setBal] = useState(w ? str(Math.abs(w.balance)) || '0' : '')
  const [keep, setKeep] = useState(w ? !!w.saves : !!saving), [into, setInto] = useState(w?.saves || (typeof saving === 'string' ? saving : saves[0]?.id) || '')
  const own = w || kind === 'Bank' || kind === 'Other', have = m.wallets.map((x) => x.name), ideas = w ? [] : walletIdeas(kind, cur, have)
  const pick = (v) => { setKind(v); setCur(DOLLAR_WALLET.test(v) ? 'USD' : BASE); setKeep(SAVING_KINDS.includes(v) || (saving && !WALLET_KINDS.includes(v))) }
  const save = () => {
    const n = own ? name.trim() : uniqueName(kind, have), v = r2(numberOf(bal))
    if (!n) return say('Add a name first')
    if (!w) act(() => { const x = newWallet({ name: n, currency: cur, opening: v, sort: Math.max(0, ...m.wallets.map((y) => y.sort + 1)) }); store.update('wallets', (l) => [...l, x]); markSavings(x.id, keep, into) }, `${n} added`)
    // A corrected balance starts the count again from now; what was logged before stays as history
    else act(() => { const same = cur === w.currency && v === r2(Math.abs(w.balance)); store.update('wallets', (l) => l.map((x) => (x.id !== w.id ? x : { ...x, name: n, ...(same ? {} : { currency: cur, opening: v, openedAt: new Date().toISOString() }) }))); markSavings(w.id, keep, into) }, 'Saved')
    onClose()
  }
  const kinds = saving ? [...SAVING_KINDS, 'Other'] : [...WALLET_KINDS.slice(0, -1), ...SAVING_KINDS, 'Other']
  return (
    <Panel title={w ? w.name : saving ? 'New savings' : 'New wallet'} onClose={onClose}>
      {!w && <Select first label={saving ? 'Where it is' : 'Wallet'} value={kind} onChange={pick} list={kinds.map((n) => [n, n])} />}
      {own && <><F label="Name" first={!!w}><input value={name} onChange={(e) => { setName(e.target.value); if (!w && SAVING_WALLET.test(e.target.value)) setKeep(true) }} placeholder={example(ideas, 'Name')} autoComplete="off" maxLength={40} /></F><Suggest options={ideas} value={name} onPick={(x) => setName(x.v)} /></>}
      <div className="f"><span className="m">{value ? 'Worth now' : 'Balance'}</span><span className="in2"><CurPill c={cur} onClick={() => pickCurrency(cur, setCur)} /><NumInput value={bal} onChange={setBal} aria-label={value ? 'Worth now' : 'Balance'} autoFocus={!!value} /></span></div>
      <Check on={keep} onChange={setKeep}>Savings or investment</Check>
      {keep && saves.length > 1 && <Select label="Pot" value={into} onChange={setInto} list={saves.map((p) => [p.id, p.name])} />}
      <div className="bs"><Btn onClick={save}>{w ? 'Save' : 'Add'}</Btn>{w && m.wallets.length > 1 && <Btn kind="o" onClick={() => { removeWallet(w); onClose() }}>Remove</Btn>}</div>
    </Panel>
  )
}

/* ---------- pots ---------- */
const TYPES = [['due', 'Bills'], ['plain', 'Spending'], ['save', 'Savings']]
const typed = (type) => (type === 'save' ? { kind: 'save', type: 'plain' } : { kind: 'own', type })
function NewPotSheet({ type: start = 'plain', onClose }) {
  const { m, f, say, act, store, account, householdId, setGoal } = useMoney()
  const [name, setName] = useState(''), [plan, setPlan] = useState(''), [goal, setGoalText] = useState(''), [type, setType] = useState(start), ideas = potIdeas(account, m.pots.map((p) => p.name), type === 'save')
  const save = () => {
    const n = name.trim()
    if (!n) return say('Add a name first')
    const p = newPot('own', householdId, { name: n, ...typed(type), plan: r2(f.toBase(numberOf(plan))), sort: Math.max(50, ...m.pots.map((x) => x.sort + 1)) })
    act(() => { store.update('pots', (l) => [...l, p]); if (type === 'save' && numberOf(goal)) setGoal(p.id, r2(f.toBase(numberOf(goal)))) }, `${n} added`)
    onClose()
  }
  return (
    <Panel title="New pot" onClose={onClose}>
      <div className="f" style={{ marginTop: 0 }}><span className="m">Type</span><Seg small value={type} onChange={setType} options={TYPES} label="Type" /></div>
      <F label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder={example(ideas, 'Name')} autoComplete="off" maxLength={24} /></F>
      <Suggest options={ideas} value={name} onPick={(x) => setName(x.v)} />
      <div className={type === 'save' ? 'g2' : ''}><F label={`Each month, ${f.main}`}><NumInput value={plan} onChange={setPlan} /></F>{type === 'save' && <F label={`Goal, ${f.main}`}><NumInput value={goal} onChange={setGoalText} /></F>}</div>
      <div className="bs"><Btn onClick={save}>Add</Btn></div>
    </Panel>
  )
}

function TuneSheet({ id, onClose }) {
  const M = useMoney(), { m, f, say } = M, p = m.pot(id)
  const [name, setName] = useState(p?.name || ''), [plan, setPlan] = useState(p ? str(f.toMain(p.plan)) : ''), [goal, setGoalText] = useState(p?.goal ? str(f.toMain(p.goal)) : ''), [type, setType] = useState(p?.kind === 'save' ? 'save' : p?.type), [cats, setCats] = useState(potCats(p)), [add, setAdd] = useState(''), [into, setInto] = useState('')
  if (!p) return null
  const sup = p.kind === 'supplies', ideas = catIdeas({ ...p, categories: cats }), ready = p.id.endsWith(':save'), swaps = p.kind === 'own' || p.kind === 'save'
  const more = (v) => { const n = v.trim(); if (n && !cats.some((c) => c.toLowerCase() === n.toLowerCase())) setCats([...cats, n]); setAdd('') }
  // Reading a figure back in another currency must not nudge the one that is saved
  const kept = (text, was) => (text === str(f.toMain(was || 0)) ? was || 0 : r2(f.toBase(numberOf(text))))
  const save = () => {
    if (!name.trim()) return say('Add a name first')
    M.tunePot(p, { name: name.trim(), plan: kept(plan, p.plan), categories: cats, ...(swaps ? typed(type) : { type }), ...(type === 'save' ? { goal: kept(goal, p.goal) } : {}) }, into)
    onClose()
  }
  return (
    <Panel title={`Customise ${p.name}`} onClose={onClose}>
      <F label="Name" first><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={24} /></F>
      <div className={type === 'save' ? 'g2' : ''}><F label={`Each month, ${f.main}`}><NumInput value={plan} onChange={setPlan} /></F>{type === 'save' && <F label={`Goal, ${f.main}`}><NumInput value={goal} onChange={setGoalText} /></F>}</div>
      {!sup && <>
        {!ready && <div className="f"><span className="m">Type</span><Seg small value={type} onChange={setType} options={swaps ? TYPES : TYPES.slice(0, 2)} label="Type" /></div>}
        <div className="f"><span className="m">Categories</span><div className="chips">{cats.length ? cats.map((c) => <Chip key={c} on onClick={() => setCats(cats.filter((x) => x !== c))} aria-label={`Remove ${c}`}>{c} ×</Chip>) : <span style={{ fontSize: 14 }}>None yet</span>}</div></div>
        <form className="new" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); more(add) }}><input value={add} onChange={(e) => setAdd(e.target.value)} placeholder={example(ideas, 'Add a category')} aria-label="Add a category" autoComplete="off" maxLength={24} /><button className="btn" aria-label="Add"><Ic k="plus" s={18} /></button></form>
        <Suggest options={ideas} value={add} onPick={(x) => more(x.v)} />
        {p.kind !== 'other' && <F label="Merge into"><select value={into} onChange={(e) => setInto(e.target.value)}><Opts list={[['', 'None'], ...m.pots.filter((x) => x.id !== id && x.kind !== 'supplies').map((x) => [x.id, x.name])]} /></select></F>}
      </>}
      <div className="bs"><Btn onClick={save}>{into ? 'Merge' : 'Save'}</Btn></div>
    </Panel>
  )
}

/* ---------- butler names ---------- */
function NamesSheet({ onClose }) {
  const { m, named, nameButlers, account } = useMoney(), [x, setX] = useState(named)
  const field = (k, label, first) => <F key={k} label={label} first={first}><input value={x[k] || ''} onChange={(e) => setX({ ...x, [k]: e.target.value })} placeholder="Butler" autoComplete="off" autoCapitalize="words" maxLength={16} enterKeyHint="done" /></F>
  return (
    <Panel title="Butler names" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); nameButlers(x); onClose() }}>
        {field('main', 'Main butler', true)}
        {m.pots.map((p) => field(p.id, p.name))}
        {account === 'household' && <p>Everyone in your household sees these names.</p>}
        <div className="bs"><button className="btn"><Tx>Save</Tx></button></div>
      </form>
    </Panel>
  )
}
// A name that keeps coming up with no category: pick one and it goes on all of them
function SortSheet({ pot, title, onClose }) {
  const { m, say, sortName } = useMoney(), p = m.pot(pot), ideas = catIdeas(p, title), has = p && potCats(p).length > 0
  const [cat, setCat] = useState(has ? '' : NEW), [ncat, setNcat] = useState('')
  if (!p) return null
  const n = m.tx.filter((t) => !t.in && t.potId === p.id && !t.category && t.title.toLowerCase() === title.toLowerCase()).length
  const save = () => {
    const c = (cat === NEW ? ncat : cat).trim()
    if (!c) return say('Pick a category first')
    sortName({ title, pot: p, category: c, newCategory: cat === NEW }); onClose()
  }
  return (
    <Panel title={`Sort ${title}`} onClose={onClose}>
      {has && <Select label="Category" value={cat} onChange={setCat} list={catList(p, 'Pick one')} first />}
      {cat === NEW && <><F label="New category" first={!has}><input value={ncat} onChange={(e) => setNcat(e.target.value)} maxLength={24} autoComplete="off" autoFocus placeholder={example(ideas)} /></F><Suggest options={ideas} value={ncat} onPick={(x) => setNcat(x.v)} /></>}
      <p>It goes on all {n} of them, and on the next ones you add.</p>
      <div className="bs"><Btn onClick={save}>Save</Btn></div>
    </Panel>
  )
}

/* ---------- feedback ---------- */
const DRAFT = 'pb-feedback', HINTS = { Idea: 'I wish it could', Problem: 'What happened, and what you expected', Other: 'Anything at all' }
function FeedbackSheet({ onClose }) {
  const { say, email } = useMoney(), [type, setType] = useState('Idea'), [text, setText] = useState(() => { try { return localStorage.getItem(DRAFT) || '' } catch { return '' } }), [reply, setReply] = useState(true), [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  // Kept until it is really sent, so a dropped connection never loses it
  const write = (v) => { setText(v); setMsg(''); try { localStorage.setItem(DRAFT, v) } catch { /* ignore */ } }
  const send = async () => {
    if (!text.trim()) return setMsg('Write something first.')
    setBusy(true); setMsg('')
    try { await sendFeedback({ type, message: text, reply }); try { localStorage.removeItem(DRAFT) } catch { /* ignore */ } say('Sent. Thank you'); onClose() } catch (e) { setMsg(e.message); setBusy(false) }
  }
  return (
    <Panel title="Send feedback" onClose={onClose}>
      <Seg value={type} onChange={setType} label="Kind" options={[['Idea', 'Idea'], ['Problem', 'Problem'], ['Other', 'Other']]} />
      <F label="Message"><textarea rows={5} value={text} onChange={(e) => write(e.target.value)} placeholder={HINTS[type]} maxLength={3000} /></F>
      <Check on={reply} onChange={setReply}><span>Include my name and email, so you can reply</span></Check>
      <p>{reply ? `We see your message, your name, ${email || 'your email'} and the kind of phone you use.` : 'We see your message and the kind of phone you use, not who sent it.'} Nothing about your money is sent.</p>
      {msg && <p className="neg" role="alert">{msg}</p>}
      <div className="bs"><Btn onClick={send} disabled={busy}>{busy ? 'Sending' : 'Send'}</Btn></div>
    </Panel>
  )
}

/* ---------- currency ---------- */
export function CurrencySheet({ value, used = [], onPick, onClose }) {
  const [q, setQ] = useState(''), w = q.trim().toLowerCase()
  const top = [...new Set([value, ...used, 'GHS', 'USD'])], all = Object.keys(CURRENCIES).sort((a, b) => curName(a).localeCompare(curName(b)))
  const l = w ? all.filter((c) => `${c} ${curName(c)}`.toLowerCase().includes(w)) : [...top, ...all.filter((c) => !top.includes(c))]
  return (
    <Panel title="Currency" onClose={onClose}>
      <input className="id-cq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search currencies" autoComplete="off" />
      <div className="id-cl">{l.map((c) => <button type="button" key={c} className="cy" aria-pressed={c === value} onClick={() => { onPick(c); onClose() }}><Flag c={c} w={27} /><span className="g">{curName(c)}</span><span className="m">{c}</span>{c === value ? <Ic k="ok" s={18} /> : <i />}</button>)}{!l.length && <p style={{ padding: '14px 0' }}>No matches</p>}</div>
    </Panel>
  )
}

/* ---------- payment texts ---------- */
function ReviewSheet({ id, onClose }) {
  const M = useMoney(), { m, f, say, inbox, account, store } = M, row = inbox.rows.find((r) => r.id === id)
  const [title, setTitle] = useState(row?.title || ''), [wid, setWid] = useState(row?.wallet?.id || ''), [pid, setPid] = useState(row?.pot?.id || m.other?.id || ''), [cat, setCat] = useState(row?.category || ''), [ncat, setNcat] = useState('')
  const [move, setMove] = useState(row?.kind === 'swap'), [tid, setTid] = useState(row?.to?.id || ''), [auto, setAuto] = useState(!!row?.auto)
  if (!row) return null
  const p = m.pot(pid), w = m.wallet(wid), to = m.wallet(tid), income = row.x.kind === 'in', pair = !!row.pair, other = store.otherHousehold(), otherName = account === 'personal' ? 'Household' : 'Personal'
  const wallets = [...(w ? [] : [['', 'Pick a wallet']]), ...m.wallets.map((x) => [x.id, x.name]), ...(row.wallet ? [] : [[NEW, `New: ${row.label || row.fromLabel}`]])]
  const pickWallet = (v) => setWid(v === NEW ? inbox.addWallet(row).id : v)
  // Moves: which side is the wallet this text came from
  const near = income && !pair ? [tid, setTid] : [wid, setWid], far = income && !pair ? [wid, setWid] : [tid, setTid]
  const save = () => {
    const nc = cat === NEW ? ncat.trim() : ''
    if (cat === NEW && !nc) return say('Name the category first')
    if (move) { if (!w || !to) return say('Pick both wallets first'); if (w === to) return say('Pick two different wallets') } else if (!w) return say('Pick a wallet first')
    const out = { ...row, auto, title: title.trim() || row.x.title, wallet: w, to, kind: move ? 'swap' : row.x.kind, received: row.received ?? row.amount, pot: p, category: nc || (cat === NEW ? '' : cat), newCategory: !!nc }
    inbox.confirm([out], move ? `${f.of(row.amount, row.currency)} moved` : income ? `${f.of(row.amount, row.currency)} added to ${w.name}` : `Added to ${p.name}`)
    onClose()
  }
  const flip = (on) => { setMove(on); if (on && income && !pair) { setTid(row.kind === 'swap' ? row.to?.id || '' : wid); setWid(row.kind === 'swap' ? row.wallet?.id || '' : '') } else if (!on && income) setWid(tid || wid) }
  const list = m.wallets.map((x) => [x.id, x.name]), pick = (l) => (l ? list : [['', 'Pick a wallet'], ...list])
  return (
    <Panel title={row.title} onClose={onClose}>
      <div className="n" style={{ fontSize: 32, fontWeight: 300, letterSpacing: '-.03em', lineHeight: 1.15 }}><Amt>{f.of(row.amount, row.currency)}</Amt></div>
      <p>{dayLabel(localDay(row.at), m.now)}{pair ? `, ${row.fromLabel} to ${row.toLabel}` : `, ${row.label || row.fromLabel || row.toLabel}`}{row.x.fee > 0 && !f.hide ? `, with ${f.of(row.x.fee, row.currency)} in charges` : ''}</p>
      {row.twins && <p>Reported twice, by {[...new Set([row.x, ...row.twins].map((x) => inbox.sources.find((s) => s.source === x.source)?.label || 'an app'))].join(' and ')}. It counts once. {!pair && <button type="button" className="lnk" style={{ minHeight: 0 }} onClick={() => { inbox.split(row); onClose() }}>They are two payments</button>}</p>}
      {row.dup && <div className="box" style={{ marginTop: 14 }}>This looks like {row.dup}, which is already here.</div>}
      {move ? <div className="g2"><Select label="From" value={pair ? wid : income ? far[0] : near[0]} onChange={pair ? setWid : income ? far[1] : near[1]} list={pick(w)} /><Select label="To" value={pair ? tid : income ? near[0] : far[0]} onChange={pair ? setTid : income ? near[1] : far[1]} list={pick(to)} /></div>
        : <>
          <F label="Name"><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoComplete="off" /></F>
          {income ? <Select label="Wallet" value={wid} onChange={pickWallet} list={wallets} /> : <><div className="g2"><Select label="Paid from" value={wid} onChange={pickWallet} list={wallets} /><Select label="Pot" value={pid} onChange={(v) => { setPid(v); setCat('') }} list={m.pots.map((x) => [x.id, x.name])} /></div>
            <Select label="Category" value={cat} onChange={setCat} list={catList(p, 'None')} />{cat === NEW && <NewCategory pot={p} words={title} value={ncat} onChange={setNcat} />}</>}
        </>}
      {!pair && <Check on={move} onChange={flip}>I moved this between my own wallets</Check>}
      {!pair && <Check on={auto} onChange={setAuto}>Always confirm this one</Check>}
      {row.x.note && <q className="note">{f.hide ? HIDDEN : row.x.note}</q>}
      <div className="bs">{row.dup ? <><Btn onClick={() => { inbox.skip(row); onClose() }}>Skip</Btn><Btn kind="o" onClick={save}>Add anyway</Btn></> : <><Btn onClick={save}>Confirm</Btn><Btn kind="o" onClick={() => { inbox.skip(row); onClose() }}>Skip</Btn></>}</div>
      {!pair && other && <div className="bs" style={{ marginTop: 8 }}><Btn kind="o" onClick={() => { inbox.moveTo(row, other, otherName); onClose() }}>Put it in {otherName}</Btn></div>}
    </Panel>
  )
}

function PasteSheet({ onClose }) {
  const { inbox, say, go, claude } = useMoney(), [text, setText] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  const save = async () => {
    if (!text.trim()) return setMsg('Paste a text first.')
    setBusy(true); setMsg('')
    try {
      const n = await inbox.paste(text)
      if (n.added) { onClose(); go({ tab: 'review' }); return say(`${many(n.added, 'payment')} to review${n.seen ? `, ${n.seen} already here` : ''}`) }
      setMsg(n.seen ? 'Already here.' : n.balance ? 'That one only says your balance. I noted it.' : n.unknown ? (claude === true ? 'I could not read that one. Is it a payment text?' : 'The app does not know that wording. Turn on AI features in Settings and it can read it.') : 'There is no payment in that text.')
    } catch (e) { setMsg(navigator.onLine === false ? 'Connect to the internet first.' : e.message) }
    setBusy(false)
  }
  return (
    <Panel title="Paste a text" onClose={onClose}>
      <F label="From your bank or mobile money" first><textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Confirmed. GHS30.00 sent to..." /></F>
      <p>You can paste several at once.</p>{msg && <p className="neg" role="status">{msg}</p>}
      <div className="bs"><Btn onClick={save} disabled={busy}>{busy ? 'Reading' : 'Read it'}</Btn></div>
    </Panel>
  )
}

/* ---------- Claude, and leaving ---------- */
function ClaudeSheet({ onClose }) {
  const { claude, answerClaude, say } = useMoney(), [busy, setBusy] = useState(false), on = claude === true
  const answer = async (v) => {
    if (v === claude) return onClose()
    setBusy(true)
    try { await answerClaude(v); onClose(); say(v ? 'AI features are on' : 'AI features are off') } catch { say('Connect to the internet first'); setBusy(false) }
  }
  return (
    <Panel title={on ? 'AI features are on' : 'Turn on AI features?'} onClose={onClose}>
      <p style={{ marginTop: 0 }}>The AI answers in Butler, reads receipts, and reads payment messages the app does not know. A separate company runs it, so we ask you first.</p>
      <div className="rows" style={{ marginTop: 16 }}>
        <div className="r"><Ic k="chat" /><span className="g"><b>What is sent to it</b><em>What you ask, and photos or files you add. Your name, balances, payments, bills, stock and list, so it can answer. Names of things you buy. Payment messages the app cannot read. Names and amounts in a file you import, so it can sort them.</em></span></div>
        <div className="r"><Ic k="lock" /><span className="g"><b>What is never sent</b><em>Your password, your sign in email and your private link.</em></span></div>
        <div className="r"><Ic k="ok" /><span className="g"><b>{on ? 'If you turn it off' : 'If you say no'}</b><em>Everything else still works. You can change this in Settings at any time.</em></span></div>
      </div>
      <p className="fine">The AI is Claude, made by Anthropic.</p>
      <div className="bs">{on ? <><Btn kind="o" onClick={onClose}>Keep it on</Btn><Btn onClick={() => answer(false)} disabled={busy}>Turn off</Btn></> : <><Btn kind="o" onClick={() => answer(false)} disabled={busy}>No thanks</Btn><Btn onClick={() => answer(true)} disabled={busy}>{busy ? 'One moment' : 'Allow'}</Btn></>}</div>
    </Panel>
  )
}

function DeleteAccountSheet({ onClose }) {
  const { email, account, deleteAccount } = useMoney(), [others, setOthers] = useState(null), [word, setWord] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  const ready = word.trim().toLowerCase() === 'delete'
  useEffect(() => { supabase.rpc('list_members').then(({ data }) => setOthers((data || []).filter((x) => !x.is_me)), () => {}) }, [])
  const go = async (e) => {
    e.preventDefault()
    if (!ready) return setMsg('Type the word delete first.')
    setBusy(true); setMsg('')
    try { await deleteAccount() } catch { setBusy(false); setMsg(navigator.onLine === false ? 'Connect to the internet first.' : 'That did not work, and nothing was deleted. Try again.') }
  }
  return (
    <Panel title="Delete your account" onClose={onClose}>
      <p style={{ marginTop: 0 }}>This deletes the account for {email}. It cannot be undone.</p>
      <div className="rows" style={{ marginTop: 16 }}>
        <div className="r"><Ic k="x" /><span className="g"><b>What goes</b><em>Your Personal account, your chats, what Butler remembers from you, your Review and your smart logging link. A household with only you in it goes too.</em></span></div>
        <div className="r"><Ic k="home" /><span className="g"><b>What stays</b><em>{others?.length ? `${others.map((x) => x.name || x.email).slice(0, 2).join(' and ')}${others.length > 2 ? ` and ${others.length - 2} more` : ''} will keep the household and everything logged in it.` : 'A household you share stays with the other people in it, with everything logged there.'}</em></span></div>
        <button type="button" className="r" onClick={() => exportBackup(null, account)}><Ic k="in" /><span className="g"><b>Save a backup first</b><em>A file with everything in this account</em></span><Ic k="next" s={18} /></button>
      </div>
      <form onSubmit={go}>
        <F label="Type delete to confirm"><input value={word} onChange={(e) => { setWord(e.target.value); setMsg('') }} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="delete" enterKeyHint="done" /></F>
        {msg && <p className="neg" role="alert">{msg}</p>}
        <div className="bs"><Btn kind="o" onClick={onClose} disabled={busy}>Cancel</Btn><button type="submit" className="btn end" disabled={busy} aria-disabled={!ready || busy}><Tx>{busy ? 'Deleting' : 'Delete account'}</Tx></button></div>
      </form>
    </Panel>
  )
}

const SHEETS = { import: ImportSheet, sort: SortSheet, feedback: FeedbackSheet, names: NamesSheet, claude: ClaudeSheet, deleteAccount: DeleteAccountSheet, money: MoneySheet, tx: TxSheet, bill: BillSheet, billForm: BillForm, wallet: WalletSheet, walletForm: WalletForm, newWallet: WalletForm, newPot: NewPotSheet, tune: TuneSheet, reviewItem: ReviewSheet, paste: PasteSheet }
export default function MoneySheets({ sheet, onClose }) {
  const S = SHEETS[sheet?.type]
  return S ? <S key={`${sheet.type}${sheet.id || ''}${sheet.n || 0}`} {...sheet} onClose={onClose} /> : null
}
