import { useState } from 'react'
import { Icon } from '../components/ui'
import { Ic } from './icons'
import { Tx } from './parts'

// Names sit beside the icons until someone has found their way around: ten taps, over three tabs
const KEY = 'pb-nav'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const known = (o) => { const v = Object.values(o || {}); return v.length > 2 && v.reduce((a, n) => a + n, 0) >= 10 }
function useTaps(bar) {
  const [taps, setTaps] = useState(() => read()[bar] || {})
  return [known(taps), (k) => { const all = read(), mine = { ...(all[bar] || {}), [k]: (all[bar]?.[k] || 0) + 1 }; try { localStorage.setItem(KEY, JSON.stringify({ ...all, [bar]: mine })) } catch { /* ignore */ } setTaps(mine) }]
}
// The bar is only as wide as what is in it. The space between icons shrinks before the bar can touch the edges.
const Bar = ({ label, kind, bare, n, children }) => <div className="mb"><nav className={`id-tabs pb-tabbar ${kind} ${bare ? 'bare' : ''}`} style={{ '--n': n }} aria-label={label}>{children}</nav></div>

const TABS = [['home', 'Home', 'home'], ['up', 'Coming up', 'cal'], ['review', 'Review', 'inbox'], ['butler', 'Butler', 'chat']]
export function MainNav({ tab, onTab, onAdd, waiting }) {
  const [bare, hit] = useTaps('main')
  return (
    <Bar label="Main" kind="main" bare={bare} n={TABS.length + 1}>
      {TABS.map(([k, l, i]) => <button type="button" key={k} data-tip={k} className={tab === k ? 'on' : ''} aria-label={k === 'review' && waiting ? `${l}, ${waiting} waiting` : l} aria-current={tab === k ? 'page' : undefined} onClick={() => { hit(k); onTab(k) }}><Ic k={i} s={20} />{tab === k && !bare && <Tx>{l}</Tx>}{k === 'review' && waiting > 0 && <i><Tx>{waiting > 99 ? 99 : waiting}</Tx></i>}</button>)}
      <button type="button" className="plus" onClick={onAdd} aria-label="Add"><Ic k="plus" s={20} /></button>
    </Bar>
  )
}
export function PotNav({ name, tabs, tab, onTab }) {
  const [bare, hit] = useTaps('pot')
  return (
    <Bar label={name} kind="p" bare={bare} n={tabs.length}>
      {tabs.map(([k, i, l]) => <button type="button" key={k} className={tab === k ? 'on' : ''} aria-label={l} aria-current={tab === k ? 'page' : undefined} onClick={() => { hit(k); onTab(k) }}><Icon name={`${i}@${tab === k ? 18 : 20}`} color="currentColor" />{tab === k && !bare && <Tx>{l}</Tx>}</button>)}
    </Bar>
  )
}
