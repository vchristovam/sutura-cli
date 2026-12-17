import assert from 'node:assert/strict'
import {afterEach, test} from 'node:test'
import {cleanup} from 'ink-testing-library'
import {catalog} from '../src/support.js'
import {open} from './terminal.js'

afterEach(cleanup)

for (const [id, fixture, expected] of [
  ['account lookup', 'wrong-owner', 'ok · ACCOUNT_FOUND'],
  ['account register', 'both-missing', 'needs_review · COUNTERPARTY_REQUIRED'],
  ['counterparty lookup', 'ready', 'ok · COUNTERPARTY_FOUND'],
  ['counterparty create', 'both-missing', 'proposed · COUNTERPARTY_ABSENT'],
] as const) {
  await test('operation navigation · ' + id, async () => {
    const {see, sessions} = await open(fixture, catalog, id)
    await see(expected)
    assert.deepEqual(sessions[0].demo.attempts, [])
  })
}
