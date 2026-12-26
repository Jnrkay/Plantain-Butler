import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CURRENCIES } from '../lib/currencies'
import { HIDDEN, M, at, curName } from '../lib/money'
import { Ic, Tic } from './icons'

export const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const EASE = 'cubic-bezier(.22,1,.36,1)'

/* Text whose letters sit in the exact middle of a pill or button */
export const Tx = ({ children }) => <span className="tx">{children}</span>

/* Hidden amounts are drawn as four small stars */
const Stars = () => (
  <span className="asts" aria-label="hidden">
    {[0, 1, 2, 3].map((i) => <svg key={i} className="ast" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5v17M2.6 5.75l14.8 8.5M17.4 5.75 2.6 14.25" /></svg>)}
  </span>
)
export const Amt = ({ children: s }) => {
  const i = String(s).indexOf(HIDDEN)
  return i < 0 ? s : <>{s.slice(0, i)}<Stars /></>
}

/* A figure whose digits roll to the new value */
const last = {}
export const forgetFigures = () => { for (const k in last) delete last[k] }
function roll(e, from, to) {
  const cut = (x) => { const i = x.search(/\d/); return i < 0 ? [x, ''] : [x.slice(0, i), x.slice(i)] }
  const [pre, b] = cut(to), a = cut(from)[1], n = Math.max(a.length, b.length)
  if (!a || !b) return
  const span = (cls, text) => { const s = document.createElement('span'); if (cls) s.className = cls; if (text != null) s.textContent = text; return s }
  const reels = [], cells = []
  e.textContent = pre
  for (let i = n; i > 0; i--) {
    const y = b[b.length - i], x = a[a.length - i], c = y ?? x, cell = span('rd')
    if (/\d/.test(c)) {
      const was = /\d/.test(x || '') ? +x : 0, hold = span('', c), reel = span('rs')
      hold.style.visibility = 'hidden'
      for (let d = 0; d < 10; d++) { const t = document.createElement('b'); t.textContent = d; reel.append(t) }
      cell.append(hold, reel); reels.push([reel, was, y == null ? was : +y])
    } else cell.textContent = c
    if (y == null || x == null) cells.push([cell, y == null])
    e.append(cell)
  }
  e.classList.add('rolling')
  let end = 0
  const go = (el, frames, duration, delay = 0) => { el.animate(frames, { duration, delay, easing: EASE, fill: 'both' }); end = Math.max(end, duration + delay) }
  reels.forEach(([el, f, t], i) => go(el, [{ transform: `translateY(${-f * 10}%)` }, { transform: `translateY(${-t * 10}%)` }], 620, i * 35))
  cells.forEach(([el, out]) => { const w = `${el.offsetWidth}px`; go(el, out ? [{ width: w, opacity: 1 }, { width: 0, opacity: 0 }] : [{ width: 0, opacity: 0 }, { width: w, opacity: 1 }], 380) })
  return end + 30
}
export function Roll({ k, children: text, className = '', style }) {
  const ref = useRef(null), hidden = text.includes(HIDDEN)
  useLayoutEffect(() => {
    const e = ref.current, was = last[k]
    last[k] = text
    if (hidden) return
    e.classList.remove('rolling')
    e.textContent = text
    if (was == null || was === text || was.includes(HIDDEN) || calm()) return
    const wait = roll(e, was, text)
    if (!wait) return
    const t = setTimeout(() => { e.classList.remove('rolling'); e.textContent = text }, wait)
    return () => clearTimeout(t)
  }, [k, text, hidden])
  return hidden ? <span key="h" className={className} style={style}><Amt>{text}</Amt></span> : <span key="n" ref={ref} className={className} style={style} />
}

/* Currency */
export const Flag = ({ c, w = 24 }) => <span className="fl" style={{ width: w }} dangerouslySetInnerHTML={{ __html: CURRENCIES[c]?.[2] || '' }} />
export const CurPill = ({ c, onClick }) => (
  <button type="button" className="cp" onClick={onClick} aria-label={`Currency, ${curName(c)}`}><Flag c={c} w={21} /><Tx>{c}</Tx><Tic k="chev" s={14} /></button>
)

/* Small building blocks */
export const Btn = ({ kind = '', icon, children, ...p }) => <button type="button" className={`btn ${kind}`} {...p}>{icon && <Ic k={icon} s={kind.includes('s') && icon === 'plus' ? 16 : 18} />}<Tx>{children}</Tx></button>
export const Lnk = ({ icon, next, children, ...p }) => <button type="button" className="lnk" {...p}>{icon && <Tic k={icon} />}<Tx>{children}</Tx>{next && <Tic k="next" />}</button>
export const Seg = ({ value, onChange, options, small, label }) => (
  <div className={`seg ${small ? 'sm' : ''}`} role="group" aria-label={label}>
    {options.map(([v, l]) => <button type="button" key={v} className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}><Tx>{l}</Tx></button>)}
  </div>
)
export const Sec = ({ title, children }) => <div className="sec"><h3>{title}</h3>{children}</div>
export const None = ({ title, children }) => <div className="none"><b>{title}</b>{children}</div>
export const Bar = ({ f }) => <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, (f || 0) * 100))}%` }} /></div>
export const Chip = ({ on, children, ...p }) => <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={!!on} {...p}><Tx>{children}</Tx></button>
export const Check = ({ on, onChange, children }) => <button type="button" className={`ck ${on ? 'on' : ''}`} aria-pressed={!!on} onClick={() => onChange(!on)}><span className="bx">{on && <Ic k="ok" s={14} />}</span>{children}</button>
export const Opts = ({ list }) => list.map(([v, l]) => <option key={v} value={v}>{l}</option>)

/* Form fields */
export const F = ({ label, children, first, tip }) => <label className="f" data-tip={tip} style={first ? { marginTop: 0 } : undefined}><span className="m">{label}</span>{children}</label>
export const Select = ({ label, value, onChange, list, first }) => <F label={label} first={first}><select value={value} onChange={(e) => onChange(e.target.value)}><Opts list={list} /></select></F>
// Numbers take commas as they are typed, and the cursor stays where it was
export const withCommas = (s) => {
  const [a, ...b] = String(s ?? '').replace(/[^\d.]/g, '').split('.')
  return a.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, ',') + (b.length ? `.${b.join('').slice(0, 2)}` : '')
}
export const numberOf = (s) => parseFloat(String(s ?? '').replace(/,/g, '')) || 0
export function NumInput({ value, onChange, className = '', ...p }) {
  const ref = useRef(null), back = useRef(null)
  useLayoutEffect(() => { if (back.current == null || document.activeElement !== ref.current) return; const at = Math.max(0, ref.current.value.length - back.current); ref.current.setSelectionRange(at, at); back.current = null })
  return (
    <input ref={ref} className={className} inputMode="decimal" autoComplete="off" placeholder="0" {...p} value={withCommas(value)}
      onChange={(e) => { back.current = e.target.value.length - e.target.selectionStart; onChange(withCommas(e.target.value)) }} />
  )
}
// The phone's own date picker, under a date we draw ourselves so it lines up on every phone
export function DateBox({ value, onChange, max, label }) {
  const d = value && at(value)
  return <span className="dbx"><span className={value ? '' : 'ph0'}>{d ? `${d.getDate()} ${M[d.getMonth()]} ${d.getFullYear()}` : 'Pick a date'}</span><Ic k="cal" s={18} /><input type="date" value={value || ''} max={max} onChange={(e) => onChange(e.target.value)} aria-label={label} /></span>
}
/* An entry box that knows the household: a real example in grey, and up to three taps under it */
export function Suggest({ options, value, onPick, quiet }) {
  const l = pickSuggestions(options, value)
  if (quiet || !l.length) return null
  return <div className="sgs">{l.map((x) => <button type="button" key={x.v} className="chip sg" onClick={() => onPick(x)}><Tx>{x.v}</Tx>{x.x && <em><Tx>{x.x}</Tx></em>}</button>)}</div>
}
export const example = (options, fallback = '') => options[0]?.v || fallback
function pickSuggestions(all, value) {
  const w = String(value || '').trim().toLowerCase(), q = w.replace(/[\d.,]+/g, '').trim(), seen = new Set()
  return all.filter((x) => { const k = x.v.toLowerCase(); if (seen.has(k) || k === w || (q && !k.includes(q))) return false; seen.add(k); return true })
    .sort((a, b) => (q ? b.v.toLowerCase().startsWith(q) - a.v.toLowerCase().startsWith(q) : 0)).slice(0, 3)
}

/* A short message at the bottom, with Undo when there is something to undo */
export function Toast({ toast, onDone }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!toast) return
    const a = requestAnimationFrame(() => setOn(true)), life = (toast.undo ? 5000 : 2600) - (Date.now() - toast.at)
    const t = setTimeout(() => setOn(false), life), done = setTimeout(onDone, life + 300)
    return () => { cancelAnimationFrame(a); clearTimeout(t); clearTimeout(done) }
  }, [toast]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!toast) return null
  return (
    <div className="mb"><div className={`id-toast ${on ? 'on' : ''}`} role="status">
      <span>{toast.text}</span>
      {toast.undo && <button type="button" onClick={() => { toast.undo(); onDone() }}><Tx>Undo</Tx></button>}
    </div></div>
  )
}
