import assert from 'node:assert/strict'
import test from 'node:test'
import {json} from '../../../test/cli-helpers.js'

const command = 'allocation-mismatch'

for (const [quantities, reason, code] of [
  ['1000 1000', 'ALLOCATION_MATCH', 0],
  ['1000 950', 'UNDER_ALLOCATED', 3],
  ['1000 1100', 'OVER_ALLOCATED', 3],
  ['1000 0', 'UNDER_ALLOCATED', 3],
  ['0001 01', 'ALLOCATION_MATCH', 0],
  ['9007199254740992 9007199254740993', 'OVER_ALLOCATED', 3],
] as const) {
  await test('reconcile whole units exactly: ' + quantities, () => {
    const result = json(`${command} ${quantities}`, code)
    assert.equal(result.entry, command)
    assert.equal(result.status, code === 0 ? 'no_change' : 'needs_review')
    assert.equal(result.reason, reason)
    assert.deepEqual(result.data.proposedActions, [])
  })
}

await test('reject invalid quantities and any attempt to apply a correction', () => {
  for (const args of [
    '0 0',
    '100 -1',
    '100 0.5',
    '1e3 500',
    '100 100 --apply',
    '100 100 LEAK-SECRET EXTRA',
  ]) {
    assert.equal(json(`${command} ${args}`, 2).reason, 'INVALID_INPUT')
  }
})

await test('stdin overrides only the supplied quantity and an empty total remains unknown', () => {
  const fromTicket = (allocatedQty: string) =>
    json(command + ' --stdin', 3, JSON.stringify({fixture: 'matched', input: {allocatedQty}}))
  assert.equal(fromTicket('1200').reason, 'OVER_ALLOCATED')
  const missing = fromTicket('')
  assert.equal(missing.status, 'needs_input')
  assert.deepEqual(missing.data.requiredInputs, ['allocatedQty'])
})
