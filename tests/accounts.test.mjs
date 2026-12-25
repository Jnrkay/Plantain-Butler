import test from 'node:test'
import assert from 'node:assert/strict'
import { codeIn, inviteLink } from '../src/lib/invite.js'

test('an invite link carries the code and nothing else gets through', () => {
  assert.equal(codeIn(new URL(inviteLink('https://example.com', 'ABC234')).search), 'ABC234')
  assert.equal(codeIn('?join=abc-234'), 'ABC234')
  for (const bad of ['', '?join=', '?join=ABC', '?join=ABC2345', '?other=ABC234']) assert.equal(codeIn(bad), '')
})

test('Claude is refused on the server until the person has said yes', async () => {
  process.env.ANTHROPIC_API_KEY = 'test'
  const { default: handler } = await import('../api/anthropic.js')
  const real = globalThis.fetch, calls = []
  const ask = async (meta) => {
    calls.length = 0
    globalThis.fetch = async (u) => { calls.push(String(u)); return new Response(JSON.stringify(/auth\/v1\/user/.test(u) ? { id: 'x', user_metadata: meta } : /bump/.test(u) ? 1 : { content: [] }), { status: 200 }) }
    const res = { setHeader() {}, status(c) { this.code = c; return this }, json(o) { this.body = o; return this } }
    await handler({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { messages: [{ role: 'user', content: 'hi' }] } }, res)
    return [res.code, calls.some((c) => c.includes('anthropic.com'))]
  }
  try {
    for (const meta of [undefined, {}, { claude: false }, { claude: 'true' }]) assert.deepEqual(await ask(meta), [403, false])
    assert.deepEqual(await ask({ claude: true }), [200, true])
  } finally { globalThis.fetch = real }
})
