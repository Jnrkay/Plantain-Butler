import { potIcon, symbolOf, firstWord, dayLabel } from '../lib/money'
import { useMoney } from './ctx'
import { Ic, Tic } from './icons'
import { Amt, Bar, CurPill, Flag, Lnk, None, Roll, Sec, Tx, calm } from './parts'
import { BillRow, Hero, fitHero, monthName } from './rows'
import Report from './Report'

// Why a pot is amber, in two or three words
export function alertText(p, m, f) {
  const a = p.alert
  if (!a) return ''
  if (a.over) return 'Overspent'
  if (a.late) return 'Overdue'
  if (a.short) return f.hide ? 'Short' : `${f.round(a.short)} short`
  return a.bill.n === 0 ? 'Due today' : `Due ${dayLabel(a.due, m.now)}`
}

function Card({ hot, corner, icon, name, amount, k, neg, children, onClick }) {
  return (
    <button type="button" className={`pot ${hot ? 'hot' : ''}`} onClick={onClick}>
      <span className="tp">{icon}{corner && <em><Amt>{corner}</Amt></em>}</span>
      <span className="nm">{name}</span>
      <Roll k={k} className={`am n ${amount.length > 12 ? 'lg' : ''} ${neg ? 'neg' : ''}`}>{amount}</Roll>
      {children}
    </button>
  )
}

export default function Home() {
  const { m, f, account, homeName, people, hide, setHide, spent, setSpent, view, setView, open, go, pickCurrency, initials } = useMoney()
  const personal = account === 'personal', total = f.full(m.total), out = f.full(m.spent), size = fitHero(symbolOf(f.main), total, out)
  const lack = m.bills.find((b) => b.short > 0 && b.n <= 30), rest = m.bills.filter((b) => b !== lack).slice(0, lack ? 2 : 3)
  const soon = m.bills.filter((b) => b === lack || rest.includes(b)), W = view === 'wallets', month = monthName(m.now)
  const names = people.map((p) => firstWord(p.name || p.email))
  return (
    <>
      <div className="top">
        <button type="button" className="acc" onClick={() => go({ page: 'settings' })}>
          <span className="av" style={personal ? { background: 'var(--ink)' } : undefined}><Tx>{initials}</Tx></span>
          <span className="who1"><b>{homeName}</b><em>{personal || names.length < 2 ? 'Only you' : names.length > 3 ? `${names.length} people` : names.join(' and ')}</em></span>
        </button>
        <span className="tr2">
          <button type="button" className="sq" onClick={() => setHide(!hide)} aria-pressed={hide} aria-label={hide ? 'Show amounts' : 'Hide amounts'}><Ic k={hide ? 'shut' : 'eye'} /></button>
          <button type="button" className="sq" onClick={() => go({ page: 'search' })} aria-label="Search"><Ic k="find" /></button>
        </span>
      </div>
      <div className="hero2">
        <button type="button" className="lb tap" onClick={() => setSpent(!spent)} tabIndex={-1} aria-hidden="true"><Tx>{spent ? `Spent in ${month}` : 'Total balance'}</Tx><Tic k="flip" s={13} /></button>
        <CurPill c={f.main} onClick={() => pickCurrency(f.main, 'main')} />
      </div>
      <button type="button" className="nr" onClick={() => setSpent(!spent)} aria-label={`${spent ? `Spent in ${month}` : 'Total balance'}, ${f.money(spent ? m.spent : m.total)}. Tap to switch`}>
        <Hero size={size} k={`hero${account}`} text={spent ? out : total} symbol={symbolOf(f.main)} />
      </button>
      <div className="sec sw">
        <div className="hv">{[['pots', 'Pots'], ['wallets', 'Wallets']].map(([v, l]) => <button type="button" key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => setView(v)}><Tx>{l}</Tx></button>)}</div>
        <Lnk icon="swap" onClick={() => open('money', { mode: 'move', between: W ? 'wallets' : 'pots' })}>Move</Lnk>
      </div>
      <div key={view} className={`tiles ${calm() ? '' : W ? 'from-r' : 'from-l'}`}>
        {W
          ? m.wallets.map((w) => <Card key={w.id} k={`w${w.id}`} hot={w.balance < 0} corner={w.balance < 0 ? 'Overdrawn' : w.saves ? m.pot(w.saves)?.name : ''} icon={<Flag c={w.currency} w={20} />} name={w.name} amount={f.of(Math.round(spent ? w.spent : w.balance), w.currency)} onClick={() => open('wallet', { id: w.id })} />)
          : m.pots.map((p) => {
            const v = spent ? p.spent : p.balance
            return (
              <Card key={p.id} k={`p${p.id}`} hot={!!p.alert} corner={alertText(p, m, f)} icon={<Ic k={potIcon(p)} s={24} />} name={p.name} amount={f.round(v)} neg={!spent && v < 0} onClick={() => go({ pot: p.id })}>
                <Bar f={spent ? v / (p.plan || v || 1) : p.goal ? p.balance / p.goal : Math.max(0, p.balance) / (Math.max(0, p.balance) + p.spent || 1)} />
              </Card>
            )
          })}
        <button type="button" className="pot add" onClick={() => open(W ? 'newWallet' : 'newPot')}><Ic k="plus" s={24} /><span className="nm">{W ? 'New wallet' : 'New pot'}</span></button>
      </div>
      <Sec title="Coming up"><Lnk next onClick={() => go({ tab: 'up' })}>See all</Lnk></Sec>
      {soon.length ? <div className="rows">{soon.map((b) => <BillRow key={b.id} b={b} />)}</div> : <None title="Nothing due">Add a bill to get reminders.</None>}
      <Report />
    </>
  )
}
