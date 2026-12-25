// Money in and out: gold in, red-orange out, over any period
import { useRef, useState } from 'react'
import { M, r2, ranges, series } from '../lib/money'
import { useMoney } from './ctx'
import { Amt, Lnk, Opts, Tx, calm } from './parts'
import { Tic } from './icons'

const H = 140
// A smooth line that never overshoots its points
function curve(p) {
  if (p.length < 2) return ''
  const n = p.length, d = [], m = []
  for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0])
  m[0] = d[0]; m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])
  return `M${p[0]}${p.slice(1).map((q, i) => { const h = (q[0] - p[i][0]) / 3; return `C${[p[i][0] + h, p[i][1] + m[i] * h, q[0] - h, q[1] - m[i + 1] * h, ...q].map(r2)}` }).join('')}`
}

export default function Report() {
  const { m, f, range, setRange } = useMoney()
  const [pick, setPick] = useState(-1), drag = useRef(false), plot = useRef(null)
  const list = ranges(m), rng = list.some((x) => x[0] === range) ? range : list[Math.min(list.length - 1, 2)][0]
  const s = series(m, rng), end = s[s.length - 1], one = s[pick] || (rng === '1' ? end : null)
  const I = one ? one.in : s.reduce((a, x) => a + x.in, 0), O = one ? one.out : s.reduce((a, x) => a + x.out, 0)
  const top = Math.max(1, ...s.flatMap((x) => [x.in, x.out])) * 1.08, y = (v) => 100 - (v / top) * 100
  const line = (k) => curve(s.map((x) => [x.x * 300, H - (x[k] / top) * H])), a = line('in'), b = line('out'), p = s[pick] || end
  const days = new Date(+m.now.slice(0, 4), +m.now.slice(5, 7), 0).getDate()
  const ticks = rng === '1' ? [1, 8, 15, 22, days].map((d) => [(d - 1) / (days - 1), d]) : s.length > 12 ? s.filter((x, i) => x.m === 0 || (!i && x.m < 7)).map((x) => [x.x, x.y]) : s.map((x) => [x.x, s.length > 7 ? M[x.m][0] : M[x.m]])
  const over = rng === '1' ? [] : s.filter((x) => x.out > x.in && x.in > 0).map((x) => x.label)
  const say = (x) => `${x.label}, in ${f.money(x.in)}, out ${f.money(x.out)}`
  const scrub = (e) => {
    const r = plot.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width
    setPick(s.reduce((k, q, i) => (Math.abs(q.x - x) < Math.abs(s[k].x - x) ? i : k), 0))
  }
  const onKey = (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (d) { e.preventDefault(); setPick(Math.max(0, Math.min(s.length - 1, (pick < 0 ? s.length - 1 : pick) + d))) }
  }
  return (
    <div className="cta"><div className="id-rep">
      <div className="lr" style={{ alignItems: 'center' }}>
        <span className="l10">Money in and out</span>
        <label className="tf"><Tx>{list.find((x) => x[0] === rng)?.[1]}</Tx><Tic k="chev" s={14} />
          <select aria-label="Period" value={rng} onChange={(e) => { setRange(e.target.value); setPick(-1) }}><Opts list={list} /></select></label>
      </div>
      <b className="hl n"><Amt>{f.round(Math.abs(I - O))}</Amt> {I >= O ? 'kept' : I ? 'overspent' : 'spent'}</b>
      <div className="io n"><span><u />In <b><Amt>{f.figure(I)}</Amt></b></span><span><u className="o" />Out <b><Amt>{f.figure(O)}</Amt></b></span></div>
      <div className="id-plot" ref={plot} role="slider" tabIndex={0} aria-label="Money in and out" aria-valuemin={0} aria-valuemax={s.length - 1} aria-valuenow={pick < 0 ? s.length - 1 : pick} aria-valuetext={say(p)}
        onKeyDown={onKey} onPointerDown={(e) => { drag.current = true; scrub(e) }} onPointerMove={(e) => { if (drag.current || e.pointerType === 'mouse') scrub(e) }}
        onPointerUp={() => { drag.current = false }} onPointerCancel={() => { drag.current = false }} onPointerLeave={() => { drag.current = false }}>
        <svg key={rng} className={calm() ? '' : 'draw'} viewBox={`0 0 300 ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb200" stopOpacity=".2" /><stop offset="1" stopColor="#ffb200" stopOpacity="0" /></linearGradient></defs>
          {[0, 0.5, 1].map((g) => <path key={g} className="gl" d={`M0 ${H * g}H300`} />)}
          {a && <><path d={`${a}L${end.x * 300} ${H}L${s[0].x * 300} ${H}Z`} fill="url(#gold)" /><path className="ln" d={a} /><path className="ln o" d={b} /></>}
        </svg>
        {s[pick] && <i className="vl" style={{ left: `${p.x * 100}%` }} />}
        <i className="pt" style={{ left: `${p.x * 100}%`, top: `${y(p.in)}%` }} /><i className="pt o" style={{ left: `${p.x * 100}%`, top: `${y(p.out)}%` }} />
      </div>
      <div className="xs">{ticks.map(([x, l], i) => <span key={i} style={{ left: `${x * 100}%` }}>{l}</span>)}</div>
      <div className="cap">
        {s[pick] ? <><span>{p.label}</span><Lnk onClick={() => setPick(-1)}>Show all</Lnk></> : <span>{over.length > 2 ? `You overspent in ${over.length} months.` : over.length ? `You overspent in ${over.join(' and ')}.` : ''}</span>}
      </div>
    </div></div>
  )
}
