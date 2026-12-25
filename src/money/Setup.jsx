// Setup: wallets, pots and how the money is split. Everyone goes through it once. Anything the
// account already has is filled in, and finishing only adds to it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BASE, KIND, PRESETS, curName, formatter, many, newPot, newWallet, plain, r2, symbolOf } from '../lib/money'
import { supabase } from '../lib/supabase'
import { forgetInvite, forgetJoined, invited, justJoined, markJoined } from '../lib/invite'
import { useMoney } from './ctx'
import { Ic, Tic } from './icons'
import { CURRENCIES } from '../lib/currencies'
import { statusBar } from '../lib/statusbar'
import { Flag, Lnk, NumInput, Suggest, Tx, calm, forgetFigures, numberOf } from './parts'
import { DOLLAR_WALLET, SAVING_WALLET, potIdeas, walletNames } from './ideas'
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
const row = (x) => ({ key: `r${n++}`, name: '', kind: '', cur: BASE, b: '', save: false, ...x })
const near = (e) => e?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
const intoView = (e) => e?.scrollIntoView({ block: 'end', behavior: calm() ? 'auto' : 'smooth' })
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
  requestAnimationFrame(() => requestAnimationFrame(() => { box.remove(); statusBar() }))
}

export default function Setup({ leave, onDone, signOut, knownName, named: hasName, facts }) {
  const { store, account, f: baseF, say, householdId, m, people, homeName } = useMoney()
  const [step, setStep] = useState(m.pots.length ? 'in' : leave || justJoined() ? 2 : invited() ? 1 : 0), [kind, setKind] = useState(account), [ghost, setGhost] = useState(null), [busy, setBusy] = useState(false), [open, setOpen] = useState(''), [name, setName] = useState('')
  const [main, setMain] = useState(store.settings?.main || BASE)
  const [wallets, setWallets] = useState([]), [pots, setPots] = useState([]), [split, setSplit] = useState({}), [touched, setTouched] = useState(false), [sel, setSel] = useState('')
  const root = useRef(null), canvas = useRef(null), art = useRef(null)
  const rates = baseF.rates, f = formatter({ main, rates })
  const shared = m.pots.length > 0 // someone in this account has already chosen the pots

  // Whatever the account already has is the starting point
  useEffect(() => {
    setWallets(m.wallets.length ? m.wallets.map((w) => row({ id: w.id, name: w.name, cur: w.currency, b: w.balance ? String(w.balance) : '', save: !!w.saves, was: w })) : [row({ kind: 'Bank' }), row({ name: 'MTN MoMo' }), row({ name: 'Cash' })])
    setPots(m.pots.length ? m.pots.filter((p) => p.kind !== 'other').map((p) => ({ k: p.id, kind: p.kind, name: p.name, was: p })) : facts.supplies ? [{ k: 'supplies', kind: 'supplies', name: KIND.supplies.n, locked: true }] : [])
    setSplit({}); setTouched(false); setMain(store.settings?.main || BASE)
  }, [`${householdId}|${m.pots.length}|${m.wallets.length}`]) // eslint-disable-line react-hooks/exhaustive-deps

  const toMain = (x) => (numberOf(x.b) * rates[x.cur]) / rates[main], total = r2(wallets.reduce((s, x) => s + toMain(x), 0)), free = r2(wallets.filter((x) => !x.save).reduce((s, x) => s + toMain(x), 0)) // savings wallets fill the Savings pot by themselves
  const named = pots.filter((p) => p.name.trim()), fillable = named.filter((p) => !p.was), used = r2(fillable.reduce((s, p) => s + (split[p.k] || 0), 0)), rest = Math.max(0, r2(free - used)), cur = fillable.find((p) => p.k === sel) || fillable[0]

  /* the picture */
  const picture = step === 'in' ? 'who' : ['flow', 'who', 'bars'][step] || 'off'
  useEffect(() => { art.current = createArt(canvas.current); return () => art.current.stop() }, [])
  const draw = () => {
    const el = root.current?.querySelector('[data-art]'), a = root.current?.getBoundingClientRect(), r = el?.getBoundingClientRect()
    art.current?.show({ picture, kind, values: wallets.map((x) => numberOf(x.b) * rates[x.cur]), box: r && [r.top - a.top, r.bottom - a.top] })
  }
  useLayoutEffect(draw)
  useEffect(() => { window.addEventListener('resize', draw); return () => window.removeEventListener('resize', draw) })
  useEffect(() => { statusBar(true); return () => statusBar(false) }, [])
  useEffect(() => { if (justJoined() && step === 2) { forgetJoined(); say('You have joined. Now add the wallets') } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* moving between steps: the old words fade out while the new ones fade in */
  const go = (to) => {
    const old = root.current?.querySelector('.su')
    if (old && !calm()) { const c = old.cloneNode(true); c.querySelectorAll('[data-art]').forEach((x) => x.removeAttribute('data-art')); setGhost(c.outerHTML); setTimeout(() => setGhost(null), 170) }
    setStep(to); setOpen('')
  }
  // Someone else already set this account up: there is nothing to fill in, only a hello
  const enter = () => {
    if (!hasName && !name.trim()) return say('Add your name first')
    if (!hasName) supabase.auth.updateUser({ data: { name: name.trim() } }).catch(() => {})
    sweep(() => {
      const n = {}; m.wallets.forEach((w) => { n[w.currency] = (n[w.currency] || 0) + 1 })
      store.saveSettings({ setupAt: new Date().toISOString(), main: store.settings?.setupAt ? main : Object.keys(n).sort((a, b) => n[b] - n[a])[0] || BASE })
      forgetJoined(); forgetFigures(); onDone()
    })
  }
  const next = async () => {
    if (busy) return
    if (step === 'in') return enter()
    if (step === 1) {
      if (!knownName && name.trim()) supabase.auth.updateUser({ data: { name: name.trim() } }).catch(() => {})
      setBusy(true)
      try { if (kind !== account) await store.openAccount(kind); else await store.refresh() } catch { setBusy(false); return say('Connect to the internet first') }
      setBusy(false)
      // The chosen account may already be set up on another phone
      if (store.current().settings?.setupAt) return
      if (store.current().pots.length) return go('in')
    }
    if (step === 2) {
      if (!wallets.length) return say('Add a wallet first')
      if (wallets.some((x) => x.save) && !pots.some((p) => p.kind === 'save')) toggle('save')
    }
    if (step === 3) {
      if (!named.length) return say('Pick a pot first')
      if (named.length < pots.length) setPots(named)
      if (shared) return finish()
      if (!touched) suggest()
    }
    if (step === 4) return finish()
    go(step + 1)
  }
  const suggest = () => {
    const want = (p) => (p.kind === 'supplies' && facts.budget ? facts.budget : KIND[p.kind].want || 800), W = fillable.reduce((s, p) => s + want(p), 0), st = notch(free)
    setSplit(Object.fromEntries(fillable.map((p) => [p.k, free > 0 && W ? Math.floor((free * 0.85 * want(p)) / W / st) * st : 0])))
  }
  const put = (k, v, typed) => {
    const room = r2(free - used + (split[k] || 0))
    if (v > room && typed) say(`Only ${symbolOf(main)}${plain(room)} left`)
    setSplit({ ...split, [k]: Math.max(0, Math.min(room, r2(v))) }); setSel(k); setTouched(true)
  }
  const finish = () => sweep(() => {
    const at = new Date().toISOString(), live = store.current(), have = new Set(live.pots.map((p) => p.id))
    const keep = wallets.filter((x) => x.was || x.name.trim() || numberOf(x.b)), list = keep.length ? keep : [row({ name: 'Cash' })]
    const fresh = list.filter((x) => !x.was).map((x, i) => [x, newWallet({ name: walletName(x), currency: x.cur, opening: r2(numberOf(x.b)), openedAt: at, sort: live.wallets.length + i })])
    store.update('wallets', (l) => [
      ...l.map((w) => {
        const x = list.find((y) => y.id === w.id)
        if (!x || (x.cur === w.currency && walletName(x) === w.name && numberOf(x.b) === r2(Math.abs(x.was.balance)))) return w
        const moved = x.cur !== w.currency || numberOf(x.b) !== r2(Math.abs(x.was.balance))
        return { ...w, name: walletName(x), ...(moved ? { currency: x.cur, opening: r2(numberOf(x.b)), openedAt: at } : {}) }
      }),
      ...fresh.map(([, w]) => w),
    ])
    const made = [...(live.pots.some((p) => p.kind === 'other') ? [] : [{ k: 'other', kind: 'other' }]), ...fillable].map((p, i) => {
      const b = r2((split[p.k] || 0) * rates[main]), x = { openedAt: at, opening: p.kind === 'other' ? 0 : b, plan: p.kind === 'other' ? 0 : b }
      return newPot(p.kind, householdId, p.kind === 'own' ? { ...x, name: p.name.trim(), sort: 50 + i } : x)
    })
    const saving = [...list.filter((x) => x.was).map((x) => [x, x.id]), ...fresh.map(([x, w]) => [x, w.id])], isSave = (p) => p.kind === 'save'
    if (saving.some(([x]) => x.save) && !live.pots.some(isSave) && !made.some(isSave)) made.push(newPot('save', householdId, { openedAt: at }))
    const into = live.pots.find(isSave) || made.find(isSave), savings = { ...(live.profile?.savings || {}) }
    saving.forEach(([x, id]) => { if (x.save) savings[id] ||= into.id; else delete savings[id] })
    store.update('pots', (l) => [...l, ...made.filter((p) => !have.has(p.id))])
    const old = live.profile || {}, food = made.find((p) => p.kind === 'supplies')
    store.saveProfile({ ...store.defaultProfile, ...old, onboarded: true, name: old.name || knownName || name.trim(), ...(Object.keys(savings).length || old.savings ? { savings } : {}), ...(food && !old.monthlyBudget ? { monthlyBudget: Math.round(food.plan) } : {}) })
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
  // A wallet that was added but never filled in goes away when another one is opened
  const kept = (x) => !x.fresh || x.name.trim() || numberOf(x.b)
  const show = (key) => { if (open === key) return; setWallets((l) => l.filter((x) => x.key === key || kept(x))); setOpen(key) }
  const nameless = pots.find((p) => p.kind === 'own' && !p.was && !p.name.trim())
  const rename = (k, name) => setPots((l) => l.map((p) => (p.k === k ? { ...p, name } : p)))
  const canNext = !(step === 3 && !named.length)
  const frame = (o) => (
    <div key={step} className={`su s${step === 'in' ? '1 sin' : step}`}>
      <div className="sutop" role="group" aria-label={step > 0 ? `Step ${step} of ${shared ? 3 : 4}` : 'Setup'}><span />
        {leave ? <Lnk onClick={leave}>Leave</Lnk> : step === 0 || step === 'in' ? <Lnk onClick={signOut}>Sign out</Lnk> : null}</div>
      {o.head}{o.art && <div className="art" data-art={picture} />}<div className="subody">{o.body}</div>
      <div className="bt">{step > (leave ? 2 : 0) && <button type="button" className="btn bk" onClick={() => go(step - 1)} aria-label="Back"><Ic k="back" s={20} /></button>}<button type="button" className="btn y" onClick={next} aria-disabled={!canNext || busy}><Tx>{busy ? 'One moment' : o.next || 'Next'}</Tx></button></div>
    </div>
  )

  let view
  if (step === 'in') {
    const others = people.filter((p) => !p.is_me).map((p) => (p.name || '').trim().split(/\s+/)[0] || p.email), called = homeName !== 'Household' && homeName !== 'Personal' ? homeName : ''
    const who = others.length > 2 ? `${others.slice(0, 2).join(', ')} and ${many(others.length - 2, 'other')}` : others.join(' and ')
    view = frame({ art: true, next: account === 'personal' ? 'Open it' : 'Open household', body: <><h2>{account === 'personal' ? 'Your account is ready' : `You are in${called ? `, welcome to ${called}` : ''}`}</h2>
      <p>{who ? `You share this household with ${who}. ` : ''}It is already set up with {many(m.pots.length, 'pot')} and {many(m.wallets.length, 'wallet')}, so there is nothing to fill in.</p>
      {!hasName && <label className="who"><span className="l10">Your name</span><input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && enter()} placeholder="Ama" autoComplete="given-name" maxLength={40} enterKeyHint="done" /></label>}</> })
  } else if (step === 0) {
    view = frame({ art: true, next: 'Get started', body: <><h2>See what comes in, and how it goes out</h2><p>Add your wallets, split your money into pots, and get smart insights into your spending.</p>{facts.logged > 0 && <p>Your {many(facts.logged, 'purchase')}, stock and list are safe.</p>}</> })
  } else if (step === 1) {
    view = frame({ art: true, body: <><h2 id="whoh">Who is this for?</h2>
      <div className="rds" role="radiogroup" aria-labelledby="whoh">{[['household', 'Household', 'Shared with the people you live with'], ['personal', 'Personal', 'Only you can see it']].map(([k, t, d]) => <div key={k} className="ri"><button type="button" className="rd2" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}><span className="g"><b>{t}</b><em>{d}</em></span><i /></button>{k === 'household' && kind === k && <Join name={knownName ? '' : name} store={store} />}</div>)}</div>
      {knownName ? <p>You can add the other one later.</p> : <label className="who"><span className="l10">Your name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ama" autoComplete="given-name" maxLength={40} /></label>}</> })
  } else if (step === 2) {
    view = frame({
      art: true, head: <><div className="suh"><h2>Where your money is held</h2></div><div className="tot"><span className="nr"><span className="sy">{symbolOf(main)}</span><span>{plain(total)}</span></span><CurSelect className="cp" value={main} onChange={setMain} label="Main currency"><Flag c={main} w={21} /><Tx>{main}</Tx><Tic k="chev" s={14} /></CurSelect></div></>,
      body: <div className="wls">{wallets.map((x, i) => (
        <WalletRow key={x.key} x={x} color={WALLET_COLORS[i % 4]} open={open === x.key} have={wallets.filter((y) => y !== x).map((y) => y.name)} onOpen={() => show(x.key)}
          onChange={(y) => setWallets(wallets.map((z) => (z.key === x.key ? { ...z, ...y } : z)))} onRemove={x.was ? null : () => setWallets(wallets.filter((y) => y !== x))} />
      ))}<button type="button" className="wl add" onClick={() => { const x = row({ fresh: true }); setWallets([...wallets.filter(kept), x]); setOpen(x.key) }}><Ic k="plus" s={18} /><b>Add a wallet</b></button></div>,
    })
  } else if (step === 3) {
    const tile = (k, kd, nm, on, note, off) => <button type="button" key={k} className={`pt2 ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => (off ? say(off) : toggle(k))}><Glyph k={kd} /><b>{nm}{note && <em>{note}</em>}</b></button>
    view = frame({
      next: shared ? 'Finish' : 'Next', head: <div className="suh"><h2>{shared ? 'Your pots' : 'Pick your pots'}</h2><p>{shared ? 'These are already shared with you. Add any that are missing.' : 'Pick at least one. Anything left goes in a pot called Everything else.'}</p></div>,
      body: <div className="pts">
        {pots.filter((p) => p.was).map((p) => tile(p.k, p.kind, p.name, true, '', 'Everyone in the household uses this one'))}
        {presets.map((k) => { const p = pots.find((x) => x.k === k); return tile(k, k, KIND[k].n, !!p, p?.locked ? facts.supplies : '', p?.locked && 'It holds your stock and shopping list') })}
        {pots.filter((p) => p.kind === 'own' && !p.was).map((p) => (
          <div key={p.k} className="pt2 on own1"><span className="lr"><Glyph k="own" /><button type="button" className="sq" onClick={() => setPots(pots.filter((y) => y !== p))} aria-label={`Remove ${p.name || 'this pot'}`}><Ic k="x" s={18} /></button></span>
            <input value={p.name} onChange={(e) => rename(p.k, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} placeholder="Name" aria-label="Pot name" autoFocus={!p.name} autoComplete="off" maxLength={24} enterKeyHint="done" /></div>
        ))}
        {nameless ? <div className="wide" ref={intoView}><Suggest options={potIdeas(kind, pots.map((p) => p.name))} value="" onPick={(x) => rename(nameless.k, x.v)} /></div>
          : <button type="button" className="pt2 new2" onClick={() => setPots([...pots, { k: `own${n++}`, kind: 'own', name: '' }])}><Ic k="plus" s={26} /><b>Your own</b></button>}
      </div>,
    })
  } else {
    view = frame({
      next: 'Finish', head: <div className="suh"><h2>Split your money</h2></div>,
      body: free > 0 && cur ? <>
        <div className="ro"><label><span className="l10">{cur.name}</span><span className="nr"><span className="sy">{symbolOf(main)}</span><NumInput value={split[cur.k] ? String(split[cur.k]) : ''} onChange={(v) => put(cur.k, numberOf(v), true)} aria-label={`${cur.name}, ${main}`} /></span></label></div>
        <div className="eq">{fillable.map((p) => <Fader key={p.k} name={p.name} v={split[p.k] || 0} T={free} on={p.k === cur.k} sym={symbolOf(main)} onPick={() => setSel(p.k)} onChange={(v) => put(p.k, v)} />)}
          <div className="fd rest"><span className="am">{short(rest)}</span><span className="tk"><i className="ln" /><i className="bk" style={{ height: `${level(rest, free)}%` }} /></span><span className="nm">Everything else</span></div></div>
        <div className="lr hint"><span>Drag a bar, or type an amount.</span><Lnk onClick={() => { setSplit({}); setTouched(true) }}>Clear</Lnk></div>
      </> : <div className="mt0"><Glyph k="other" z={90} /><b>Nothing to split yet</b><p>{total > 0 ? 'What you added is all in savings, so it is in that pot already.' : 'Add money to a wallet later, then fill your pots.'}</p></div>,
    })
  }

  return (
    <div className="mb setup" ref={root} onPointerMove={(e) => art.current?.point(e.clientX - root.current.getBoundingClientRect().left)} onPointerLeave={() => art.current?.point(-999)}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className={`stage ${step ? 'in' : ''}`}>{view}</div>
      {ghost && <div className="ghost" aria-hidden="true" ref={(e) => { if (e) { e.inert = true; e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }) } }} dangerouslySetInnerHTML={{ __html: ghost }} />}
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

// Currencies open in the phone's own list, so nothing slides over the page
const COMMON = ['GHS', 'USD', 'EUR', 'GBP', 'NGN', 'XOF']
const ALL = Object.keys(CURRENCIES).filter((c) => !COMMON.includes(c)).sort((a, b) => curName(a).localeCompare(curName(b)))
function CurSelect({ value, onChange, label, className, children }) {
  const opt = (c) => <option key={c} value={c}>{`${curName(c)}, ${c}`}</option>
  return <label className={`cus ${className}`}>{children}<select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}><optgroup label="Common">{COMMON.map(opt)}</optgroup><optgroup label="All">{ALL.map(opt)}</optgroup></select></label>
}

// Name, currency and balance are all typed right in the row. Tapping it shows a few names to pick from.
function WalletRow({ x, color, open, have, onOpen, onChange, onRemove }) {
  const typed = x.name.trim().toLowerCase(), names = walletNames(x.kind, have)
  const ideas = x.was || names.some((v) => v.toLowerCase() === typed) ? [] : names.filter((v) => v.toLowerCase().includes(typed)).slice(0, 8)
  const call = (name) => onChange({ name, ...(SAVING_WALLET.test(name) ? { save: true } : {}), ...(DOLLAR_WALLET.test(name) ? { cur: 'USD' } : {}) })
  return (
    <div className={`wl ${open ? 'op' : ''}`} onFocus={onOpen} onClick={onOpen}>
      <div className="w1">
        <i style={{ background: color }} />
        <span className="g"><input className="wn" value={x.name} onChange={(e) => call(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} placeholder={x.kind || 'Wallet name'} aria-label="Wallet name" autoFocus={x.fresh && !x.name} autoComplete="off" maxLength={40} enterKeyHint="done" />
          <CurSelect className="cu" value={x.cur} onChange={(cur) => onChange({ cur })} label={`${walletName(x)} currency`}><span>{x.cur}</span><Tic k="chev" s={11} />{x.save && <span>Savings</span>}</CurSelect></span>
        <NumInput value={x.b} onChange={(b) => onChange({ b })} aria-label={`${walletName(x)} balance in ${x.cur}`} />
      </div>
      {open && <div className="w2" ref={near}>
        {ideas.length > 0 && <div className="sgs">{ideas.map((v) => <button type="button" key={v} className="chip sg" onClick={() => call(v)}><Tx>{v}</Tx></button>)}</div>}
        <div className="lr"><button type="button" className={`ck ${x.save ? 'on' : ''}`} aria-pressed={x.save} onClick={() => onChange({ save: !x.save })}><span className="bx">{x.save && <Ic k="ok" s={14} />}</span>Savings or investment</button>{onRemove && <Lnk onClick={(e) => { e.stopPropagation(); onRemove() }}>Remove</Lnk>}</div>
      </div>}
    </div>
  )
}

// Joining someone else's household: the code is typed right under the choice it belongs to
function Join({ name, store }) {
  const [sent] = useState(invited), [on, setOn] = useState(!!sent), [code, setCode] = useState(sent), [msg, setMsg] = useState(sent ? 'Your invite code is in. Tap Join.' : ''), [busy, setBusy] = useState(false)
  const ready = code.length === 6
  const join = async (e) => {
    e.preventDefault()
    if (!ready) return setMsg('The code has 6 letters.')
    setBusy(true); setMsg('')
    try {
      if (!(await store.canSwitch())) throw new Error('Connect to the internet first.')
      if (name.trim()) await supabase.auth.updateUser({ data: { name: name.trim() } })
      const { data, error } = await supabase.rpc('join_household', { p_code: code })
      if (error) throw error
      if (data?.status !== 'limit') forgetInvite()
      if (data?.status === 'ok' || data?.status === 'already') { markJoined(); return store.switchHousehold() }
      setMsg(data?.status === 'limit' ? 'Too many tries today. Try again tomorrow.' : 'That code did not work. Codes work once and last 7 days.')
    } catch (x) { setMsg(x.message || 'Could not join. Try again.') }
    setBusy(false)
  }
  if (!on) return <button type="button" className="hc" onClick={() => setOn(true)}>Joining someone? <b>Use a code</b></button>
  return (
    <form className="jn" onSubmit={join}>
      <span><input value={code} onChange={(e) => { setCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6)); setMsg('') }} placeholder="6 letter code" aria-label="Household code" autoFocus={!sent} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go" />
        <button type="submit" className="btn y" aria-disabled={!ready || busy}><Tx>{busy ? 'One moment' : 'Join'}</Tx></button></span>
      {msg && <p role="alert">{msg}</p>}
    </form>
  )
}
