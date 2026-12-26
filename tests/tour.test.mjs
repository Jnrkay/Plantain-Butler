import test from 'node:test'
import assert from 'node:assert/strict'
import { DONE, TOURS, blank, due, mark, merge, nextStop, same, skip } from '../src/lib/tour.js'

test('a section seen on any phone is seen everywhere, and only starts again when asked', () => {
  const phone = mark(mark(blank(), 'home', DONE), 'up', 1), account = mark(blank(), 'up', DONE)
  const both = merge(phone, account)
  assert.equal(due(both, 'home'), false); assert.equal(due(both, 'up'), false); assert.equal(due(both, 'review'), true)
  assert.ok(same(both, merge(account, phone)))
  // Asked to start again on this phone: the older record cannot bring the old answers back
  const again = blank(1000)
  assert.equal(due(merge(both, again), 'home'), true); assert.equal(due(merge(again, both), 'home'), true)
  for (const odd of [null, undefined, 'x', {}, { s: null }]) assert.equal(due(merge(odd, null), 'home'), true)
})
test('skipping two sections turns the rest off', () => {
  const one = skip(blank(), 'home'); assert.equal(due(one, 'up'), true)
  assert.equal(due(skip(one, 'up'), 'review'), false)
})
test('stops that are not on the screen are passed over, and an empty screen shows nothing', () => {
  const only = (at) => at === TOURS.up[2][0]
  const t = nextStop('up', 0, only); assert.equal(t.i, 2); assert.ok(t.last); assert.equal(t.marks, 1)
  assert.equal(nextStop('review', 0, () => false), null)
  assert.ok(nextStop('home', 5, () => true).end)
})
