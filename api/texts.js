// Payment texts and app alerts arrive here: from an iPhone Shortcut (private link) or pasted in the app (signed in).
// The text itself is never stored or logged. What's kept is what it says, in that person's Review.
import crypto from 'node:crypto'
import { SUPABASE_URL as PUBLIC_URL, SUPABASE_ANON_KEY as PUBLIC_KEY } from '../src/lib/supabaseConfig.js'
import { alertIn, alertWords, hasMoney, isChat, isTexts, readAlert } from '../src/lib/alerts.js'
import { ASK, fromAnswer, readText, sameText, splitTexts, textIn } from '../src/lib/texts.js'

export const config = { maxDuration: 60 }
const URL_ = (process.env.SUPABASE_URL || PUBLIC_URL).replace(/\/$/, ''), KEY = process.env.SUPABASE_ANON_KEY || PUBLIC_KEY
const MODEL = 'claude-sonnet-5-5'

const rpc = async (fn, body, bearer) => {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${bearer || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw Object.assign(new Error(`${fn} ${r.status}`), { status: r.status })
  return r.json()
}
async function askClaude(text, opts) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return null
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal: AbortSignal.timeout(25000), headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 400, system: ASK, messages: [{ role: 'user', content: `<text>${text.slice(0, 1200)}</text>` }] }),
  })
  if (!r.ok) return null
  const out = (await r.json()).content?.find((b) => b.type === 'text')?.text || ''
  try { return fromAnswer(text, JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)), opts) } catch { return null }
}
const OLD_LINK = 'This link no longer works. Make a new one in Plantain Butler, then paste it into the shortcut.'
const hashOf = (t) => crypto.createHash('sha256').update(sameText(t)).digest('hex')
const bodyOf = (req) => { try { const b = req.body; return textIn(Buffer.isBuffer(b) ? b.toString('utf8') : b) } catch { return '' } }
// Why an attempt did or didn't work. Never what the text said, and never the link.
const note = (what) => console.log(`texts: ${what}`)

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Send a text with POST.' })
  // App alerts come with the app's name or a title; a text is only words
  let alert = null
  try { alert = alertIn(req.body) } catch { /* not JSON */ }
  const texts = !alert || isTexts(alert.app), raw = texts ? alert?.text || bodyOf(req) : [alert.title, alert.subtitle, alert.text].filter(Boolean).join('\n'), link = String(req.query?.k || ''), bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  try {
    if (!raw.trim()) {
      // The play button in Shortcuts runs it with no message. An empty add checks the link and changes nothing.
      const good = link && (await rpc('add_text', { p_token: link, p_hash: '', p: {} })) !== 'no link'
      note(`empty, link ${good ? 'good' : 'bad'}`)
      if (good) return res.status(200).json({ result: 'Connected. Your link works. No message came with this run, which is normal for the play button. The next payment text or alert goes to Review.' })
      return link ? res.status(401).json({ error: OLD_LINK }) : res.status(400).json({ error: 'No text arrived.' })
    }
    if (link) {
      // Two rides can cost the same and read the same. Only a repeat within two minutes is the same alert.
      const hash = texts ? hashOf(raw) : hashOf(`${alert.app}${raw}${Math.floor(Date.now() / 12e4)}`), l = await rpc('open_text_link', { p_token: link, p_hash: hash })
      note(`${texts ? 'text' : 'alert'} arrived, link ${l.ok ? 'good' : 'bad'}`)
      if (!l.ok) return res.status(401).json({ error: OLD_LINK })
      if (l.busy) return res.status(429).json({ error: 'Too many texts today.' })
      if (l.seen) return res.status(200).json({ result: 'seen' })
      let x = texts ? readText(raw, { own: l.name }) : isChat(alert.app) ? { type: 'ignore' } : readAlert(alert)
      if (!x && l.ask && hasMoney(raw)) { await rpc('open_text_link', { p_token: link, p_hash: hash, p_ask: true }); x = texts ? await askClaude(raw, { live: true }) : await askClaude(alertWords(alert).text, { live: true, alert }) }
      if (!x || x.type === 'ignore') return res.status(200).json({ result: x ? 'ignored' : l.claude === false ? 'Not understood. AI features are off in Plantain Butler, so it was not read any further.' : 'not understood' })
      return res.status(200).json({ result: await rpc('add_text', { p_token: link, p_hash: hash, p: x }) })
    }
    if (!bearer) return res.status(401).json({ error: 'Sign in first.' })
    const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${bearer}` } })
    if (!u.ok) return res.status(401).json({ error: 'Your session expired. Sign in again.' })
    const me = (await u.json()).user_metadata || {}, own = me.name || '', count = { added: 0, seen: 0, balance: 0, ignored: 0, unknown: 0 }
    let asks = 0
    for (const t of splitTexts(raw)) {
      let x = readText(t, { own })
      if (!x && me.claude === true && asks++ < 8 && (await rpc('bump_ai_usage', {}, bearer)) <= (Number(process.env.BUTLER_DAILY_LIMIT) || 100)) x = await askClaude(t, { tz: Math.max(-840, Math.min(840, Number(req.body?.tz) || 0)) }).catch(() => null)
      if (!x) count.unknown++
      else if (x.type === 'ignore') count.ignored++
      else count[await rpc('add_my_text', { p_hash: hashOf(t), p: x }, bearer)]++
    }
    return res.status(200).json(count)
  } catch (e) {
    console.error('texts', e.message)
    return res.status(503).json({ error: 'Could not save that just now. Try again.' })
  }
}
