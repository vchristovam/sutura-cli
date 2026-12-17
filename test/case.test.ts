import assert from 'node:assert/strict'
import test from 'node:test'
import {catalog, createCase} from '../src/support.js'

const [lookup, register, partyLookup, create] = [
  'account lookup',
  'account register',
  'counterparty lookup',
  'counterparty create',
].map(id => {
  const matches = catalog.filter(entry => entry.id === id)
  assert.equal(matches.length, 1, id)
  return matches[0]
})

await test('direct operation scope and independent service policy', () => {
  const party = createCase(create, 'both-missing')
  assert.equal(party.confirm(party.diagnose()).status, 'applied')
  assert.equal(party.demo.state.account, false)
  assert.equal(party.demo.state.party, true)
  const account = createCase(register, 'account-missing')
  assert.equal(account.confirm(account.diagnose()).status, 'applied')
  assert.deepEqual(
    account.demo.attempts.map(e => e.operation),
    ['account register'],
  )
  for (const entry of [create, register]) {
    const denied = createCase(entry, 'access-denied')
    assert.equal(denied.diagnose().status, 'denied')
    assert.equal(denied.demo.write(entry.effects[0], denied.input, denied.actor).outcome, 'rejected')
  }
  const missing = createCase(register, 'both-missing')
  assert.equal(missing.diagnose().status, 'needs_review')
  assert.equal(missing.demo.write('account register', missing.input, missing.actor).outcome, 'rejected')
  for (const entry of [lookup, partyLookup]) {
    const c = createCase(entry, 'wrong-owner')
    assert.equal(c.diagnose().status, 'ok')
    assert.deepEqual(c.demo.calls, ['identity', ...entry.checks])
  }
})
