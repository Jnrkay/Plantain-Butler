import { MONTHS, at, dayLabel, potIcon } from '../lib/money'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Amt, Btn, Flag, CurPill, Lnk, Roll } from './parts'

export const Back = () => { const { back } = useMoney(); return <button type="button" className="sq" style={{ marginLeft: -17 }} onClick={back} aria-label="Back"><Ic k="back" /></button> }

export function TxRow({ t }) {
  const { m, f, open } = useMoney(), p = m.pot(t.potId)
  return (
    <button type="button" className="r" onClick={() => open('tx', { id: t.id })}>
      <Ic k={t.in ? 'in' : potIcon(p)} />
      <span className="g"><b>{t.title || (t.in ? 'Money in' : p?.name)}</b><em>{dayLabel(t.date, m.now)}, {t.in ? 'money in' : [p?.name, t.category].filter(Boolean).join(', ')}</em></span>
      <span className="a n">{t.in ? '+ ' : ''}<Amt>{f.money(t.base)}</Amt></span>
    </button>
  )
}

const when = (b, m) => (b.n < 0 ? `Was due ${dayLabel(b.due, m.now)}` : dayLabel(b.due, m.now))
export function BillRow({ b }) {
  const { m, f, open, payBill } = useMoney()
  return (
    <div className="r">
      <Ic k={potIcon(m.pot(b.potId))} />
      <button type="button" className="gb" onClick={() => open('bill', { id: b.id })}>
        <b>{b.name}</b><em>{when(b, m)}{b.amount ? <>, <Amt>{f.money(b.amount)}</Amt></> : ''}</em>
        {b.short > 0 && <em className="neg"><Amt>{f.money(b.short)}</Amt> short</em>}
      </button>
      {b.short > 0
        ? <Btn kind="s o" onClick={() => open('money', { mode: 'move', toPot: b.potId, amount: b.short })}>Top up</Btn>
        : <Btn data-tip="pay" kind={`s ${b.n < 8 ? 'y' : 'o'}`} onClick={() => payBill(b)}>{b.amount ? 'Mark paid' : 'Done'}</Btn>}
    </div>
  )
}

export const monthName = (s) => MONTHS[at(s).getMonth()]
// The biggest size at which a figure still fits across the screen
export const fitHero = (sym, ...texts) => Math.min(60, ...texts.map((t) => { const n = t.replace(/\D/g, '').length; return Math.floor((Math.min(window.innerWidth, 480) - 58) / (n * 0.57 + (t.length - n) * 0.23 + sym.length * 0.62 + 0.1)) }))
export function Hero({ size, k, text, symbol }) {
  return <><span className="sy" style={{ fontSize: size }}>{symbol}</span><Roll k={k} className="mny n" style={{ fontSize: size, letterSpacing: '-.038em', lineHeight: 1.15 }}>{text}</Roll></>
}
export { Flag, CurPill, Lnk }
