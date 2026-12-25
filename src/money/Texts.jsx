// Setting up payment texts: a private link, and the iPhone steps that use it
import { useEffect, useState } from 'react'
import { BASE, dayLabel, localDay, today } from '../lib/money'
import { readyLink } from '../lib/shortcuts'
import { nice } from '../lib/texts'
import { useMoney } from './ctx'
import { Ic } from './icons'
import { Btn, Lnk, Sec, Seg, Tx } from './parts'
import { Back } from './rows'

export const ago = (t) => { const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 && localDay(t) === today() ? `today at ${new Date(t).toTimeString().slice(0, 5)}` : dayLabel(localDay(t), today()) }
const LOCKED = <>Tap <b>ⓘ</b>, then <b>Privacy</b>. Check that <b>Allow Running When Locked</b> is on.</>, SEND = <>Tap the arrow after the link. Set Method to <b>POST</b> and Request Body to <b>JSON</b>.</>, NEW = <>Open <b>Shortcuts</b> and tap <b>+</b>. If it asks you to describe a shortcut, tap <b>Edit</b>.</>
const PREVIEWS = <>In iPhone <b>Settings</b>, open <b>Notifications</b> and set <b>Show Previews</b> to <b>Always</b> for those apps. A locked phone hides the amount otherwise.</>
const STEPS = {
  texts: (word) => [
    NEW,
    <>Tap <b>Automation</b>, then <b>Message</b>. Change Sender to <b>Message</b> and type <b>{word}</b> after "contains". It has to be a word every payment text has.</>,
    <>Tap the arrow next to "When I receive a message where". Turn <b>Automation</b> on and <b>Confirm Before Run</b> off.</>,
    <>In the same shortcut, search for <b>Get Contents of URL</b> and tap it. Paste your link into it.</>,
    SEND,
    <>Add a <b>Text</b> field. Type <b>text</b> on the left. On the right, tap <b>Select Variable</b>, then <b>Shortcut Input</b>.</>,
    LOCKED,
  ],
  alerts: () => [
    NEW,
    <>Tap <b>Automation</b>, then <b>Notification</b>. Add your bank, card and payment apps. Leave out Messages and chat apps.</>,
    <>Tap the arrow next to "When I receive a notification from". Turn <b>Automation</b> on and <b>Confirm Before Run</b> off.</>,
    <>In the same shortcut, search for <b>Get Contents of URL</b> and tap it. Paste your link into it.</>,
    SEND,
    <>Add three <b>Text</b> fields. On the left of each, type its name: <b>app</b>, <b>title</b> and <b>text</b>.</>,
    <>On the right of each, tap <b>Select Variable</b>, then <b>Notification</b>. Do not type there. All three now show a blue Notification.</>,
    <>Tap each blue Notification and pick the part it sends:<span className="kv"><b>app</b><span>App</span><b>title</b><span>Title</span><b>text</b><span>Body</span></span></>,
    LOCKED,
    PREVIEWS,
  ],
}
// With the ready-made shortcut, only what is different for each person is left
const SHORT = {
  texts: (word) => [
    <>Copy your link, then tap <b>Add shortcut</b> below. Paste the link when it asks.</>,
    <>Open the shortcut. Check the word after "contains". It should be <b>{word}</b>, or another word every payment text has.</>,
    <>Tap the arrow next to "When I receive a message where". Turn <b>Automation</b> on and <b>Confirm Before Run</b> off.</>,
  ],
  alerts: () => [
    <>Copy your link, then tap <b>Add shortcut</b> below. Paste the link when it asks.</>,
    <>Open the shortcut and choose your bank, card and payment apps. Leave out Messages and chat apps.</>,
    <>Tap the arrow next to "When I receive a notification from". Turn <b>Automation</b> on and <b>Confirm Before Run</b> off.</>,
    PREVIEWS,
  ],
}

export default function Texts() {
  const { inbox, say, open, m, householdId, claude } = useMoney(), { link, autos, sources } = inbox, placed = sources.filter((s) => s.household_id), [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), [way, setWay] = useState('texts'), [again, setAgain] = useState(false), [byHand, setByHand] = useState(false)
  // What their bank's texts are likely to say: the currency most of their wallets use, as banks write it
  const count = m.wallets.reduce((o, w) => ({ ...o, [w.currency]: (o[w.currency] || 0) + 1 }), {}), cur = Object.keys(count).sort((x, y) => count[y] - count[x])[0] || BASE, word = { USD: '$', GBP: '£', EUR: '€', CAD: '$', AUD: '$', INR: 'Rs' }[cur] || cur
  // Which of the two has already sent something in
  const alerts = sources.filter((s) => s.source.startsWith('app:')), works = way === 'alerts' ? alerts.length > 0 : sources.length > alerts.length || (!!link?.last_at && !alerts.length), ready = readyLink(way), short = ready && !byHand, steps = (short ? SHORT : STEPS)[way](word)
  // While the steps are open, notice the first text by itself
  useEffect(() => { if (!link || works) return; const t = setInterval(() => { if (document.visibilityState === 'visible') inbox.load().catch(() => {}) }, 6000); return () => clearInterval(t) }, [works, !link, inbox.load]) // eslint-disable-line react-hooks/exhaustive-deps
  const make = async () => { setBusy(true); try { setUrl(await inbox.newLink()); setSure(false) } catch { say('Connect to the internet first') } setBusy(false) }
  const copy = async () => { try { await navigator.clipboard.writeText(url); say('Link copied') } catch { say('Hold the link to copy it') } }
  const stop = async () => { try { await inbox.stopLink(); setUrl(''); setSure(false); say('Texts are off') } catch { say('Connect to the internet first') } }
  return (
    <>
      <div className="top"><Back /></div><h2>{link?.last_at ? 'Smart logging' : 'Set up smart logging'}</h2>
      <p className="lead">Your iPhone sends each payment here, from texts or from your apps. You confirm it in Review.</p>
      {link && !url && <div className="rows" style={{ marginTop: 18 }}><div className="r"><Ic k={link.last_at ? 'ok' : 'inbox'} /><span className="g"><b>{link.last_at ? 'Working' : 'Waiting for the first payment'}</b><em>{link.last_at ? `Last one ${ago(link.last_at)}` : `Link made ${ago(link.created_at)}`}</em></span></div></div>}
      {!link && !url && <div className="bs" style={{ marginTop: 18 }}><Btn onClick={make} disabled={busy}>{busy ? 'One moment' : 'Make my link'}</Btn></div>}
      {url && <div className="box" style={{ marginTop: 18 }}><span className="m">Your link</span><div className="url">{url}</div><div className="bs"><Btn onClick={copy}>Copy link</Btn></div><p>Keep it to yourself. It can only add to your Review. It cannot show anything.</p></div>}
      {link && <><Sec title="On your iPhone" /><Seg value={way} onChange={(v) => { setWay(v); setAgain(false); setByHand(false) }} label="Where payments come from" options={[['texts', 'Bank texts'], ['alerts', 'App alerts']]} />
        <p className="lead" style={{ marginTop: 0 }}>{way === 'texts' ? 'For banks and mobile money that text you.' : 'For banks, cards and wallets that notify you through their app. Needs iOS 27.'} You can set up both. A payment reported twice counts once.</p>
        {works && !url && !again ? <div className="rows" style={{ marginTop: 14 }}><div className="r"><Ic k="ok" /><span className="g"><b>{way === 'texts' ? 'Bank texts work' : 'App alerts work'}</b>{way === 'alerts' && <em>{[...new Set(alerts.map((s) => s.label))].slice(0, 3).join(', ')}</em>}</span><Lnk onClick={() => setAgain(true)}>Steps</Lnk></div></div> : <>
          {!url && <p className="lead">Use the link you already have. Copy it from your other shortcut, or make a new one below.</p>}
          <ol className="how" style={{ marginTop: 14 }}>{steps.map((s, i) => <li key={way + i}><span className="no"><Tx>{i + 1}</Tx></span><span>{s}</span></li>)}</ol>
          {ready && <div className="bs" style={{ marginTop: 14 }}>{!byHand && <a className="btn" style={{ textDecoration: 'none' }} href={ready} target="_blank" rel="noreferrer"><Tx>Add shortcut</Tx></a>}<Btn kind="o" onClick={() => setByHand(!byHand)}>{byHand ? 'Use the ready-made one' : 'Set up by hand'}</Btn></div>}
          {way === 'texts' && short && <p className="lead">Add shortcut needs iOS 27. On iOS 26, tap Set up by hand.</p>}
          {way === 'texts' && !short && <p className="lead">On iOS 26, start in the Automation tab instead. Pick Message, type {word} under Message Contains, choose Run Immediately, then do steps 4 to 6.</p>}
          <div className="box" style={{ marginTop: 14 }}>{works ? <b style={{ fontWeight: 500 }}>It works. The first one is in.</b> : <><b style={{ fontWeight: 500 }}>Test it</b><p style={{ marginTop: 2 }}>{way === 'texts' ? `Ask someone to text you "${word} test". This box changes when it arrives. The test itself does not show up in Review.` : 'Tap play in the shortcut. It should say Connected. The next payment alert then shows up in Review.'}</p></>}</div></>}</>}
      <Sec title="Without the shortcut" /><div className="rows"><button type="button" className="r" onClick={() => open('paste')}><Ic k="paste" /><span className="g"><b>Paste a text</b><em>Copy it from Messages, one or many</em></span><Ic k="next" s={18} /></button></div>
      {placed.length > 0 && <><Sec title="Where payments go" /><div className="rows">{placed.map((s) => <div key={s.source} className="r"><span className="g"><b>{s.label}{s.source.startsWith('app:') ? ' app' : ''}</b><em>{s.household_id === householdId ? m.wallet(s.wallet_id)?.name || 'This account' : 'Your other account'}</em></span><Btn kind="s o" onClick={() => { inbox.unlink(s); say('I will ask next time') }}>Change</Btn></div>)}</div></>}
      {autos.length > 0 && <><Sec title="Confirmed for you" /><div className="rows">{autos.map((r) => <div key={r.key} className="r"><span className="g"><b>{r.title || nice(r.key.split(':')[1])}</b>{r.to_wallet_id && <em>Moved between wallets</em>}</span><Btn kind="s o" onClick={() => { inbox.stopRule(r); say('Stopped') }}>Stop</Btn></div>)}</div></>}
      <Sec title="What is kept" /><p className="lead" style={{ marginTop: 0 }}>The name, amount and date. A copy with the numbers cut short stays until you review it, then it is deleted. Codes, adverts and chat apps are dropped. {claude === true ? 'If the app does not know a bank\'s wording, the AI reads that message.' : 'If the app does not know a bank\'s wording, it skips that message. With AI features on, it can read those too.'}</p>{claude !== true && <div className="bs"><Btn kind="o" onClick={() => open('claude')}>Turn on AI features</Btn></div>}
      {link && <div className="bs">{sure ? <><Btn onClick={stop}>Turn off</Btn><Btn kind="o" onClick={() => setSure(false)}>Cancel</Btn></> : <><Btn kind="o" onClick={make} disabled={busy}>New link</Btn><Btn kind="o" onClick={() => setSure(true)}>Turn off</Btn></>}</div>}
      {link && !sure && !url && <p className="lead" style={{ marginTop: 8 }}>A new link replaces the old one. You then paste it into the shortcut again.</p>}
    </>
  )
}
