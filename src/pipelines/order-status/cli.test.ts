import assert from 'node:assert/strict'
import test from 'node:test'
import {json} from '../../../test/cli-helpers.js'

await test('a status request is a masked draft with no changes in positional and stdin modes', () => {
  const positional = json('order-status LEAK-SECRET CANCELLED false desk,venue', 0)
  const request = {
    fixture: 'draft',
    input: {orderRef: 'LEAK-SECRET', status: 'CANCELLED', urgent: false, evidence: ['venue', 'desk']},
  }
  const piped = json('order-status --stdin', 0, JSON.stringify(request))
  assert.equal(positional.reason, 'STATUS_REQUEST_DRAFTED')
  assert.equal(positional.summary, piped.summary)
  assert.deepEqual(positional.data.proposedActions, [])
  assert.deepEqual(piped.data.proposedActions, [])
  assert.notEqual(positional.summary, json('order-status LEAK-SECRET CONFIRMED false desk,venue', 0).summary)
  assert.notEqual(positional.summary, json('order-status LEAK-SECRET CANCELLED true desk,venue', 0).summary)
  assert.notEqual(positional.summary, json('order-status LEAK-SECRET CANCELLED false', 0).summary)
})

await test('unsupported status, ambiguous boolean, duplicate evidence and apply are rejected', () => {
  for (const args of [
    'APPROVED true',
    'CANCELLED yes',
    'CANCELLED false desk,desk',
    'REJECTED true --apply',
  ]) {
    assert.equal(json('order-status ORD-42 ' + args, 2).reason, 'INVALID_INPUT')
  }
})
