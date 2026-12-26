// The prototype starts from the same made-up household every time it is opened. Only the tips someone
// has already seen are kept, so they show once here too.
const keep = /^pb-tips:/
try {
  localStorage.setItem('pb-demo', '1')
  Object.keys(localStorage).filter((k) => /^(pb-|me:)/.test(k) && !keep.test(k)).forEach((k) => localStorage.removeItem(k))
} catch {
  // Some places a page can be shown block storage: keep it in memory instead
  const m = new Map(), box = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)) }, removeItem: (k) => { m.delete(k) }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size } }
  for (const n of ['localStorage', 'sessionStorage']) try { Object.defineProperty(window, n, { value: box, configurable: true }) } catch { /* leave it */ }
}

/* ---------- what the app's own server would answer ---------- */
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const real = window.fetch.bind(window)
window.fetch = async (url, o = {}) => {
  const u = String(url?.url || url), body = () => { try { return JSON.parse(o.body) } catch { return {} } }
  if (/\/auth\/v1\/settings/.test(u)) return reply({ external: { google: true }, disable_signup: false })
  if (/\/api\/anthropic/.test(u)) return askAI(body())
  if (/\/api\/transcribe/.test(u)) return reply({ configured: false })
  if (/\/api\/feedback/.test(u)) return reply({ error: 'This is the prototype, so nothing was sent.' }, 503)
  if (/\/api\/texts/.test(u)) return reply(await (await import('./supabase.js')).pasteTexts(body().text))
  if (/\/api\//.test(u)) return reply({}, 404)
  return real(url, o)
}

let ai
const toBlob = (s) => new Blob([Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0))], { type: s.media_type })
async function askAI(b) {
  // Sorting new names happens in the background in the app. Here it would ask for permission out of nowhere.
  if (/^You sort grocery/.test(b.system || '')) return reply({ content: [{ type: 'text', text: '[]' }] })
  if (ai === undefined) try { ai = (await window.claude?.use?.('sample')) || null } catch { ai = null }
  if (!ai) return reply({ error: 'The AI only answers in the prototype when it is open in Claude.' }, 503)
  const images = [], line = (c) => (typeof c === 'string' ? c : c.map((x) => {
    if (x.type === 'text') return x.text
    if (x.type === 'image') { images.push(toBlob(x.source)); return '[photo attached]' }
    if (x.type === 'document') return '[a PDF, which cannot be read in the prototype]'
    if (x.type === 'tool_use') return `(You used ${x.name} with ${JSON.stringify(x.input)})`
    if (x.type === 'tool_result') return `(Result: ${typeof x.content === 'string' ? x.content : JSON.stringify(x.content)})`
    return ''
  }).join('\n'))
  const talk = b.messages.map((m) => `${m.role === 'user' ? 'USER' : 'YOU'}: ${line(m.content)}`).join('\n\n')
  const how = b.tools?.length ? `\n\nTOOLS YOU CAN USE:\n${JSON.stringify(b.tools)}\n\nAnswer with JSON only: {"say": "what you tell the user, or empty if you use a tool first", "use": [{"name": "tool name", "input": {}}]}. Leave "use" empty when no tool is needed. Never repeat a tool that already has a result.` : ''
  try {
    const { text } = await ai(`${b.system || ''}${how}\n\nTHE CONVERSATION SO FAR:\n${talk}\n\nWrite your next turn.`, { cache: false, ...(images.length ? { images: images.slice(0, 4) } : {}) })
    if (!how) return reply({ content: [{ type: 'text', text }] })
    let j = null
    try { j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) } catch { /* plain words */ }
    const use = Array.isArray(j?.use) ? j.use.filter((x) => b.tools.some((t) => t.name === x?.name)) : [], say = j ? String(j.say || '') : text
    return reply({ content: [...(say ? [{ type: 'text', text: say }] : []), ...use.map((x) => ({ type: 'tool_use', id: `t${Math.random().toString(36).slice(2)}`, name: x.name, input: x.input || {} }))] })
  } catch (e) {
    const no = /not_granted|denied|disabled/.test(e?.code || '')
    return reply({ error: no ? 'Allow this page to use Claude, then try again.' : 'The AI did not answer. Try again in a moment.' }, 503)
  }
}
