import { useEffect, useMemo, useRef, useState } from 'react'
import { M, MONTHS, at, billsIn, dayLabel, iso, many, potIcon, regulars } from '../lib/money'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Amt, Btn, Lnk, None, Sec, calm } from './parts'
import { BillRow, TxRow } from './rows'

function OccRow({ x }) {
  const { m, f, open } = useMoney()
  if (!x.repeat) return <BillRow b={x.b} />
  return (
    <button type="button" className="r" onClick={() => open('bill', { id: x.b.id })}>
      <Ic k={potIcon(m.pot(x.b.potId))} />
      <span className="g"><b>{x.b.name}</b><em>{dayLabel(x.date, m.now)}, {x.b.repeats === 'year' ? 'yearly' : 'monthly'}</em></span>
      <span className="a n">{x.b.amount ? <Amt>{f.money(x.b.amount)}</Amt> : ''}</span>
    </button>
  )
}
const List = ({ items, empty, children }) => (items.length ? <div className="rows">{items}</div> : <None title={empty}>{children}</None>)

export default function ComingUp() {
  const { m, f, open, jump, setJump, addRegular, notRegular, notBills } = useMoney(), again = useMemo(() => regulars(m, notBills), [m, notBills.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const now = at(m.now)
  const [off, setOff] = useState(0), [day, setDay] = useState(null), dir = useRef(''), swipe = useRef(null), swiped = useRef(false), below = useRef(null)
  // After adding a bill, the calendar goes to its day
  useEffect(() => { if (!jump) return; const d = at(jump); setOff((d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth()); setDay(jump); setJump(null) }, [jump]) // eslint-disable-line react-hooks/exhaustive-deps
  const move = (n) => { const t = n === 0 ? 0 : Math.max(-60, Math.min(24, off + n)); dir.current = t > off ? 'cal-r' : 'cal-l'; setOff(t); setDay(null) }
  const tap = (d) => {
    if (swiped.current) return
    const next = day === d ? null : d
    setDay(next)
    if (next) requestAnimationFrame(() => { const r = below.current?.getBoundingClientRect(), floor = window.innerHeight - 100; if (r && Math.min(r.bottom, r.top + 170) > floor) window.scrollBy({ top: Math.min(r.bottom, r.top + 170) - floor, behavior: calm() ? 'auto' : 'smooth' }) })
  }
  const first = new Date(now.getFullYear(), now.getMonth() + off, 1), y = first.getFullYear(), mo = first.getMonth(), len = new Date(y, mo + 1, 0).getDate(), lead = (first.getDay() + 6) % 7
  const occ = billsIn(m.bills, y, mo), key = `${y}-${String(mo + 1).padStart(2, '0')}`, paid = m.tx.filter((t) => t.date.slice(0, 7) === key), was = off < 0
  const by = (l, k) => l.reduce((o, x) => { (o[k(x)] ||= []).push(x); return o }, {}), due = by(occ, (x) => x.date), out = by(paid.filter((t) => !t.in), (t) => t.date)
  const total = was ? paid.filter((t) => !t.in).reduce((s, t) => s + t.base, 0) : occ.reduce((s, x) => s + x.b.amount, 0)
  let list
  if (day) {
    const l = due[day] || [], p = day <= m.now ? paid.filter((t) => t.date === day) : []
    list = (
      <div ref={below}>
        <Sec title={day === m.now ? 'Today' : at(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}><Lnk onClick={() => setDay(null)}>Show all</Lnk></Sec>
        {l.length || p.length ? <div className="rows">{l.map((x) => <OccRow key={x.b.id} x={x} />)}{p.map((t) => <TxRow key={t.id} t={t} />)}</div> : <div className="none">{day < m.now ? 'Nothing logged' : 'Nothing due'}</div>}
        {day >= m.now && <div className="bs"><Btn kind="o" icon="plus" onClick={() => open('billForm', { due: day })}>Add a bill</Btn></div>}
      </div>
    )
  } else if (off === 0) {
    const late = m.bills.filter((b) => b.n < 0)
    list = (
      <>
        {late.length > 0 && <><Sec title="Overdue" /><List items={late.map((b) => <BillRow key={b.id} b={b} />)} /></>}
        {again.length > 0 && <><Sec title="Looks regular" /><div className="rows">{again.map((r) => (
          <div key={r.title} className="r"><Ic k={potIcon(m.pot(r.potId))} /><span className="g"><b>{r.title}</b><em>Three months running, <Amt>{f.money(r.base)}</Amt></em></span>
            <Btn kind="s o" onClick={() => addRegular(r)} aria-label={`Add ${r.title} as a bill`}>Add bill</Btn><button type="button" className="sq" onClick={() => notRegular(r)} aria-label={`${r.title} is not a bill`}><Ic k="x" s={18} /></button></div>
        ))}</div></>}
        <Sec title="This week" /><List items={m.bills.filter((b) => b.n >= 0 && b.n < 8).map((b) => <BillRow key={b.id} b={b} />)} empty="Nothing due" />
        <Sec title="Later" /><List items={m.bills.filter((b) => b.n >= 8).map((b) => <BillRow key={b.id} b={b} />)} empty="Nothing due" />
      </>
    )
  } else {
    list = was
      ? <><Sec title="Payments" /><List items={paid.slice(0, 60).map((t) => <TxRow key={t.id} t={t} />)} empty="Nothing logged" /></>
      : <><Sec title="Due" /><List items={occ.map((x) => <OccRow key={x.b.id} x={x} />)} empty="Nothing due" /></>
  }
  return (
    <>
      <div className="top"><h2>Coming up</h2><Btn kind="s o" icon="plus" onClick={() => open('billForm', { due: day && day >= m.now ? day : null })}>Add</Btn></div>
      <div className="calh">
        <h3>{MONTHS[mo]} {y}</h3>{off !== 0 && <Lnk onClick={() => move(0)}>Today</Lnk>}
        <button type="button" className="sq" onClick={() => move(-1)} aria-label="Previous month"><Ic k="back" s={20} /></button><button type="button" className="sq" onClick={() => move(1)} aria-label="Next month"><Ic k="next" s={20} /></button>
      </div>
      <div key={off} className={`cal ${dir.current}`}
        onPointerDown={(e) => { swipe.current = [e.clientX, e.clientY]; swiped.current = false }}
        onPointerUp={(e) => { const s = swipe.current; swipe.current = null; if (!s) return; const x = e.clientX - s[0]; if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(e.clientY - s[1]) * 1.5) { swiped.current = true; move(x < 0 ? 1 : -1) } }}>
        {'MTWTFSS'.split('').map((d, i) => <span key={i} className="h">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} className="h" />)}
        {Array.from({ length: len }, (_, i) => {
          const d = iso(new Date(y, mo, i + 1, 12)), b = due[d] || [], s = out[d] || [], today = d === m.now
          return (
            <button type="button" key={d} onClick={() => tap(d)} aria-pressed={day === d} className={`${today ? 'now' : b.length ? 'due' : d < m.now ? 'past' : ''} ${day === d ? 'sel' : ''}`}
              aria-label={`${i + 1} ${M[mo]}${b.length ? `, ${b.length} due` : ''}${s.length ? `, ${many(s.length, 'payment')}` : ''}`}>
              {i + 1}{b.length > 1 ? <u>{b.length}</u> : (today && b.length) || s.length ? <i /> : null}
            </button>
          )
        })}
      </div>
      <div className="lr" style={{ marginTop: 14 }}><span style={{ color: 'var(--soft)' }}>{was ? 'Spent' : off ? 'Due' : 'Still due'} in {MONTHS[mo]}</span><b className="n" style={{ fontWeight: 500 }}><Amt>{f.money(total)}</Amt></b></div>
      {list}
    </>
  )
}
