// Bring in payments from before: another app, a statement, or a notebook
import { useRef, useState } from 'react'
import { build, fromText, prepare, span, LEAVE, MOST, MOST_EVER } from '../lib/importer'
import { isImported } from '../lib/history'
import { ACCEPT, readFile, sortWithAI } from '../lib/importFile'
import { many, potIcon } from '../lib/money'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Amt, Btn, CurPill, F, Lnk, Opts, Select, Tx } from './parts'
import { Panel } from './MoneySheets'

const WHY = {
  big: 'It is over 15 MB. Try a smaller one.', reader: 'Connect to the internet and try again.', photo: 'I could not read that photo. Try a closer one, or paste the text instead.',
  ai: 'Reading photos needs AI features. Turn them on in Settings, or paste the text instead.', open: 'Try saving it as CSV first.',
}
const Wait = () => <div className="ld" role="status" aria-label="One moment"><i /></div>

function Group({ g, pots, onPick }) {
  const { f } = useMoney()
  return (
    <div className={`r mp ${g.to.sure || g.to.picked ? '' : 'todo'}`}><span className="g"><b>{g.to.title}</b><em>{g.n > 1 ? `${g.n} times, ` : ''}<Amt>{f.money(g.base)}</Amt></em></span>
      <select value={g.to.pot} aria-label={`Pot for ${g.to.title}`} onChange={(e) => onPick(g, e.target.value)}><Opts list={[...pots.map((p) => [p.id, p.name]), [LEAVE, 'Leave out']]} /></select></div>
  )
}

export default function ImportSheet({ onClose }) {
  const M = useMoney(), { m, f, rates, claude, store, account, homeName, pickCurrency } = M
  const [step, setStep] = useState('home'), [file, setFile] = useState(null), [sorted, setSorted] = useState({}), [open, setOpen] = useState(''), [why, setWhy] = useState(''), [text, setText] = useState(''), [pass, setPass] = useState(''), [asking, setAsking] = useState(''), [far, setFar] = useState(false)
  const run = useRef(0), locked = useRef(null), pick = useRef(null), ai = claude === true, imports = store.profile?.imports || []
  const start = () => { run.current++; setFile(null); setSorted({}); setOpen(''); setFar(false); setStep('home') }
  const fail = (w) => { setWhy(w); setStep('fail') }

  // Read it, sort the names, then show what was found
  const take = async (read) => {
    const id = ++run.current, live = () => run.current === id
    setStep('reading')
    let x
    try { x = await read() } catch (e) {
      if (!live()) return
      if (/password/.test(e.why || '')) { setWhy(e.why); return setStep('password') }
      return fail(e.detail && !/JSON|undefined/.test(e.detail) ? e.detail : WHY[e.why] || WHY.open)
    }
    if (!live()) return
    const to = {}, ready = prepare(x, { m, rates, currency: f.main, sorted: to })
    if (ai && ready.groups.length && navigator.onLine !== false) {
      setStep('sorting')
      try { await sortWithAI(m, ready.groups, to, live) } catch { /* the app's own guesses stand */ }
      if (!live()) return
    }
    setFile(x); setSorted(to); setStep('check')
  }
  const choose = (list) => { const x = list?.[0]; if (!x) return; locked.current = x; setPass(''); take(() => readFile(x, { now: m.now, ai })) }
  const unlock = () => pass && take(() => readFile(locked.current, { now: m.now, ai, password: pass }))
  const paste = () => text.trim() && take(async () => fromText(text, 'pasted text', m.now))
  const set = (g, pot) => setSorted((s) => { const was = s[g.key] || g.to; return { ...s, [g.key]: { ...was, pot, category: pot === was.pot ? was.category : '', own: false, picked: true } } })
  const again = <div className="bs"><Btn onClick={start}>Choose another file</Btn></div>

  if (step === 'reading' || step === 'sorting' || step === 'saving') return (
    <Panel title={{ reading: 'Reading your file', sorting: 'Sorting the names', saving: 'Adding them' }[step]} onClose={onClose}>
      <Wait />{step === 'sorting' && <p>This can take a minute.</p>}
    </Panel>
  )
  if (step === 'fail') return <Panel title="That did not open" onClose={onClose}><p style={{ marginTop: 0 }}>{why}</p>{again}</Panel>
  if (step === 'password') return (
    <Panel title="That file has a password" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); unlock() }}>
        <F label="Password" first><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="off" autoFocus /></F>
        <p>{why === 'wrong password' ? 'That was not it. Try again.' : 'Banks often use your date of birth or part of your phone number.'} It is only used here, to open the file.</p>
        <div className="bs"><button className="btn"><Tx>Open it</Tx></button><Btn kind="o" onClick={start}>Cancel</Btn></div>
      </form>
    </Panel>
  )
  if (step === 'paste') return (
    <Panel title="Paste old payments" onClose={onClose}>
      <F label="One payment on each line" first><textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'3 Sep 2025 Rice 180\n5 Sep 2025 Fuel 400'} /></F>
      <div className="bs"><Btn onClick={paste}>Read it</Btn><Btn kind="o" onClick={start}>Cancel</Btn></div>
    </Panel>
  )
  if (step === 'home') return (
    <Panel title="Import history" onClose={onClose}>
      <label className="drop"><Ic k="file" s={26} /><b>Choose a file</b><span>CSV, Excel, PDF or a photo</span><input ref={pick} type="file" accept={ACCEPT} onChange={(e) => { choose(e.target.files); e.target.value = '' }} /></label>
      <div className="bs"><Btn kind="o" onClick={() => setStep('paste')}>Paste text</Btn></div>
      <p>From another money app, your bank or mobile money, or a notebook. It goes into {account === 'personal' ? 'Personal' : homeName}. Your balances stay the same.</p>
      {imports.length > 0 && <div className="f"><span className="m">Imported</span><div className="rows" style={{ marginTop: 6 }}>{imports.map((x) => (
        <div key={x.id} className="r"><span className="g"><b>{x.name}</b><em>{x.count.toLocaleString('en-GB')} {x.count === 1 ? 'payment' : 'payments'}</em></span>
          <Btn kind={`s ${asking === x.id ? 'y' : 'o'}`} onClick={() => { if (asking !== x.id) return setAsking(x.id); setAsking(''); M.removeImport(x.id) }}>{asking === x.id ? 'Take them out?' : 'Remove'}</Btn></div>
      ))}</div></div>}
    </Panel>
  )

  const ready = prepare(file, { m, rates, currency: f.main, sorted: { ...sorted } }), l = ready.rows
  if (step === 'columns' || (step === 'check' && !l.length && !ready.dup && file.body?.length)) {
    const eg = (i) => file.body.find((r) => r[i])?.[i] || '', opts = [['-1', 'None'], ...file.head.map((x, i) => [String(i), (x || `Column ${i + 1}`) + (eg(i) ? `, ${String(eg(i)).slice(0, 18)}` : '')])]
    const col = (k, label) => <Select label={label} value={String(file.map[k] ?? -1)} onChange={(v) => setFile((x) => ({ ...x, map: { ...x.map, [k]: +v, ...(k === 'amt' && +v >= 0 ? { out: -1, inn: -1 } : (k === 'out' || k === 'inn') && +v >= 0 ? { amt: -1 } : {}) } }))} list={opts} />
    return (
      <Panel title="Pick the columns" onClose={onClose}>
        {col('date', 'Date')}{col('amt', 'Amount')}<div className="g2">{col('out', 'Money out')}{col('inn', 'Money in')}</div>{col('title', 'Name')}{col('cat', 'Category')}
        <p>{l.length ? many(l.length, 'payment') + ' found.' : 'Nothing found with these yet.'}</p>
        <div className="bs"><Btn onClick={() => (l.length ? setStep('check') : M.say('Pick a date and an amount'))}>Done</Btn><Btn kind="o" onClick={start}>Cancel</Btn></div>
      </Panel>
    )
  }
  if (!l.length) return (
    <Panel title={ready.dup ? 'Nothing new' : 'No payments found'} onClose={onClose}>
      <p style={{ marginTop: 0 }}>{ready.dup ? `${ready.dup === 1 ? 'That payment is' : `All ${ready.dup} payments are`} already here.` : 'Each line needs a date and an amount.'}</p>{again}
    </Panel>
  )

  const sum = (rows) => rows.reduce((s, x) => s + x.base, 0), ask = ready.groups.filter((g) => !g.to.sure).sort((a, b) => b.base - a.base), fine = ready.groups.filter((g) => g.to.sure)
  const places = [...m.pots.map((p) => [p.id, p.name, potIcon(p)]), [LEAVE, 'Left out', 'swap']].map((x) => [...x, fine.filter((g) => g.to.pot === x[0])]).filter((x) => x[3].length)
  const had = m.tx.filter((t) => isImported(t.ref)).length, full = had + l.length > MOST_EVER
  const notes = [ready.dup && `${ready.dup} already here, so skipped.`, ready.bad && `${many(ready.bad, 'line')} had no date or amount.`, ready.over && `Only the newest ${MOST.toLocaleString('en-GB')} are taken from one file.`].filter(Boolean)
  const go = async () => {
    setStep('saving')
    const ok = await M.addImport(file.name, (id) => build(ready, { id, m, sorted: Object.fromEntries(ready.groups.map((g) => [g.key, g.to])) }))
    if (ok) onClose(); else setStep('check')
  }
  return (
    <Panel title={`${l.length.toLocaleString('en-GB')} ${l.length === 1 ? 'payment' : 'payments'}`} onClose={onClose}>
      <p style={{ margin: '-6px 0 14px' }}>{span(l)}, from {file.name}</p>
      <div className="box"><div className="fig n"><div>In<b><Amt>{f.money(sum(l.filter((x) => x.in)))}</Amt></b></div><div>Out<b><Amt>{f.money(sum(l.filter((x) => !x.in)))}</Amt></b></div></div></div>
      {notes.length > 0 && <p>{notes.join(' ')}</p>}
      {!ready.ownCurrency && <div className="lr" style={{ alignItems: 'center', marginTop: 10 }}><span className="m">Currency</span><CurPill c={file.currency || f.main} onClick={() => pickCurrency(file.currency || f.main, (currency) => setFile((x) => ({ ...x, currency })))} /></div>}
      {ask.length > 0 && <div className="f"><span className="m">Check {ask.length > 1 ? `these ${ask.length}` : 'this one'}</span><div className="rows" style={{ marginTop: 6 }}>{ask.slice(0, far ? 200 : 12).map((g) => <Group key={g.key} g={g} pots={m.pots} onPick={set} />)}</div>{ask.length > 12 && !far && <Lnk onClick={() => setFar(true)}>Show all {ask.length}</Lnk>}</div>}
      {places.length > 0 && <div className="f"><span className="m">Sorted</span><div className="rows" style={{ marginTop: 6 }}>{places.map(([k, n, ic, list]) => [
        <button type="button" key={k} className="r" aria-expanded={open === k} onClick={() => setOpen(open === k ? '' : k)}><Ic k={ic} /><span className="g"><b>{n}</b><em>{k === LEAVE ? 'Not added' : [...new Set(list.map((g) => g.to.title))].slice(0, 3).join(', ')}</em></span><span className="a n"><Amt>{f.money(sum(list))}</Amt></span></button>,
        ...(open === k ? list.slice(0, 200).map((g) => <Group key={g.key} g={g} pots={m.pots} onPick={set} />) : []),
      ])}</div></div>}
      {full && <p className="neg">That is more than the app can hold. It keeps {MOST_EVER.toLocaleString('en-GB')} imported payments, and you have {had.toLocaleString('en-GB')}.</p>}
      <div className="bs"><Btn onClick={go} disabled={full}>Import</Btn>{file.body && <Btn kind="o" onClick={() => setStep('columns')}>Columns</Btn>}</div>
    </Panel>
  )
}
