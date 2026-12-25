// Setting up payment texts: a private link, and the iPhone steps that use it
import { useEffect, useState } from 'react'
import { dayLabel, localDay, today } from '../lib/money'
import { nice } from '../lib/texts'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Btn, Sec, Tx } from './parts'
import { Back } from './rows'

export const ago = (t) => { const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 && localDay(t) === today() ? `today at ${new Date(t).toTimeString().slice(0, 5)}` : dayLabel(localDay(t), today()) }
const STEPS = [
  <>Open <b>Shortcuts</b> and tap <b>+</b>. If it asks you to describe a shortcut, tap <b>Edit</b>.</>,
  <>Tap <b>Automation</b>, then <b>Message</b>. Change Sender to <b>Message</b> and type <b>GHS</b> after "contains".</>,
  <>Tap the arrow next to "When I receive a message where". Turn <b>Automation</b> on and <b>Confirm Before Run</b> off.</>,
  <>In the same shortcut, search for <b>Get Contents of URL</b> and tap it. Paste your link into it.</>,
  <>Tap the arrow after the link. Set Method to <b>POST</b> and Request Body to <b>JSON</b>.</>,
  <>Add a <b>Text</b> field. Type <b>text</b> as its key. Tap its value, then <b>Select Variable</b>, then <b>Shortcut Input</b>.</>,
  <>Tap <b>ⓘ</b>, then <b>Privacy</b>. Check that <b>Allow Running When Locked</b> is on.</>,
]

export default function Texts() {
  const { inbox, say, open, m, householdId } = useMoney(), { link, autos, sources } = inbox, placed = sources.filter((s) => s.household_id), [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false)
  // While the steps are open, notice the first text by itself
  useEffect(() => { if (!link || link.last_at) return; const t = setInterval(() => { if (document.visibilityState === 'visible') inbox.load().catch(() => {}) }, 6000); return () => clearInterval(t) }, [link?.last_at, !link, inbox.load]) // eslint-disable-line react-hooks/exhaustive-deps
  const make = async () => { setBusy(true); try { setUrl(await inbox.newLink()); setSure(false) } catch { say('Connect to the internet first') } setBusy(false) }
  const copy = async () => { try { await navigator.clipboard.writeText(url); say('Link copied') } catch { say('Hold the link to copy it') } }
  const stop = async () => { try { await inbox.stopLink(); setUrl(''); setSure(false); say('Texts are off') } catch { say('Connect to the internet first') } }
  return (
    <>
      <div className="top"><Back /></div><h2>{link?.last_at ? 'Smart logging' : 'Set up smart logging'}</h2>
      <p className="lead">Your iPhone sends each MoMo and bank text here. You confirm it in Review.</p>
      {link && !url && <div className="rows" style={{ marginTop: 18 }}><div className="r"><Ic k={link.last_at ? 'ok' : 'inbox'} /><span className="g"><b>{link.last_at ? 'Working' : 'Waiting for the first text'}</b><em>{link.last_at ? `Last one ${ago(link.last_at)}` : `Link made ${ago(link.created_at)}`}</em></span></div></div>}
      {!link && !url && <div className="bs" style={{ marginTop: 18 }}><Btn onClick={make} disabled={busy}>{busy ? 'One moment' : 'Make my link'}</Btn></div>}
      {url && <div className="box" style={{ marginTop: 18 }}><span className="m">Your link</span><div className="url">{url}</div><div className="bs"><Btn onClick={copy}>Copy link</Btn></div><p>Keep it to yourself. It can only add to your Review. It cannot show anything.</p></div>}
      {(url || (link && !link.last_at)) && <><Sec title="On your iPhone" /><ol className="how">{STEPS.map((s, i) => <li key={i}><span className="no"><Tx>{i + 1}</Tx></span><span>{s}</span></li>)}</ol>
        <p className="lead">On iOS 26, start in the Automation tab instead. Pick Message, type GHS under Message Contains, choose Run Immediately, then do steps 4 to 6.</p>
        <div className="box" style={{ marginTop: 14 }}>{link?.last_at ? <b style={{ fontWeight: 500 }}>It works. The first text is in.</b> : <><b style={{ fontWeight: 500 }}>Test it</b><p style={{ marginTop: 2 }}>Ask someone to text you "GHS test". This box changes when it arrives. The test itself does not show up in Review.</p></>}</div></>}
      <Sec title="Without the shortcut" /><div className="rows"><button type="button" className="r" onClick={() => open('paste')}><Ic k="paste" /><span className="g"><b>Paste a text</b><em>Copy it from Messages, one or many</em></span><Ic k="next" s={18} /></button></div>
      {placed.length > 0 && <><Sec title="Where texts go" /><div className="rows">{placed.map((s) => <div key={s.source} className="r"><span className="g"><b>{s.label}</b><em>{s.household_id === householdId ? m.wallet(s.wallet_id)?.name || 'This account' : 'Your other account'}</em></span><Btn kind="s o" onClick={() => { inbox.unlink(s); say('I will ask next time') }}>Change</Btn></div>)}</div></>}
      {autos.length > 0 && <><Sec title="Confirmed for you" /><div className="rows">{autos.map((r) => <div key={r.key} className="r"><span className="g"><b>{r.title || nice(r.key.split(':')[1])}</b>{r.to_wallet_id && <em>Moved between wallets</em>}</span><Btn kind="s o" onClick={() => { inbox.stopRule(r); say('Stopped') }}>Stop</Btn></div>)}</div></>}
      <Sec title="What is kept" /><p className="lead" style={{ marginTop: 0 }}>The name, amount and date. A copy with the numbers cut short stays until you review it, then it is deleted. Codes and adverts are dropped. If the app does not know a bank's wording, Claude reads that text.</p>
      {link && <div className="bs">{sure ? <><Btn onClick={stop}>Turn off</Btn><Btn kind="o" onClick={() => setSure(false)}>Cancel</Btn></> : <><Btn kind="o" onClick={make} disabled={busy}>New link</Btn><Btn kind="o" onClick={() => setSure(true)}>Turn off</Btn></>}</div>}
      {link && !sure && !url && <p className="lead" style={{ marginTop: 8 }}>A new link replaces the old one. You then paste it into the shortcut again.</p>}
    </>
  )
}
