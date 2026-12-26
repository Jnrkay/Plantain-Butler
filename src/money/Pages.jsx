// Wallets, settings and search
import { useEffect, useState } from 'react'
import { habits, many, symbolOf } from '../lib/money'
import { ago } from './Texts'
import { initials } from '../lib/derive'
import { exportBackup } from '../components/OverflowMenu'
import { Icon } from '../components/ui'
import { useMoney } from './ctx'
import { lookRound } from './Tips'
import { Ic } from './icons'
import { Amt, Btn, CurPill, Flag, Lnk, None, Sec, Seg, Suggest, Tx } from './parts'
import { Back, Hero, TxRow } from './rows'

export function Wallets() {
  const { m, f, open, pickCurrency, account } = useMoney()
  return (
    <>
      <div className="top"><Back /><Btn kind="s o" icon="plus" onClick={() => open('newWallet')}>Add</Btn></div>
      <h2>Wallets</h2>
      <div className="lr" style={{ alignItems: 'center', margin: '10px 0 18px' }}><span className="nr"><Hero size={42} k={`hero${account}`} text={f.full(m.total)} symbol={symbolOf(f.main)} /></span><CurPill c={f.main} onClick={() => pickCurrency(f.main, 'main')} /></div>
      <div className="rows">{m.wallets.map((w) => <button type="button" key={w.id} className="r" onClick={() => open('wallet', { id: w.id })}><Flag c={w.currency} w={27} /><span className="g"><b>{w.name}</b>{w.saves && <em>{m.pot(w.saves)?.name}</em>}</span><span className={`a n ${w.balance < 0 ? 'neg' : ''}`}><Amt>{f.of(w.balance, w.currency)}</Amt></span></button>)}</div>
      {m.wallets.length > 1 && <div className="bs"><Btn kind="o" onClick={() => open('money', { mode: 'move', between: 'wallets' })}>Move between wallets</Btn></div>}
    </>
  )
}

const syncText = (s) => (s.state === 'offline' ? (s.pending ? `Offline, ${many(s.pending, 'change')} waiting` : 'Offline, saved on this phone') : s.state === 'error' ? 'Trying to save again' : s.pending || s.state === 'syncing' ? 'Saving' : 'Everything is saved')
const Row = ({ icon, title, sub, end, next, ...p }) => <button type="button" className="r" {...p}>{icon}<span className="g"><b>{title}</b>{sub && <em>{sub}</em>}</span>{end}{next && <Ic k="next" s={18} />}</button>

// A name, changed right where it is shown
function NameRow({ label, name, save: keep, icon, ...input }) {
  const [v, setV] = useState(name)
  useEffect(() => setV(name), [name])
  const save = () => keep(v)
  return (
    <form className="r nm1" onSubmit={(e) => { e.preventDefault(); e.currentTarget.querySelector('input').blur() }}>
      <Ic k={icon} /><label className="g"><em>{label}</em><input value={v} onChange={(e) => setV(e.target.value)} onBlur={save} autoComplete="off" enterKeyHint="done" {...input} /></label>
      {v.trim() !== name && <button type="submit" className="btn s y" onMouseDown={(e) => e.preventDefault()}><Tx>Save</Tx></button>}
    </form>
  )
}

export function Settings() {
  const { claude, myName, setMyName, rename, open, m, account, homeName, switchTo, people, go, openSheet, named, settings, saveSettings, sync, email, busy, store, inbox } = useMoney()
  const personal = account === 'personal', acc = (k) => {
    const on = k === account, me = k === 'personal'
    return <Row key={k} aria-pressed={on} disabled={!!busy} onClick={() => switchTo(k)} title={me ? 'Personal' : on ? homeName : 'Household'} sub={busy === k ? 'Opening' : me ? 'Only you can see it' : on && people.length ? many(people.length, 'person', 'people') : 'Shared'}
      icon={<span className="av" style={me ? { background: 'var(--ink)' } : undefined}><Ic k={me ? 'lock' : 'home'} s={18} /></span>} end={on && <Ic k="ok" />} />
  }
  return (
    <>
      <div className="top"><Back /></div><h2>Settings</h2>
      <Sec title="Account" /><div className="rows">{['household', 'personal'].map(acc)}</div>
      {!personal && <><Sec title="Household" /><div className="rows"><NameRow label="Household name" icon="home" name={homeName === 'Household' ? '' : homeName} save={rename} placeholder="Household" maxLength={30} /></div><Sec title="People"><Lnk onClick={() => openSheet('household')}>Invite</Lnk></Sec>
        <div className="rows">{people.map((p) => <Row key={p.user_id} onClick={() => openSheet('household')} title={p.name || p.email} sub={p.is_me ? 'You' : 'Full access'} icon={<span className="av" style={p.is_me ? undefined : { background: 'var(--ink)' }}><Tx>{initials(p.name || p.email)}</Tx></span>} />)}</div></>}
      <Sec title="Money" /><div className="rows"><Row icon={<Ic k="wallet" />} title="Wallets" end={<span className="a"><em>{m.wallets.length}</em></span>} next onClick={() => go({ page: 'wallets' })} />
        <Row icon={<Ic k="inbox" />} title={inbox.link?.last_at ? 'Smart logging' : 'Set up smart logging'} sub={inbox.link ? (inbox.link.last_at ? `Last one ${ago(inbox.link.last_at)}` : 'Waiting for the first payment') : 'Log payments from texts and apps'} next onClick={() => go({ page: 'texts' })} />
        <Row icon={<Ic k="file" />} title="Import history" sub={store.profile?.imports?.length ? `${many(store.profile.imports.reduce((s, x) => s + x.count, 0), 'payment')} added` : 'From another app, your bank or a notebook'} next onClick={() => open('import')} /></div>
      <Sec title="Bill reminders" /><Seg small label="Bill reminders" value={String(settings.remindDays)} onChange={(v) => saveSettings({ remindDays: +v })} options={[['1', '1 day before'], ['3', '3 days'], ['7', '7 days']]} />
      <Sec title="AI Butlers" /><div className="rows"><Row icon={<Ic k="pen" />} title="Names" end={<span className="a"><em>{[...new Set(Object.values(named).filter(Boolean))].slice(0, 2).join(', ') || 'Butler'}</em></span>} next onClick={() => open('names')} />
        <Row icon={<Ic k="chat" />} title="AI features" sub={claude === true ? 'On. Answers you and reads receipts' : 'Off. Nothing is sent to the AI'} next onClick={() => open('claude')} />
        <Row icon={<span style={{ width: 22, display: 'grid', placeItems: 'center', flex: 'none' }}><Icon name="memory@18" color="currentColor" /></span>} title="What they remember" sub="See it, or delete anything" next onClick={() => openSheet('memories')} /></div>
      <Sec title="Help" /><div className="rows"><Row data-tip="features" icon={<Ic k="ok" />} title="Everything it can do" sub="All the features, and where to find them" next onClick={() => go({ page: 'features' })} />
        <Row icon={<Ic k="eye" />} title="Show me around" sub="Start the tips again from the beginning" onClick={lookRound} /></div>
      <Sec title="Feedback" /><div className="rows"><Row icon={<Ic k="send" />} title="Send feedback" sub="An idea, a problem or anything else" next onClick={() => open('feedback')} /></div>
      <Sec title="You" />
      <div className="rows">
        <NameRow label="Your name" icon="pen" name={myName} save={setMyName} placeholder="Add your name" maxLength={40} />
        <Row icon={<Ic k="ok" />} title={syncText(sync)} sub={email} onClick={() => store.refresh()} />
        <Row icon={<Ic k="in" />} title="Save a backup" sub="A file with everything in this account" onClick={() => exportBackup(null, account)} />
        <Row icon={<Ic k="lock" />} title="Change password" next onClick={() => openSheet('password')} />
        <Row icon={<Ic k="x" />} title="Sign out" onClick={() => openSheet('signOut')} />
        <Row icon={<Ic k="bin" />} title="Delete account" next onClick={() => open('deleteAccount')} />
      </div>
    </>
  )
}

export function Search() {
  const { m, f, people, back } = useMoney()
  const [q, setQ] = useState(''), [kind, setKind] = useState('all')
  const w = q.trim().toLowerCase().replace(/^(ghs|usd|gbp|eur)\s*/, ''), who = (id) => people.find((p) => p.user_id === id)?.name || ''
  const l = m.tx.filter((t) => (kind === 'all' || (kind === 'in') === t.in) && (!w || [t.title, t.store, t.category, m.pot(t.potId)?.name, m.wallet(t.walletId)?.name, who(t.by), String(t.base), String(t.amount), t.date].join(' ').toLowerCase().includes(w)))
  const out = l.filter((t) => !t.in), inn = l.filter((t) => t.in), add = (x) => x.reduce((s, t) => s + t.base, 0)
  const ideas = [...new Set([...m.tx.map((t) => t.store).filter(Boolean).slice(0, 1), ...habits(m).slice(0, 4).map((h) => h.title)])].map((v) => ({ v }))
  return (
    <>
      <div className="find"><button type="button" className="sq" style={{ marginLeft: -17 }} onClick={back} aria-label="Back"><Ic k="back" /></button><input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={ideas[0]?.v || 'Search'} aria-label="Search payments" autoComplete="off" /></div>
      <Suggest options={ideas} value={q} onPick={(x) => setQ(x.v)} />
      <Seg value={kind} onChange={setKind} label="Show" options={[['all', 'All'], ['out', 'Money out'], ['in', 'Money in']]} />
      <div className="two" style={{ margin: '0 0 8px' }}><span>{w ? many(l.length, 'match', 'matches') : 'Latest'}</span>{w && l.length > 0 && <span className="n"><Amt>{f.money(add(out))}</Amt> out{inn.length > 0 && <>, <Amt>{f.money(add(inn))}</Amt> in</>}</span>}</div>
      {l.length ? <div className="rows">{l.slice(0, 80).map((t) => <TxRow key={t.id} t={t} />)}</div> : <None title={w ? 'No matches' : 'Nothing logged yet'} />}
    </>
  )
}
