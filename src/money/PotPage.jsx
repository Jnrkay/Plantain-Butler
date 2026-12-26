// Inside a pot: the same screens House supplies has, for money that comes due or just gets spent
import { useEffect, useMemo, useState } from 'react'
import { M, MONTHS, at, dayLabel, many, potIcon, potNoun, sumOf, unsortedHabit } from '../lib/money'
import { Icon } from '../components/ui'
import { useMoney } from './ctx'
import { Ic, Tic } from './icons'
import { Amt, Btn, Flag, Lnk, None, Opts, Roll, Sec, Tx } from './parts'
import { BillRow } from './rows'

const CAT_ICON = { Rent: 'rent', 'Power and water': 'bills', 'Internet and TV': 'subs', 'House help': 'family', Fuel: 'car', 'Car care': 'car', 'Insurance and papers': 'doc', Rides: 'car', School: 'school', Health: 'health', Church: 'church', 'Family support': 'family', 'Eating out': 'eating', Clothes: 'clothes', Apps: 'subs', Emergency: 'save' }
const UNSORTED = 'Not sorted'
const pad = (n) => String(Math.abs(n)).padStart(2, '0')
export const potTabs = (p) => [['home', 'home', 'Home'], ...(p.type === 'due' ? [['due', 'box', potNoun(p)]] : []), ['spend', 'receipt', 'Spend'], ['insights', 'chart', 'Insights'], ['butler', 'chat', 'Butler']]

function Head({ p }) {
  const { back, open } = useMoney()
  return (
    <div className="ph">
      <button type="button" onClick={back} aria-label="Back to all pots"><span className="av"><Ic k="back" s={18} /></span><Tx>{p.name}</Tx></button>
      <button type="button" className="sq" style={{ marginRight: -17 }} onClick={() => open('tune', { id: p.id })} aria-label="Customise this pot"><Icon name="dots@22" /></button>
    </div>
  )
}
const Title = ({ children, onAdd, label }) => <div className="tr"><h2>{children}</h2><button type="button" className="pl48" onClick={onAdd} aria-label={label}><Icon name="plus@22" /></button></div>
const Figure = ({ children, size, k, tr = '-.038em' }) => <Roll k={k} className="mny n" style={{ fontSize: size, letterSpacing: tr, lineHeight: 1.3 }}>{children}</Roll>
const fit = (...l) => Math.min(...l.map((t) => (t.length <= 6 ? 72 : t.length <= 8 ? 62 : t.length <= 9 ? 54 : t.length <= 11 ? 44 : 34)))
const Stat = ({ label, value, sub }) => <div><span className="l9">{label}</span><b>{value}</b><em>{sub}</em></div>
const byName = (l, k) => Object.entries(l.reduce((o, x) => { const n = k(x) || UNSORTED; o[n] = (o[n] || 0) + x.base; return o }, {})).sort((a, b) => b[1] - a[1])

function Chips({ items, value, onChange }) {
  const c = items.reduce((o, x) => { const k = x.category || UNSORTED; o[k] = (o[k] || 0) + 1; return o }, {})
  return (
    <div className="cr">
      <button type="button" className={value ? '' : 'on'} onClick={() => onChange('')}><Tx>All</Tx><em><Tx>{items.length}</Tx></em></button>
      {Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => <button type="button" key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}><Tx>{k}</Tx><em><Tx>{n}</Tx></em></button>)}
    </div>
  )
}

// What's in the pot (or what left it this month), and the bill that needs it most
export function PotHero({ p }) {
  const { m, f, spent, setSpent } = useMoney(), shown = spent ? p.spent : p.balance
  return (
    <>
      <button type="button" data-tip="left" style={{ paddingTop: 8, display: 'block', width: '100%' }} onClick={() => setSpent(!spent)} aria-label={`${spent ? 'Total spent' : 'Balance'}, ${f.money(shown)}. Tap to switch`}>
        <span className="tag tap"><Tx>{spent ? `Total spent · ${MONTHS[at(m.now).getMonth()]}` : 'Balance'}</Tx><Tic k="flip" s={11} /></span>
        <span className="big1"><span>{f.main}</span><Figure k={`h${p.id}`} size={fit(f.full(p.spent), f.full(p.balance))}>{f.full(shown)}</Figure></span>
      </button>
      {p.alert?.bill && <div className="hotr"><BillRow b={p.alert.bill} /></div>}
    </>
  )
}
export function PotMeter({ p }) {
  const { f, spent, open } = useMoney(), small = spent ? p.balance : p.spent
  return (
    <>
      <div style={{ padding: '16px 0 0' }}>
        <div className="lr"><span className="l10">{spent ? 'Left' : 'Spent'}</span><span className="n" style={{ fontSize: 24, fontWeight: 300, letterSpacing: '-.03em' }}><span className={small < 0 ? 'neg' : ''}><Amt>{f.full(small)}</Amt></span>{p.plan > 0 && <span style={{ opacity: 0.55 }}> / <Amt>{f.full(p.plan)}</Amt></span>}</span></div>
        <div className="bc"><i style={{ width: `${Math.min(100, (Math.max(0, small) / (p.plan || p.spent + Math.max(0, p.balance) || 1)) * 100)}%` }} /></div>
      </div>
      <div className="bs" style={{ marginTop: 16 }}><Btn kind="o" onClick={() => open('money', { mode: 'move', ...(p.kind === 'other' ? { fromPot: p.id } : { toPot: p.id }) })}>{p.kind === 'other' ? 'Move money' : 'Add money'}</Btn></div>
    </>
  )
}

function PotHome({ p }) {
  const { m, f, open, go } = useMoney()
  const unsorted = p.month.filter((t) => !t.category).length, next = p.bills[0], due = p.type === 'due', often = due ? null : unsortedHabit(m, p)
  const need = p.bills.filter((b) => b.short > 0 || b.n <= 7).length
  return (
    <>
      <PotHero p={p} />
      <div className="stats">
        {due ? <><Stat label={potNoun(p)} value={p.bills.length} sub="tracked" /><Stat label="Due soon" value={need} sub={need === 1 ? 'needs attention' : 'need attention'} /></>
          : <><Stat label="Not sorted" value={unsorted} sub="no category" /><Stat label="One-offs" value={p.month.filter((t) => t.oneOff).length} sub="not in trends" /></>}
        <Stat label="This month" value={p.month.length} sub="payments" />
      </div>
      <PotMeter p={p} />
      <div className="cta">
        <button type="button" onClick={() => open('money', { mode: 'out', pot: p.id })}><span className="lr"><span className="l10">Quick add</span><span className="l10">Payment</span></span><span className="pl"><Icon name="plus@40" /></span></button>
        <div>
          {due ? (
            <><div className="lr"><span className="l10">Next up</span><span className="l10">{next ? (next.n < 0 ? 'Overdue' : next.n === 0 ? 'Today' : many(next.n, 'day')) : potNoun(p)}</span></div>
              <div className="nx"><span><b>{next ? next.name : 'Nothing due'}</b><em>{next ? <>{dayLabel(next.due, m.now)}{next.amount ? <>, <Amt>{f.money(next.amount)}</Amt></> : ''}</> : 'Add a bill to get reminders'}</em></span>
                <button type="button" className="go" onClick={() => (next ? go({ pot: p.id, tab: 'due' }) : open('billForm', { pot: p.id }))} aria-label={next ? `Open ${potNoun(p)}` : 'Add a bill'}><Icon name="arrow@18" /></button></div></>
          ) : often ? (
            <><div className="lr"><span className="l10">Sorting</span><span className="l10">{many(often.n, 'time')} since {dayLabel(often.since, m.now)}</span></div>
              <div className="nx"><span><b>{often.title} keeps coming up</b><em>Give it a category?</em></span>
                <button type="button" className="go" onClick={() => open('sort', { pot: p.id, title: often.title })} aria-label={`Sort ${often.title}`}><Icon name="arrow@18" /></button></div></>
          ) : (
            <><div className="lr"><span className="l10">Sorting</span><span className="l10">This month</span></div>
              <div className="nx"><span><b>{unsorted ? `${many(unsorted, 'payment')} to sort` : 'All sorted'}</b>{unsorted > 0 && <em>Add a category to see where it goes</em>}</span>
                {unsorted > 0 && <button type="button" className="go" onClick={() => go({ pot: p.id, tab: 'spend', cat: UNSORTED })} aria-label="Sort them"><Icon name="arrow@18" /></button>}</div></>
          )}
        </div>
      </div>
    </>
  )
}

// A savings pot: how close the goal is, and where the money actually sits
function SaveHome({ p }) {
  const { m, f, open } = useMoney(), left = p.goal - p.balance
  return (
    <>
      <PotHero p={p} />
      {p.goal > 0
        ? <button type="button" className="goal" onClick={() => open('tune', { id: p.id })} aria-label="Change the goal">
          <span className="lr"><span className="l10">Goal</span><span className="n">{left > 0.004 ? <><Amt>{f.money(left)}</Amt> to go</> : 'Reached'}</span></span>
          <span className="bc"><i style={{ width: `${Math.max(0, Math.min(100, (p.balance / p.goal) * 100))}%` }} /></span>
          <span className="lr"><span className="l10">{Math.max(0, Math.round((p.balance / p.goal) * 100))}%</span><span className="l10 n"><Amt>{f.money(p.goal)}</Amt></span></span>
        </button>
        : <div className="bs" style={{ marginTop: 16 }}><Btn kind="o" onClick={() => open('tune', { id: p.id })}>Set a goal</Btn></div>}
      <Sec title="Where it is"><Lnk icon="plus" onClick={() => open('newWallet', { saving: p.id })}>Add a place</Lnk></Sec>
      <div className="rows">
        {p.held.map((w) => <button type="button" key={w.id} className="r" onClick={() => open('wallet', { id: w.id })}><Flag c={w.currency} w={24} /><span className="g"><b>{w.name}</b></span><span className="a n"><Amt>{f.of(w.balance, w.currency)}</Amt>{w.currency !== f.main && <em><Amt>{f.money(w.base)}</Amt></em>}</span></button>)}
        {(!p.held.length || Math.abs(p.aside) > 0.004) && <div className="r"><Ic k="wallet" /><span className="g"><b>Set aside</b><em>In your everyday wallets</em></span><span className={`a n ${p.aside < 0 ? 'neg' : ''}`}><Amt>{f.money(p.aside)}</Amt></span></div>}
      </div>
      <div className="cta">
        <button type="button" onClick={() => open('money', { mode: 'move', toPot: p.id })}><span className="lr"><span className="l10">Quick add</span><span className="l10">Savings</span></span><span className="pl"><Icon name="plus@40" /></span></button>
        <div>
          <div className="lr"><span className="l10">Saved</span><span className="l10">{MONTHS[at(m.now).getMonth()]}</span></div>
          <div className="nx"><span><b className="n"><Amt>{f.money(p.added)}</Amt></b>{p.plan > 0 && <em>of <Amt>{f.money(p.plan)}</Amt> planned each month</em>}</span></div>
        </div>
      </div>
    </>
  )
}

function Due({ p }) {
  const { m, f, open } = useMoney()
  const [q, setQ] = useState(''), [cat, setCat] = useState('')
  const l = p.bills.filter((b) => (!cat || (b.category || UNSORTED) === cat) && b.name.toLowerCase().includes(q.toLowerCase().trim()))
  return (
    <>
      <Title onAdd={() => open('billForm', { pot: p.id })} label="Add a bill">{potNoun(p)}</Title>
      {p.bills.length > 1 && <div className="srch"><label><Icon name="search@18" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${p.bills.length} bills`} aria-label="Search" autoComplete="off" /></label></div>}
      {p.bills.length > 0 && <Chips items={p.bills} value={cat} onChange={setCat} />}
      <div className="il">
        {l.map((b) => {
          const [lvl, word] = b.n < 0 ? [1, 'LATE'] : b.short ? [1, 'SHORT'] : b.n <= 7 ? [2, 'SOON'] : [3, 'OK']
          return (
            <button type="button" key={b.id} className={`ir ${lvl === 3 ? '' : 'md'}`} onClick={() => open('bill', { id: b.id })}>
              <span className="th"><Ic k={CAT_ICON[b.category] || potIcon(p)} s={18} /></span>
              <span className="g"><b>{b.name}</b><span className="l9">{b.category || dayLabel(b.due, m.now)}{b.amount ? <> · <Amt>{f.money(b.amount)}</Amt></> : ''}</span></span>
              <span className="qt"><span><span className="l9">{b.n < 0 ? 'DAYS LATE' : 'DAYS'}</span><b className="n">{pad(b.n)}</b></span><span className="mt">{[0, 1, 2].map((i) => <i key={i} style={i < lvl ? { background: 'var(--ink)' } : undefined} />)}<em>{word}</em></span></span>
            </button>
          )
        })}
        {!l.length && <None title={p.bills.length ? 'No matches' : 'Nothing here yet'}>{p.bills.length ? '' : 'Tap + to add something.'}</None>}
      </div>
    </>
  )
}

// Payments in this pot for one month, with earlier months one tap away
function useMonth(p) {
  const { m } = useMoney(), mine = useMemo(() => m.tx.filter((t) => !t.in && t.potId === p.id), [m.tx, p.id])
  const list = [...new Set([m.now.slice(0, 7), ...mine.map((t) => t.date.slice(0, 7))])].sort().reverse(), [mk, setMk] = useState(list[0])
  return { mk, setMk, list, tx: mine.filter((t) => t.date.slice(0, 7) === mk), name: `${MONTHS[+mk.slice(5) - 1]} ${mk.slice(0, 4)}`, days: new Date(+mk.slice(0, 4), +mk.slice(5), 0).getDate(), today: mk === m.now.slice(0, 7) ? +m.now.slice(8) : null }
}
const MonthPick = ({ mo, children }) => (
  <label className="mpk">{children}{mo.list.length > 1 && <><Tic k="chev" s={11} /><select aria-label="Month" value={mo.mk} onChange={(e) => mo.setMk(e.target.value)}><Opts list={mo.list.map((k) => [k, `${MONTHS[+k.slice(5) - 1]} ${k.slice(0, 4)}`])} /></select></>}</label>
)
const dayTicks = (n) => ['01', '08', '15', '22', String(n)]

function Spend({ p, startCat }) {
  const { m, f, open } = useMoney()
  const mo = useMonth(p), [cat, setCat] = useState(startCat || '')
  useEffect(() => setCat(startCat || ''), [startCat])
  const t = mo.tx, total = sumOf(t, (x) => x.base), per = Array(mo.days).fill(0), stores = new Set(t.map((x) => x.store).filter(Boolean)).size
  t.forEach((x) => { per[+x.date.slice(8) - 1] += x.base })
  const top = Math.max(1, ...per), l = t.filter((x) => !cat || (x.category || UNSORTED) === cat), groups = [...new Set(l.map((x) => x.date))]
  return (
    <>
      <Title onAdd={() => open('money', { mode: 'out', pot: p.id })} label="Add a payment">Transactions</Title>
      <div className="lr" style={{ alignItems: 'flex-end' }}>
        <div><MonthPick mo={mo}><span className="tag"><Tx>{mo.name}</Tx></span></MonthPick><div style={{ fontSize: 12, marginTop: 4, color: 'rgba(18,38,35,.8)' }}>{many(t.length, 'payment')}{stores ? ` · ${many(stores, 'store')}` : ''}</div></div>
        <div className="big1" style={{ gap: 4, margin: 0 }}><span style={{ fontSize: 11 }}>{f.main}</span><Figure k={`s${p.id}`} size={f.full(total).length >= 9 ? 34 : 42} tr="-.04em">{f.full(total)}</Figure></div>
      </div>
      <div className="dl">{per.map((v, i) => <i key={i} style={v ? { background: 'var(--amber)', height: Math.max(3, (46 * v) / top) } : mo.today && i + 1 > mo.today ? { opacity: 0.4 } : undefined} />)}</div>
      <div className="lr" style={{ margin: '6px 0 12px' }}>{dayTicks(mo.days).map((x) => <span key={x} className="l9">{x}</span>)}</div>
      {t.length > 0 && <Chips items={t} value={cat} onChange={setCat} />}
      <div className="il">
        {groups.map((d) => {
          const day = l.filter((x) => x.date === d)
          return [
            <div key={d} className="lr"><span className="l10">{d === m.now ? 'Today' : at(d).toLocaleDateString('en-GB', { weekday: 'short' })} · {d.slice(8)} {M[+d.slice(5, 7) - 1]}</span><span className="l10 n"><Amt>{f.money(sumOf(day, (x) => x.base))}</Amt></span></div>,
            ...day.map((x) => (
              <button type="button" key={x.id} className="ir t" onClick={() => open('tx', { id: x.id })}>
                <span className="th"><Ic k={CAT_ICON[x.category] || potIcon(p)} s={18} /></span>
                <span className="g"><b>{x.title || p.name}</b><span className="l9">{[x.store, x.currency !== f.main && !f.hide ? f.of(x.amount, x.currency) : ''].filter(Boolean).join(' · ') || x.category || (x.oneOff ? 'One-off' : UNSORTED)}</span></span>
                <span className="mny n" style={{ fontSize: 20, letterSpacing: '-.02em' }}><Amt>{f.full(x.base)}</Amt></span>
              </button>
            )),
          ]
        })}
        {!l.length && <None title="No spending this month">Tap + to add some.</None>}
      </div>
    </>
  )
}

const FILL = [['var(--amber)', 'var(--ink)'], ['var(--teal)', 'var(--blush)'], ['var(--ink)', 'var(--cream)'], ['var(--row)', 'var(--ink)']]
function Insights({ p }) {
  const { f } = useMoney()
  const mo = useMonth(p), t = mo.tx, s = sumOf(t, (x) => x.base), day = mo.today || mo.days, plan = p.plan, pace = (plan * day) / mo.days, gap = pace - s
  let cats = byName(t, (x) => x.category)
  if (cats.length > 4) cats = [...cats.slice(0, 3), ['The rest', sumOf(cats.slice(3), (x) => x[1])]]
  const x = (d) => ((d - 1) * 350) / (mo.days - 1), ym = Math.max(s, pace, 1) * 1.77, y = (v) => 150 - (v / ym) * 142
  let run = 0, line = 'M0 150'
  for (let d = 1; d <= day; d++) { run += sumOf(t.filter((q) => +q.date.slice(8) === d), (q) => q.base); line += `H${x(d).toFixed(1)}V${y(run).toFixed(1)}` }
  const once = sumOf(t.filter((q) => q.oneOff), (q) => q.base), need = p.bills.filter((b) => b.short > 0 || b.n <= 7), big = f.full(s).length
  return (
    <>
      <div className="tr"><h2>Insights</h2><MonthPick mo={mo}><span style={{ fontSize: 13, fontWeight: 500 }}><Tx>{M[+mo.mk.slice(5) - 1]} {mo.mk.slice(0, 4)}</Tx></span></MonthPick></div>
      <span className="tag"><Tx>{mo.today ? 'Spent so far' : 'Spent'}</Tx></span>
      <div className="lr" style={{ alignItems: 'flex-end' }}>
        <div className="big1" style={{ margin: 0 }}><span style={{ fontSize: 12 }}>{f.main}</span><Figure k={`i${p.id}`} size={big >= 9 ? 36 : big >= 8 ? 44 : 52} tr="-.04em">{f.full(s)}</Figure></div>
        {plan > 0 && <div style={{ textAlign: 'right', fontSize: 11, paddingBottom: 8 }}><b style={{ fontSize: 13, fontWeight: 500, display: 'block' }} className={gap < 0 ? 'neg' : ''}><Amt>{f.full(Math.abs(gap))}</Amt> {gap < 0 ? 'over' : 'under'}{mo.today ? ' pace' : ''}</b>{mo.today ? <>Pace today: <Amt>{f.round(pace)}</Amt></> : <>Plan: <Amt>{f.round(plan)}</Amt></>}</div>}
      </div>
      <svg data-tip={plan > 0 ? 'pace' : undefined} viewBox="0 0 350 160" width="100%" style={{ display: 'block' }} role="img" aria-label="Spending through the month against the monthly amount">
        {[150, 114.5, 79, 43.5, 8].map((g) => <path key={g} d={`M0 ${g}H350`} stroke="#122623" strokeOpacity=".1" />)}
        {plan > 0 && <path d={`M0 150L350 ${y(plan)}`} stroke="#122623" strokeOpacity=".45" strokeDasharray="4 4" />}
        <path d={`${line}V150H0Z`} fill="#ff4802" /><path d={line} stroke="#122623" strokeWidth="2" fill="none" /><path d={`M${x(day)} 8V150`} stroke="#122623" strokeOpacity=".3" strokeDasharray="2 3" />
        <rect x={x(day) - 4} y={y(s) - 4} width="8" height="8" fill="#122623" />{plan > 0 && <rect x={x(day) - 3} y={y(pace) - 3} width="6" height="6" fill="#ffb200" />}
      </svg>
      <div className="lr">{dayTicks(mo.days).map((q) => <span key={q} className="l10">{q}</span>)}</div>
      <div className="sh"><span className="l10">By category</span><span className="l10">{many(cats.length, 'category', 'categories')}</span></div>
      {cats.length ? (
        <><div className="sp">{cats.map((q, i) => <i key={q[0]} style={{ flex: q[1], background: FILL[i][0], color: FILL[i][1], ...(q[1] / s < 0.09 ? { padding: 0 } : {}) }}>{q[1] / s < 0.09 ? '' : `${Math.round((q[1] / s) * 100)}%`}</i>)}</div>
          {cats.map((q, i) => <div key={q[0]} className="cl"><i style={{ background: FILL[i][0] }} /><span>{q[0]}</span><span className="mny n" style={{ fontSize: 18 }}><Amt>{f.full(q[1])}</Amt></span></div>)}</>
      ) : <p style={{ fontSize: 13 }}>No spending yet.</p>}
      {once > 0 && <div className="box" style={{ marginTop: 4 }}><span className="l10">Usual spending</span><div style={{ marginTop: 6, fontSize: 14 }}><Amt>{f.money(s - once)}</Amt>, without <Amt>{f.money(once)}</Amt> in one-offs.</div></div>}
      {need.length > 0 && <><div className="sh"><span className="l10">Needs attention</span><span className="l10">{potNoun(p)}</span></div><div className="box teal" style={{ display: 'grid', gap: 12 }}>{need.slice(0, 4).map((b) => <div key={b.id} className="lr"><span style={{ fontSize: 14, fontWeight: 500 }}>{b.name}</span><span className="l10" style={{ color: 'var(--blush)' }}>{b.n < 0 ? 'Overdue' : b.n === 0 ? 'Today' : many(b.n, 'day')}</span></div>)}</div></>}
      {t.length > 0 && <><div className="sh"><span className="l10">By payment</span><span className="l10">{M[+mo.mk.slice(5) - 1]} {mo.mk.slice(0, 4)}</span></div><div className="il">{byName(t, (q) => q.title || p.name).slice(0, 6).map((q) => <div key={q[0]} className="ir" style={{ minHeight: 0, padding: '12px 16px' }}><span className="g"><b style={{ fontSize: 14 }}>{q[0]}</b><span className="l9">{many(t.filter((z) => (z.title || p.name) === q[0]).length, 'payment')}</span></span><span className="mny n" style={{ fontSize: 18 }}><Amt>{f.full(q[1])}</Amt></span></div>)}</div></>}
    </>
  )
}

export default function PotPage({ p, tab, cat }) {
  return <><Head p={p} />{tab === 'due' ? <Due p={p} /> : tab === 'spend' ? <Spend p={p} startCat={cat} /> : tab === 'insights' ? <Insights p={p} /> : p.kind === 'save' ? <SaveHome p={p} /> : <PotHome p={p} />}</>
}
