// Setup: wallets, pots and how the money is split. Everyone goes through it once. Anything the
// account already has is filled in, and finishing only adds to it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BASE, KIND, PRESETS, formatter, many, newPot, newWallet, plain, r2, symbolOf } from '../lib/money'
import { supabase } from '../lib/supabase'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Btn, CurPill, F, Lnk, NumInput, Select, Suggest, Tx, calm, example, forgetFigures, numberOf } from './parts'
import { CurrencySheet, Panel } from './MoneySheets'
import { DOLLAR_WALLET, WALLET_KINDS, potIdeas, uniqueName, walletIdeas } from './ideas'
import { PIX, WALLET_COLORS, createArt } from './setupArt'

const Glyph = ({ k, z = 54 }) => (
  <svg className="px" viewBox="0 0 90 90" width={z} height={z} aria-hidden="true">
    {(PIX[k] || PIX.own).split('|').map((r, y) => [...r].map((c, x) => <rect key={`${x}-${y}`} x={x * 10 + 1} y={y * 10 + 1} width="8" height="8" className={c === '#' ? 'l' : c === 'o' ? 'l e' : ''} />))}
  </svg>
)
// Faders follow a square curve, so small amounts still have room to move
const level = (v, T) => (T > 0 && v > 0 ? Math.max(3, Math.sqrt(Math.min(1, v / T)) * 100) : 0)
const short = (v) => (v >= 1e5 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v) : plain(Math.round(v)))
const notch = (T) => { const x = T / 150, m = 10 ** Math.floor(Math.log10(x || 1)); return Math.max(1, [1, 2, 5, 10].map((k) => k * m).find((v) => v >= x) || m) }
let n = 0
const row = (x) => ({ key: `r${n++}`, name: '', kind: '', cur: BASE, b: '', ...x })
const walletName = (x) => x.name.trim() || (x.kind === 'Bank' ? 'Bank' : 'Wallet')

/* Gold bars grow up the screen with the page's own colour right behind them */
async function sweep(middle) {
  if (calm()) return middle()
  const N = 13, box = document.createElement('div'), e = document.createElement('div')
  box.className = 'mb'; e.className = 'id-wipe'
  for (let i = 0; i < N * 2; i++) e.append(document.createElement('i'))
  box.append(e); document.body.append(box)
  const all = [...e.children], grow = (l, wait) => Promise.all(l.map((x, i) => x.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 400, delay: wait + (N - 1 - i) * 15, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' }).finished))
  grow(all.slice(0, N), 0)
  await grow(all.slice(N), 160)
  middle()
  requestAnimationFrame(() => requestAnimationFrame(() => box.remove()))
}

export default function Setup({ leave, onDone, signOut, knownName, facts }) {
  const { store, account, f: baseF, say, householdId, m } = useMoney()
  const [step, setStep] = useState(leave ? 2 : 0), [kind, setKind] = useState(account), [ghost, setGhost] = useState(null), [busy, setBusy] = useState(false), [sheet, setSheet] = useState(null), [name, setName] = useState('')
  const [main, setMain] = useState(store.settings?.main || BASE)
  const [wallets, setWallets] = useState([]), [pots, setPots] = useState([]), [split, setSplit] = useState({}), [touched, setTouched] = useState(false), [sel, setSel] = useState('')
  const root = useRef(null), canvas = useRef(null), art = useRef(null)
  const rates = baseF.rates, f = formatter({ main, rates })
  const shared = m.pots.length > 0 // someone in this account has already chosen the pots

  // Whatever the account already has is the starting point
  useEffect(() => {
    setWallets(m.wallets.length ? m.wallets.map((w) => row({ id: w.id, name: w.name, cur: w.currency, b: w.balance ? String(w.balance) : '', was: w })) : [row({ kind: 'Bank' }), row({ name: 'MTN MoMo' }), row({ name: 'Cash' })])
    setPots(m.pots.length ? m.pots.filter((p) => p.kind !== 'other').map((p) => ({ k: p.id, kind: p.kind, name: p.name, was: p })) : facts.supplies ? [{ k: 'supplies', kind: 'supplies', name: KIND.supplies.n, locked: true }] : [])
    setSplit({}); setTouched(false); setMain(store.settings?.main || BASE)
  }, [`${householdId}|${m.pots.length}|${m.wallets.length}`]) // eslint-disable-line react-hooks/exhaustive-deps

  const toMain = (x) => (numberOf(x.b) * rates[x.cur]) / rates[main], total = r2(wallets.reduce((s, x) => s + toMain(x), 0))
  const fillable = pots.filter((p) => !p.was), used = r2(fillable.reduce((s, p) => s + (split[p.k] || 0), 0)), rest = Math.max(0, r2(total - used)), cur = fillable.find((p) => p.k === sel) || fillable[0]

  /* the picture */
  const picture = ['flow', 'who', 'bars'][step] || 'off'
  useEffect(() => { art.current = createArt(canvas.current); return () => art.current.stop() }, [])
  const draw = () => {
    const el = root.current?.querySelector('[data-art]'), a = root.current?.getBoundingClientRect(), r = el?.getBoundingClientRect()
    art.current?.show({ picture, kind, values: wallets.map((x) => numberOf(x.b) * rates[x.cur]), box: r && [r.top - a.top, r.bottom - a.top] })
  }
  useLayoutEffect(draw)
  useEffect(() => { window.addEventListener('resize', draw); return () => window.removeEventListener('resize', draw) })
  useEffect(() => {
    const h = document.documentElement, meta = document.querySelector('meta[name="theme-color"]')
    h.classList.add('pb-dark'); meta?.setAttribute('content', '#0b1816')
    return () => { h.classList.remove('pb-dark'); meta?.setAttribute('content', '#eeefe0') }
  }, [])

  /* moving between steps: the old words fade out while the new ones fade in */
  const go = (to) => {
    const old = root.current?.querySelector('.su')
    if (old && !calm()) { const c = old.cloneNode(true); c.querySelectorAll('[data-art]').forEach((x) => x.removeAttribute('data-art')); setGhost(c.outerHTML); setTimeout(() => setGhost(null), 170) }
    setStep(to)
  }
  const next = async () => {
    if (busy) return
    if (step === 1) {
      if (!knownName && name.trim()) supabase.auth.updateUser({ data: { name: name.trim() } }).catch(() => {})
      setBusy(true)
      try { if (kind !== account) await store.openAccount(kind); else await store.refresh() } catch { setBusy(false); return say('Connect to the internet first') }
      setBusy(false)
      // The chosen account may already be set up on another phone
      if (store.current().settings?.setupAt) return
    }
    if (step === 2 && !wallets.length) return say('Add a wallet first')
    if (step === 3) {
      if (!pots.length) return say('Pick a pot first')
      if (shared) return finish()
      if (!touched) suggest()
    }
    if (step === 4) return finish()
    go(step + 1)
  }
  const suggest = () => {
    const want = (p) => (p.kind === 'supplies' && facts.budget ? facts.budget : KIND[p.kind].want || 800), W = fillable.reduce((s, p) => s + want(p), 0), st = notch(total)
    setSplit(Object.fromEntries(fillable.map((p) => [p.k, total > 0 && W ? Math.floor((total * 0.85 * want(p)) / W / st) * st : 0])))
  }
  const put = (k, v, typed) => {
    const room = r2(total - used + (split[k] || 0))
    if (v > room && typed) say(`Only ${symbolOf(main)}${plain(room)} left`)
    setSplit({ ...split, [k]: Math.max(0, Math.min(room, r2(v))) }); setSel(k); setTouched(true)
  }
  const finish = () => sweep(() => {
    const at = new Date().toISOString(), live = store.current(), have = new Set(live.pots.map((p) => p.id))
    const keep = wallets.filter((x) => x.was || x.name.trim() || numberOf(x.b)), list = keep.length ? keep : [row({ name: 'Cash' })]
    store.update('wallets', (l) => [
      ...l.map((w) => {
        const x = list.find((y) => y.id === w.id)
        if (!x || (x.cur === w.currency && walletName(x) === w.name && numberOf(x.b) === r2(Math.abs(x.was.balance)))) return w
        const moved = x.cur !== w.currency || numberOf(x.b) !== r2(Math.abs(x.was.balance))
        return { ...w, name: walletName(x), ...(moved ? { currency: x.cur, opening: r2(numberOf(x.b)), openedAt: at } : {}) }
      }),
      ...list.filter((x) => !x.was).map((x, i) => newWallet({ name: walletName(x), currency: x.cur, opening: r2(numberOf(x.b)), openedAt: at, sort: l.length + i })),
    ])
    const made = [...(live.pots.some((p) => p.kind === 'other') ? [] : [{ k: 'other', kind: 'other' }]), ...fillable].map((p, i) => {
      const b = r2((split[p.k] || 0) * rates[main]), x = { openedAt: at, opening: p.kind === 'other' ? 0 : b, plan: p.kind === 'other' ? 0 : b }
      return newPot(p.kind, householdId, p.kind === 'own' ? { ...x, name: p.name, sort: 50 + i } : x)
    })
    store.update('pots', (l) => [...l, ...made.filter((p) => !have.has(p.id))])
    const old = live.profile || {}, food = made.find((p) => p.kind === 'supplies')
    store.saveProfile({ ...store.defaultProfile, ...old, onboarded: true, name: old.name || knownName || name.trim(), ...(food && !old.monthlyBudget ? { monthlyBudget: Math.round(food.plan) } : {}) })
    store.saveSettings({ setupAt: at, main })
    forgetFigures()
    onDone()
  })

  const presets = PRESETS[kind].filter((k) => k !== 'other').filter((k) => !shared || !pots.some((p) => p.was && p.kind === k))
  const toggle = (k) => setPots((l) => {
    if (l.some((p) => p.k === k)) return l.filter((p) => p.k !== k || p.locked || p.was)
    const order = (p) => { const i = PRESETS[kind].indexOf(p.kind); return p.was ? -1 : i < 0 ? 50 : i }
    return [...l, { k, kind: k, name: KIND[k].n }].sort((a, b) => order(a) - order(b))
  })
  const canNext = !(step === 3 && !pots.length)
  const frame = (o) => (
    <div key={step} className={`su s${step}`}>
      <div className="sutop" role="group" aria-label={step ? `Step ${step} of ${shared ? 3 : 4}` : 'Setup'}><span />
        {leave ? <Lnk onClick={leave}>Leave</Lnk> : step === 0 ? <Lnk onClick={signOut}>Sign out</Lnk> : step === 1 && kind === 'household' ? <Lnk onClick={() => setSheet({ type: 'join' })}>Use a code</Lnk> : null}</div>
      {o.head}{o.art && <div className="art" data-art={picture} />}<div className="subody">{o.body}</div>
      <div className="bt">{step > (leave ? 2 : 0) && <button type="button" className="btn bk" onClick={() => go(step - 1)} aria-label="Back"><Ic k="back" s={20} /></button>}<button type="button" className="btn y" onClick={next} aria-disabled={!canNext || busy}><Tx>{busy ? 'One moment' : o.next || 'Next'}</Tx></button></div>
    </div>
  )

  let view
  if (step === 0) {
    view = frame({ art: true, next: 'Get started', body: <><h2>See what comes in, and how it goes out</h2><p>Add your wallets, split your money into pots, and get smart insights into your spending.</p>{facts.logged > 0 && <p>Your {many(facts.logged, 'purchase')}, stock and list are safe.</p>}</> })
  } else if (step === 1) {
    view = frame({ art: true, body: <><h2 id="whoh">Who is this for?</h2>
      <div className="rds" role="radiogroup" aria-labelledby="whoh">{[['household', 'Household', 'Shared with the people you live with'], ['personal', 'Personal', 'Only you can see it']].map(([k, t, d]) => <button type="button" key={k} className="rd2" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}><span className="g"><b>{t}</b><em>{d}</em></span><i /></button>)}</div>
      {knownName ? <p>You can add the other one later.</p> : <label className="who"><span className="l10">Your name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ama" autoComplete="given-name" maxLength={40} /></label>}</> })
  } else if (step === 2) {
    view = frame({
      art: true, head: <><div className="suh"><h2>Where your money is held</h2></div><div className="tot"><span className="nr"><span className="sy">{symbolOf(main)}</span><span>{plain(total)}</span></span><CurPill c={main} onClick={() => setSheet({ type: 'cur', value: main, pick: setMain })} /></div></>,
      body: <div className="wls">{wallets.map((x, i) => (
        <div key={x.key} className="wl"><button type="button" onClick={() => setSheet({ type: 'wallet', at: x.key })} aria-label={`Edit ${walletName(x)}`}><i style={{ background: WALLET_COLORS[i % 4] }} /><span className="g"><b>{walletName(x)}</b><em>{x.cur}</em></span></button>
          <NumInput value={x.b} onChange={(b) => setWallets(wallets.map((y) => (y.key === x.key ? { ...y, b } : y)))} aria-label={`${walletName(x)} balance in ${x.cur}`} /></div>
      ))}<button type="button" className="wl add" onClick={() => setSheet({ type: 'wallet' })}><Ic k="plus" s={18} /><b>Add a wallet</b></button></div>,
    })
  } else if (step === 3) {
    const tile = (k, kd, nm, on, note, off) => <button type="button" key={k} className={`pt2 ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => (off ? say(off) : toggle(k))}><Glyph k={kd} /><b>{nm}{note && <em>{note}</em>}</b></button>
    view = frame({
      next: shared ? 'Finish' : 'Next', head: <div className="suh"><h2>{shared ? 'Your pots' : 'Pick your pots'}</h2><p>{shared ? 'These are already shared with you. Add any that are missing.' : 'Pick at least one. Anything left goes in a pot called Everything else.'}</p></div>,
      body: <div className="pts">
        {pots.filter((p) => p.was).map((p) => tile(p.k, p.kind, p.name, true, '', 'Everyone in the household uses this one'))}
        {presets.map((k) => { const p = pots.find((x) => x.k === k); return tile(k, k, KIND[k].n, !!p, p?.locked ? facts.supplies : '', p?.locked && 'It holds your stock and shopping list') })}
        {pots.filter((p) => p.kind === 'own' && !p.was).map((p) => tile(p.k, 'own', p.name, true))}
        <button type="button" className="pt2 new2" onClick={() => setSheet({ type: 'pot' })}><Ic k="plus" s={26} /><b>Your own</b></button>
      </div>,
    })
  } else {
    view = frame({
      next: 'Finish', head: <div className="suh"><h2>Split your money</h2></div>,
      body: total > 0 && cur ? <>
        <div className="ro"><label><span className="l10">{cur.name}</span><span className="nr"><span className="sy">{symbolOf(main)}</span><NumInput value={split[cur.k] ? String(split[cur.k]) : ''} onChange={(v) => put(cur.k, numberOf(v), true)} aria-label={`${cur.name}, ${main}`} /></span></label></div>
        <div className="eq">{fillable.map((p) => <Fader key={p.k} name={p.name} v={split[p.k] || 0} T={total} on={p.k === cur.k} sym={symbolOf(main)} onPick={() => setSel(p.k)} onChange={(v) => put(p.k, v)} />)}
          <div className="fd rest"><span className="am">{short(rest)}</span><span className="tk"><i className="ln" /><i className="bk" style={{ height: `${level(rest, total)}%` }} /></span><span className="nm">Everything else</span></div></div>
        <div className="lr hint"><span>Drag a bar, or type an amount.</span><Lnk onClick={() => { setSplit({}); setTouched(true) }}>Clear</Lnk></div>
      </> : <div className="mt0"><Glyph k="other" z={90} /><b>Nothing to split yet</b><p>Add money to a wallet later, then fill your pots.</p></div>,
    })
  }

  return (
    <div className="mb setup" ref={root} onPointerMove={(e) => art.current?.point(e.clientX - root.current.getBoundingClientRect().left)} onPointerLeave={() => art.current?.point(-999)}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className={`stage ${step ? 'in' : ''}`}>{view}</div>
      {ghost && <div className="ghost" aria-hidden="true" ref={(e) => { if (e) { e.inert = true; e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }) } }} dangerouslySetInnerHTML={{ __html: ghost }} />}
      {sheet?.type === 'wallet' && <WalletEdit x={wallets.find((w) => w.key === sheet.at)} all={wallets} onClose={() => setSheet(null)} pick={(value, pick) => setSheet({ ...sheet, over: { value, pick } })}
        onSave={(x) => setWallets(x.key ? wallets.map((w) => (w.key === x.key ? x : w)) : [...wallets, row(x)])} onRemove={(x) => setWallets(wallets.filter((w) => w !== x))} />}
      {sheet?.type === 'pot' && <OwnPot account={kind} have={pots.map((p) => p.name)} onClose={() => setSheet(null)} onAdd={(nm) => setPots([...pots, { k: `own${n++}`, kind: 'own', name: nm }])} />}
      {sheet?.type === 'join' && <Join knownName={knownName} onClose={() => setSheet(null)} store={store} />}
      {(sheet?.type === 'cur' || sheet?.over) && <CurrencySheet value={(sheet.over || sheet).value} onPick={(sheet.over || sheet).pick} used={wallets.map((w) => w.cur)} onClose={() => setSheet(sheet.over ? { ...sheet, over: null } : null)} />}
    </div>
  )
}

function Fader({ name, v, T, on, sym, onPick, onChange }) {
  const track = useRef(null), held = useRef(false), st = notch(T)
  const move = (e) => { const b = track.current.getBoundingClientRect(), y = Math.max(0, Math.min(1, (b.bottom - e.clientY) / b.height)); onChange(y < 0.03 ? 0 : Math.round((T * y * y) / st) * st) }
  return (
    <div className={`fd ${on ? 'on' : ''}`} role="slider" tabIndex={0} aria-orientation="vertical" aria-label={name} aria-valuemin={0} aria-valuemax={Math.round(T)} aria-valuenow={Math.round(v)} aria-valuetext={`${sym}${plain(v)}`}
      onFocus={onPick} onKeyDown={(e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); onChange(v + d * st) } }}
      onPointerDown={(e) => { onPick(); if (e.target.closest('.tk')) { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e) } }} onPointerMove={(e) => held.current && move(e)} onPointerUp={() => { held.current = false }} onPointerCancel={() => { held.current = false }}>
      <span className="am">{short(v)}</span><span className="tk" ref={track}><i className="ln" /><i className="bk" style={{ height: `${level(v, T)}%` }} /></span><span className="nm">{name}</span>
    </div>
  )
}

function WalletEdit({ x, all, onClose, onSave, onRemove, pick }) {
  const { say } = useMoney(), [kind, setKind] = useState('Bank'), [name, setName] = useState(x?.name || ''), [cur, setCur] = useState(x?.cur || BASE), have = all.map((w) => w.name)
  const own = x || kind === 'Bank' || kind === 'Other', ideas = walletIdeas(x ? 'Bank' : kind, cur, have)
  const save = () => { const nm = own ? name.trim() : uniqueName(kind, have); if (!nm && !x) return say('Add a name first'); onSave(x ? { ...x, name: nm, cur } : { name: nm, cur, kind }); onClose() }
  return (
    <Panel title={x ? walletName(x) : 'Add a wallet'} onClose={onClose}>
      {!x && <Select first label="Wallet" value={kind} onChange={(v) => { setKind(v); setCur(DOLLAR_WALLET.test(v) ? 'USD' : BASE) }} list={WALLET_KINDS.map((k) => [k, k])} />}
      {own && <><F label="Name" first={!!x}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={example(ideas, 'Name')} autoComplete="off" maxLength={40} /></F><Suggest options={ideas} value={name} quiet={!!x?.name} onPick={(i) => setName(i.v)} /></>}
      <div className="lr" style={{ alignItems: 'center', marginTop: 14 }}><span className="m">Currency</span><CurPill c={cur} onClick={() => pick(cur, setCur)} /></div>
      <div className="bs"><Btn onClick={save}>{x ? 'Save' : 'Add'}</Btn>{x && !x.was && <Btn kind="o" onClick={() => { onRemove(x); onClose() }}>Remove</Btn>}</div>
    </Panel>
  )
}
function OwnPot({ account, have, onAdd, onClose }) {
  const { say } = useMoney(), [name, setName] = useState(''), ideas = potIdeas(account, have)
  return <Panel title="Your own pot" onClose={onClose}><F label="Name" first><input value={name} onChange={(e) => setName(e.target.value)} placeholder={example(ideas, 'Name')} maxLength={24} autoComplete="off" /></F><Suggest options={ideas} value={name} onPick={(x) => setName(x.v)} /><div className="bs"><Btn onClick={() => { if (!name.trim()) return say('Add a name first'); onAdd(name.trim()); onClose() }}>Add</Btn></div></Panel>
}
function Join({ knownName, onClose, store }) {
  const [code, setCode] = useState(''), [name, setName] = useState(knownName || ''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const join = async () => {
    if (code.replace(/[^A-Za-z0-9]/g, '').length < 6) return setMsg('The code has 6 letters.')
    setBusy(true); setMsg('')
    try {
      if (!(await store.canSwitch())) throw new Error('Connect to the internet first.')
      if (name.trim() && name.trim() !== knownName) await supabase.auth.updateUser({ data: { name: name.trim() } })
      const { data, error } = await supabase.rpc('join_household', { p_code: code })
      if (error) throw error
      if (data?.status === 'ok' || data?.status === 'already') { onClose(); return store.switchHousehold() }
      setMsg(data?.status === 'limit' ? 'Too many tries today. Try again tomorrow.' : 'That code did not work. Codes work once and last 7 days.')
    } catch (e) { setMsg(e.message || 'Could not join. Try again.') }
    setBusy(false)
  }
  return <Panel title="Join a household" onClose={onClose}><p style={{ marginTop: -6 }}>Ask someone in it for a code. They get one in Settings, under People.</p><F label="Your name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ama" maxLength={40} autoComplete="given-name" /></F><F label="Code"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="6 letters" autoComplete="off" autoCapitalize="characters" /></F>{msg && <p className="neg" role="alert">{msg}</p>}<div className="bs"><Btn onClick={join} disabled={busy}>{busy ? 'One moment' : 'Join'}</Btn></div></Panel>
}
