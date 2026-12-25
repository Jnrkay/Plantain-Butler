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

test('Google comes back to our own address, and only an answer to our own question is used', async () => {
  const { googleUrl, readReturn } = await import('../src/lib/googleReturn.js')
  const u = new URL(googleUrl({ id: 'abc', back: 'https://example.com/signin', state: 's1', nonce: 'n1' }))
  assert.equal(u.host, 'accounts.google.com')
  assert.equal(u.searchParams.get('redirect_uri'), 'https://example.com/signin')
  assert.equal(u.searchParams.get('scope'), 'openid email profile')
  const asked = { state: 's1', nonce: 'raw', at: 1000 }
  assert.deepEqual(readReturn('#state=s1&id_token=tok', asked, 2000), { token: 'tok', nonce: 'raw' })
  assert.equal(readReturn('', asked, 2000), null)
  assert.ok(readReturn('#state=other&id_token=tok', asked, 2000).error)
  assert.ok(readReturn('#state=s1&id_token=tok', null, 2000).error)
  assert.ok(readReturn('#state=s1&id_token=tok', asked, 1000 + 11 * 60e3).error)
  assert.deepEqual(readReturn('#state=s1&error=access_denied', asked, 2000), { error: '' })
})
