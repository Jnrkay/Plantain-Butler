// Payments read from texts. Nothing here counts until it is confirmed.
import { many, potIcon } from '../lib/money'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Amt, Btn, Lnk, None } from './parts'

const where = (r) => (r.dup ? 'Already logged?' : r.kind === 'swap' ? (r.wallet && r.to ? `${r.wallet.name} to ${r.to.name}` : 'Pick the wallets') : !r.wallet ? 'Pick a wallet' : r.kind === 'in' ? `Money in, ${r.wallet.name}` : [r.pot?.name, r.category].filter(Boolean).join(', '))

export default function Review() {
  const { f, inbox, open, go, account, switchTo } = useMoney(), { rows, elsewhere, link } = inbox, ready = rows.filter((r) => r.ready), other = account === 'personal' ? 'household' : 'personal'
  const say = (r) => (r.kind === 'swap' ? `${f.of(r.amount, r.currency)} moved` : r.kind === 'in' ? `${f.of(r.amount, r.currency)} added to ${r.wallet.name}` : `Added to ${r.pot.name}`)
  return (
    <>
      <div className="top" style={{ marginBottom: 10 }}><h2>Review</h2>{ready.length > 1 && <Lnk icon="ok" onClick={() => inbox.confirm(ready, `${ready.length} confirmed`)}>Confirm {ready.length}</Lnk>}</div>
      {rows.map((r) => (
        <div key={r.id} className="rv">
          <button type="button" className="rb" onClick={() => open('reviewItem', { id: r.id })} aria-label={`${r.title}, ${f.of(r.amount, r.currency)}, ${where(r)}. See details`}>
            <Ic k={r.kind === 'swap' ? 'swap' : r.kind === 'in' ? 'in' : potIcon(r.pot)} />
            <span className="g"><b>{r.title}</b><em className={r.dup || !r.wallet ? 'neg' : ''}>{where(r)}</em></span><b className="n">{r.kind === 'in' ? '+ ' : ''}<Amt>{f.of(r.amount, r.currency)}</Amt></b>
          </button>
          <button type="button" className={`go ${r.ready ? 'k' : ''}`} onClick={() => (r.ready ? inbox.confirm([r], say(r)) : open('reviewItem', { id: r.id }))} aria-label={`${r.ready ? 'Confirm' : 'Check'} ${r.title}`}><Ic k={r.ready ? 'ok' : 'next'} s={20} /></button>
        </div>
      ))}
      {!rows.length && (link ? <None title="All done">New payments show up here.</None> : <><None title="Nothing to review">Payments from your texts and bank apps show up here.</None><div className="bs"><Btn onClick={() => go({ page: 'texts' })}>Set up smart logging</Btn></div></>)}
      {elsewhere > 0 && <button type="button" className="aside" style={{ marginTop: 12 }} onClick={() => switchTo(other).then(() => go({ tab: 'review' }))}><span>{many(elsewhere, 'more', 'more')} in {other === 'personal' ? 'Personal' : 'Household'}</span><Ic k="next" s={18} /></button>}
      <div className="bs"><Btn kind="o" icon="paste" onClick={() => open('paste')}>Paste a text</Btn></div>
    </>
  )
}
