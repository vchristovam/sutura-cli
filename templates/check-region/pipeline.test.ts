import assert from 'node:assert/strict'
import test from 'node:test'
import {createCase} from '../../core/execution.js'
import pipeline from './index.js'

await test('a ticket outside the west region goes to another desk without changes', () => {
  const session = createCase(pipeline, 'another-desk')
  const result = session.diagnose()
  assert.equal(result.status, 'needs_review')
  assert.equal(result.reason, 'OTHER_REGION')
  assert.deepEqual(session.demo.attempts, [])
})
