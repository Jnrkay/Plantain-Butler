// The first look round. Everything fades back except the thing being described, which stays live and can
// be tapped. Each section does this once per person: what they have seen is kept with their account.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { blank, due, mark, merge, nextStop, same, skip, words, DONE } from '../lib/tour'
import { useMoney } from './ctx'
import { calm } from './parts'

const FADE = 280, VEIL = 0.87
// While one stop hands over to the next, the old fade leaves exactly as fast as the new one arrives,
// so the rest of the screen never flickers
const HAND = Array.from({ length: 15 }, (_, i) => { const t = i / 14; return { opacity: (1 - (1 - VEIL) / (1 - VEIL * t)) / VEIL } })
const KEY = (id) => `pb-tips:${id}`
const read = (id) => { try { return JSON.parse(localStorage.getItem(KEY(id))) } catch { return null } }
const keep = (id, seen) => { try { localStorage.setItem(KEY(id), JSON.stringify(seen)) } catch { /* private mode */ } }
const shown = (el) => { const r = el?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0 }
const find = (at) => [...document.querySelectorAll(at)].find(shown)
export const AGAIN = 'pb-tips-again'
export const lookRound = () => window.dispatchEvent(new Event(AGAIN))

// Cuts the described thing out of the fade and puts the card beside it. False when it is no longer there.
function place(root, stop) {
  const veil = root.querySelector('.veil'), card = root.querySelector('.tcard'), nub = root.querySelector('.tnub'), P = root.getBoundingClientRect(), W = P.width, H = P.height, cw = card.offsetWidth, ch = card.offsetHeight
  if (!stop[0]) { card.style.transform = `translate(${(W - cw) / 2}px,${(H - ch) / 2}px)`; return true }
  const el = find(stop[0])
  if (!el) return false
  const q = el.getBoundingClientRect(), over = el.matches('.cta>button,[data-tip="quick"]') && el.nextElementSibling, sheet = el.closest('[data-tip="sheet"]')?.getBoundingClientRect()
  const g = el.matches('.nr,[data-tip="left"],[data-tip="cats"],[data-tip="days"],svg,.dl,.sp,.lnk,.cp,.ph .sq,label') ? 8 : 0
  const x = Math.max(0, q.left - P.left - g), y = Math.max(0, q.top - P.top - g), r = Math.min(W, q.right - P.left + g), b = Math.min(H, (over ? over.getBoundingClientRect().top : q.bottom) - P.top + g)
  const c = Math.max(0, Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, (b - y) / 2, (r - x) / 2)), d = over ? 0 : c
  const outer = sheet ? `M${sheet.left - P.left + 26} ${sheet.top - P.top}H${sheet.right - P.left - 26}a26 26 0 0 1 26 26V${H}H${sheet.left - P.left}V${sheet.top - P.top + 26}a26 26 0 0 1 26 -26Z` : `M0 0H${W}V${H}H0Z`
  veil.style.clipPath = `path(evenodd,"${outer}M${x + c} ${y}H${r - c}A${c} ${c} 0 0 1 ${r} ${y + c}V${b - d}A${d} ${d} 0 0 1 ${r - d} ${b}H${x + d}A${d} ${d} 0 0 1 ${x} ${b - d}V${y + c}A${c} ${c} 0 0 1 ${x + c} ${y}Z")`
  const under = b + 14 + ch < H - 12, above = y - 14 - ch > 12, mid = (x + r) / 2, cy = under ? b + 14 : above ? y - 14 - ch : H - ch - 16, cx = Math.max((W - Math.min(W, 480)) / 2 + 16, Math.min(W - (W - Math.min(W, 480)) / 2 - cw - 16, mid - cw / 2))
  card.style.transform = `translate(${cx}px,${cy}px)`
  nub.hidden = !under && !above
  nub.style.transform = `translate(${Math.max(14, Math.min(cw - 28, mid - cx - 7))}px,${under ? -6 : ch - 8}px) rotate(45deg)`
  return true
}
// Brings the described thing into view, with room for the card
function bring(root, stop) {
  const el = stop[0] && find(stop[0])
  if (!el || el.closest('.id-tabs,.pb-chat')) return
  const box = el.closest('[data-tip="sheet"]'), top = box ? box.getBoundingClientRect().top : 0, H = root.getBoundingClientRect().height, ch = root.querySelector('.tcard').offsetHeight, q = el.getBoundingClientRect()
  if (q.top >= top + 8 && q.bottom <= H - 100 && (q.bottom + ch + 30 <= H || q.top - ch - 30 >= 0)) return
  const by = q.top - top - (q.height + ch + 60 < H - top - 110 ? 90 : 24)
  if (box) box.scrollTop += by; else window.scrollBy(0, by)
}

function Layer({ tip, on, leaving, swap, onNext, onSkip, onList, onGone }) {
  const root = useRef(null), { stop, v, end, last, at, marks } = tip, one = marks === 1 && !end
  useLayoutEffect(() => {
    const el = root.current
    bring(el, stop)
    if (!place(el, stop)) { onGone(true); return }
    if (!calm()) {
      el.querySelector('.veil').animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE })
      el.querySelector('.tcard').animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: FADE + 60, easing: 'ease-out' })
    }
    // Someone who is typing keeps their keyboard
    if (!/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) el.querySelector('.tcard').focus({ preventScroll: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Follow the page as it scrolls, and leave when the thing itself goes
  useEffect(() => {
    if (leaving) return
    let f = requestAnimationFrame(function step() { if (root.current && !place(root.current, stop)) return onGone(true); f = requestAnimationFrame(step) })
    return () => cancelAnimationFrame(f)
  }, [leaving]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!leaving) return
    if (calm()) { onGone(); return }
    root.current.querySelector('.tcard').animate([{ opacity: 1 }, { opacity: 0 }], { duration: swap ? 110 : 200, fill: 'forwards' })
    const a = root.current.querySelector('.veil').animate(swap ? HAND : [{ opacity: 1 }, { opacity: 0 }], { duration: swap ? FADE : 220, fill: 'forwards' })
    a.onfinish = () => onGone()
  }, [leaving]) // eslint-disable-line react-hooks/exhaustive-deps
  const press = (fn) => () => { if (!leaving) fn() }
  return (
    <div ref={root} className={`mb tips ${end ? 'end' : ''} ${on === 'add' ? 'onsheet' : ''}`} inert={leaving ? '' : undefined}>
      <div className="veil" onClick={end ? undefined : press(onNext)} />
      <section className="tcard" role="dialog" aria-label={words(stop[1], v)} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); press(onSkip)() } }}>
        <i className="tnub" aria-hidden="true" />
        {!one && !end && <div className="tpr" role="img" aria-label={`${at + 1} of ${tip.of}`}>{Array.from({ length: marks }, (_, i) => <i key={i} className={i <= at ? 'on' : ''} />)}</div>}
        <h4>{words(stop[1], v)}</h4><p>{words(stop[2], v)}</p>
        <div className="tb">
          {end ? <><button type="button" onClick={press(onNext)}>Done</button><button type="button" className="k" onClick={press(onList)}>See everything</button></>
            : <>{last ? <span /> : <button type="button" onClick={press(onSkip)}>Skip</button>}<button type="button" className="k" onClick={press(onNext)}>{last ? 'Got it' : 'Next'}</button></>}
        </div>
      </section>
    </div>
  )
}

/* `on` is the section on screen, `v` the kind of pot it is, and `wait` is true while something else needs them */
export default function Tips({ on, v, wait }) {
  const { store, say, toast, go, setView, setSpent, close } = useMoney(), user = store.session?.user, id = user?.id, mine = user?.user_metadata?.tips
  const seen = useRef(null), fresh = useRef(false), timer = useRef(0), live = useRef({}), [layers, setLayers] = useState([]), [turn, setTurn] = useState(0)
  if (!seen.current) seen.current = merge(read(id), mine)
  live.current = { on, wait, toast }
  const now = layers.find((l) => !l.leaving)

  // Kept on the phone straight away and with the account a moment later, so another phone knows too
  const send = useCallback(async () => {
    clearTimeout(timer.current); timer.current = 0
    try { await supabase.auth.updateUser({ data: { tips: seen.current } }) } catch { /* goes up next time */ }
  }, [])
  const note = useCallback((next) => { seen.current = next; keep(id, next); clearTimeout(timer.current); timer.current = setTimeout(send, 1500) }, [id, send])
  useEffect(() => {
    const away = () => { if (document.visibilityState === 'hidden' && timer.current) send() }
    document.addEventListener('visibilitychange', away)
    return () => { document.removeEventListener('visibilitychange', away); if (timer.current) send() }
  }, [send])
  // Hear what the account says before showing anything: they may have been shown round on another phone
  const ask = useCallback(async () => {
    if (fresh.current) return
    try {
      const r = await Promise.race([supabase.auth.getUser(), new Promise((ok) => setTimeout(ok, 4000))]), theirs = r?.data?.user?.user_metadata?.tips
      if (!r?.data?.user) return
      const all = merge(seen.current, theirs)
      if (!same(all, theirs)) note(all); else { seen.current = all; keep(id, all) }
      fresh.current = true
    } catch { /* offline: go by what this phone knows */ }
  }, [id, note])

  const end = useCallback((swap = false) => setLayers((l) => l.map((x) => (x.leaving ? x : { ...x, leaving: true, swap }))), [])
  const show = (k, i) => {
    const t = nextStop(k, i, (at) => !!find(at))
    if (!t) { if (i > 0) note(mark(seen.current, k, DONE)); end(); return }
    note(mark(seen.current, k, t.last ? DONE : t.i + 1))
    setLayers((l) => [...l.map((x) => ({ ...x, leaving: true, swap: x.leaving ? x.swap : true })), { ...t, v, id: Date.now() + Math.random() }])
  }

  useEffect(() => {
    if (now && (now.k !== on || wait)) { if (now.k === 'add') setLayers([]); else end(); return }
    if (now || !on || wait || toast || !due(seen.current, on)) return
    let off = false
    const t = setTimeout(async () => {
      await ask()
      const n = live.current
      if (!off && n.on === on && !n.wait && !n.toast && due(seen.current, on)) show(on, seen.current.s[on] || 0)
    }, 600)
    return () => { off = true; clearTimeout(t) }
  }, [on, wait, !!toast, now?.id, turn]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const again = () => { fresh.current = true; note(blank(Date.now())); setLayers([]); close(); setView('pots'); setSpent(false); go({ tab: 'home' }); setTurn((n) => n + 1) }
    window.addEventListener(AGAIN, again)
    return () => window.removeEventListener(AGAIN, again)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const leave = (k) => { note(skip(seen.current, k)); end(); if (seen.current.off) say('Tips are off. Turn them on in Settings.') }
  return createPortal(layers.map((l) => (
    <Layer key={l.id} tip={l} on={l.k} leaving={l.leaving} swap={l.swap} onNext={() => show(l.k, l.i + 1)} onSkip={() => leave(l.k)} onList={() => { end(); go({ page: 'features' }) }}
      onGone={() => setLayers((x) => x.filter((y) => y.id !== l.id))} />
  )), document.body)
}
