import test from 'node:test'
import assert from 'node:assert/strict'
import handler, { plain, readForm } from '../api/feedback.js'

const LINK = 'https://docs.google.com/forms/d/e/abc_-1/viewform?usp=pp_url&entry.1=type&entry.2=message&entry.3=from&entry.4=app'
test('the form link says which question takes what, and only a Google form is accepted', () => {
  assert.deepEqual(readForm(LINK), { url: 'https://docs.google.com/forms/d/e/abc_-1/formResponse', fields: { type: 'entry.1', message: 'entry.2', from: 'entry.3', app: 'entry.4' } })
  for (const bad of [undefined, '', 'https://example.com/forms/d/e/a/viewform?entry.1=message', LINK.replace('=message', '=other')]) assert.equal(readForm(bad), null)
})
test('nothing sent can run as a formula in the sheet', () => {
  assert.equal(plain('=IMPORTXML("x")', 50), '\'=IMPORTXML("x")'); assert.equal(plain('  +1', 50), "'+1"); assert.equal(plain('Hi\r\nyou\u0007', 50), 'Hi\nyou')
})
test('only signed in people can send, and who they are comes from their account', async () => {
  process.env.FEEDBACK_FORM = LINK
  const real = globalThis.fetch; let sent = null, ok = true
  const send = async (body, token = 't') => {
    sent = null
    globalThis.fetch = async (u, o) => { if (/auth\/v1\/user/.test(u)) return new Response(JSON.stringify(token === 't' ? { id: 'u1', email: 'ama@example.com', user_metadata: { name: 'Ama G', called: 'Ama' } } : {}), { status: token === 't' ? 200 : 401 }); sent = Object.fromEntries(o.body); return new Response('', { status: ok ? 200 : 400 }) }
    const res = { setHeader() {}, status(c) { this.code = c; return this }, json(o) { this.body = o; return this } }
    await handler({ method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body }, res)
    return res.code
  }
  try {
    assert.equal(await send({ message: 'hi' }, ''), 401); assert.equal(await send({ message: 'hi' }, 'bad'), 401); assert.equal(sent, null)
    assert.equal(await send({ message: '  ' }), 400)
    assert.equal(await send({ type: 'Idea', message: 'More pots', reply: true, from: 'Someone else', app: 'iPhone' }), 200)
    assert.deepEqual(sent, { 'entry.1': 'Idea', 'entry.2': 'More pots', 'entry.3': 'Ama, ama@example.com', 'entry.4': 'iPhone' })
    assert.equal(await send({ type: 'Nope', message: 'Quiet one', reply: false }), 200)
    assert.deepEqual(sent, { 'entry.1': 'Other', 'entry.2': 'Quiet one' })
    ok = false; assert.equal(await send({ message: 'x' }), 502); ok = true
    for (let i = 0; i < 8; i++) await send({ message: 'x' })
    assert.equal(await send({ message: 'x' }), 429)
    delete process.env.FEEDBACK_FORM
    assert.equal(await send({ message: 'x' }), 501)
  } finally { globalThis.fetch = real }
})
