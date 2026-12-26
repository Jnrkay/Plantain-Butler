/* The words, the tabs and the timing. The 3D picture lives in app.js and is told where to go from here. */
import {start} from './app.js'

const ORDER = ['wallets', 'pots', 'bills', 'home'], HOLD = {wallets: 4.6, pots: 4.8, bills: 5, home: 8} // seconds each section stays
const WORDS = { // the first section's words are in index.html
  pots: ['Split your<br>money into pots', "Put money aside for food, transport and home, and see what's left."],
  bills: ["Know what's due<br>before it's due", "See the date, the amount and if you're short."],
  home: ['Run your<br>home together', 'Share pots, bills and shopping with your household.'],
}
const $ = (q) => document.querySelector(q), body = document.body, stage = $('#stage'), calm = matchMedia('(prefers-reduced-motion: reduce)')
const asked = () => { const n = location.hash.slice(1); return ORDER.includes(n) ? n : null }

/* one full copy of the page per section, stacked. Only the current one shows, except while the wall is moving. */
const layers = {wallets: $('.page')}
for (const name of ORDER.slice(1)) {
  const el = layers[name] = layers.wallets.cloneNode(true); el.dataset.ink = name === 'home' ? 0 : 1; el.hidden = true; el.querySelector('h1').innerHTML = WORDS[name][0]; el.querySelector('main p').textContent = WORDS[name][1]; $('#hint').before(el)
}
for (const name of ORDER) { const el = layers[name]; el.querySelectorAll('[data-go]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.go === name)); el.bar = el.querySelector(`[data-go=${name}] i`) }

let at = asked() || 'wallets', engine = null, next = null, playing = !calm.matches, held = 0, stretch = 1, focused = false
const mask = (cut) => { for (const n of ORDER) { const el = layers[n], show = cut ? !!cut[n] : n === at; if (el.hidden === show) el.hidden = !show; el.style.clipPath = cut && show ? `path("${cut[n]}")` : '' } }
const seen = () => ORDER.map((n) => layers[n]).find((el) => !el.hidden) // every copy is laid out the same, so any visible one will do for measuring
const WALL = {wallets: '#005250', pots: '#eeefe0', bills: '#ffb200', home: '#0d2f2b'}, bar = $('meta[name=theme-color]') // the browser's own bars match the wall
function current() { body.dataset.scene = at; bar.content = body.style.backgroundColor = document.documentElement.style.backgroundColor = WALL[at]; for (const n of ORDER) { layers[n].inert = n !== at; layers[n].bar.style.transform = `scaleX(${n === at && !playing ? 1 : 0})` } }
function show(name, dir) {
  if (!engine) { next = name; return } if (name === at) { held = 0; return }
  const old = layers[at], focus = old.contains(document.activeElement) && document.activeElement, was = at
  at = name; held = 0; layers[was].bar.parentNode.offsetWidth; layers[name].hidden = false; current()
  if (focus) (layers[name].querySelector(focus.dataset.go ? `[data-go=${focus.dataset.go}]` : '.' + focus.className) || layers[name].querySelector('button')).focus({preventScroll: true})
  layers[name].hidden = true; engine.go(name, dir || (ORDER.indexOf(name) > ORDER.indexOf(was) ? 1 : -1))
}
const step = (d) => show(ORDER[(ORDER.indexOf(at) + d + 4) % 4], d)
function pick(name, dir) { stretch = 1.8; show(name, dir); try { history.replaceState(null, '', '#' + name) } catch (e) { /* the frame may refuse */ } } // someone chose this one, so give them longer
function toggle() { playing = !playing; held = 0; stretch = 1; body.classList.toggle('stopped', !playing); document.querySelectorAll('.play').forEach((b) => b.setAttribute('aria-label', playing ? 'Pause' : 'Play')); current() }

const ui = {
  first: at, mask, ctaBottom: () => seen().querySelector('.cta').getBoundingClientRect().bottom, bottom: () => seen().clientHeight,
  busy() { held = Math.min(held, .5) }, // someone is playing with the house: don't move on
  tick(dt) { if (!playing || focused) return; held += dt; const t = HOLD[at] * stretch; layers[at].bar.style.transform = `scaleX(${Math.min(1, held / t)})`; if (held >= t) { stretch = 1; step(1) } },
}

/* the moving edge can pass under a finger mid-tap, so tabs are found by where the tap landed */
document.addEventListener('click', (e) => {
  const inside = (b) => { const r = b.getBoundingClientRect(); return e.detail && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }
  const b = e.target.closest?.('nav button') || !e.target.closest?.('a') && [...seen().querySelectorAll('nav button')].find(inside); if (!b) return
  b.dataset.go ? pick(b.dataset.go) : toggle()
})
document.addEventListener('focusin', (e) => { focused = e.target.matches(':focus-visible') && !e.target.matches('.play') }); document.addEventListener('focusout', () => { focused = false })
addEventListener('hashchange', () => { const n = asked(); if (n && n !== at) show(n) })
/* swipe on phones. On Home a drag spins the house, so there only a swipe over the words counts. */
let from = null
stage.addEventListener('pointerdown', (e) => { from = e.pointerType !== 'mouse' && (at !== 'home' || e.clientY < ui.ctaBottom()) ? {x: e.clientX, y: e.clientY} : null })
stage.addEventListener('pointerup', (e) => { if (!from) return; const x = e.clientX - from.x, y = e.clientY - from.y; from = null; if (Math.abs(x) > 40 && Math.abs(x) > 1.4 * Math.abs(y)) { const d = x < 0 ? 1 : -1; pick(ORDER[(ORDER.indexOf(at) + d + 4) % 4], d) } })

if (!playing) { playing = true; toggle() }
mask(null); current()
start(ui).catch((e) => { console.error(e); return null }).then((live) => {
  const poster = $('#poster')
  if (live) { $('#c').classList.add('ready'); setTimeout(() => poster?.remove(), 500) } else { // no 3D here: the same sections, with still pictures
    $('#c')?.remove(); poster?.remove(); const still = () => { const w = stage.clientWidth, h = stage.clientHeight, tall = w / h <= .8; stage.style.backgroundImage = `url(tex/f_${tall ? 'tall' : 'wide'}_${at}.webp)`; if (tall) { stage.style.backgroundSize = Math.max(w, h * .4622) * 1.1 + 'px auto'; stage.style.backgroundPosition = 'center top' } }; still(); addEventListener('resize', still)
    live = {go() { mask(null); still() }}; let last = 0; requestAnimationFrame(function loop(ms) { requestAnimationFrame(loop); ui.tick(Math.min(.1, (ms - last) / 1000)); last = ms })
  }
  engine = live; if (next && next !== at) show(next)
})
