import test from 'node:test'
import assert from 'node:assert/strict'
import { READY, readyLink } from '../src/lib/shortcuts.js'
test('the Add shortcut button only ever opens an iCloud shortcut', () => {
  assert.equal(readyLink('alerts', { alerts: '' }), '')
  assert.equal(readyLink('alerts', { alerts: 'https://example.com/shortcuts/abc' }), '')
  assert.equal(readyLink('alerts', { alerts: 'https://plantain-butler.vercel.app/api/texts?k=abc' }), '')
  assert.ok(readyLink('alerts', { alerts: 'https://www.icloud.com/shortcuts/0123abcd' }))
  for (const way of Object.keys(READY)) assert.ok(!READY[way] || readyLink(way))
})
