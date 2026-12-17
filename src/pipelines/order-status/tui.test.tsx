import assert from 'node:assert/strict'
import {afterEach, test} from 'node:test'
import {cleanup} from 'ink-testing-library'
import {open} from '../../../test/terminal.js'
import {catalog} from '../../support.js'

afterEach(cleanup)

await test('a paused case resumes after selecting the requested status without approving any action', async () => {
  const {see, press, sessions, frame} = await open('missing-status', catalog, 'order-status')
  await see('needs_input')
  await press('\r')
  await see('Enter Select')
  await press('\x1b[B', '\r')
  await see('STATUS_REQUEST_DRAFTED')
  assert.equal(sessions[0].input.status, 'CANCELLED')
  assert.ok(!frame().includes('Y Confirm all'))
  assert.deepEqual(sessions[0].demo.attempts, [])
})
