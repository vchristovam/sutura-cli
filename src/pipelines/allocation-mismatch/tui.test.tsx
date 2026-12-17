import assert from 'node:assert/strict'
import {afterEach, test} from 'node:test'
import {cleanup} from 'ink-testing-library'
import {open} from '../../../test/terminal.js'
import {catalog} from '../../support.js'

afterEach(cleanup)

await test('setup shows the two quantities and the result reports the discrepancy', async () => {
  const {ui, see, frame} = await open('under-allocated', catalog, 'allocation-mismatch')
  assert.ok(
    ui.frames.some(
      screen => /executedQty\s+\*\s+1000/.test(screen) && /allocatedQty\s+\*\s+950/.test(screen),
    ),
  )
  await see('UNDER_ALLOCATED')
  assert.match(frame(), /\b50\b/)
})

await test('a missing allocation total can be supplied without reading settlement records or writing', async () => {
  const {see, press, sessions} = await open('missing-total', catalog, 'allocation-mismatch')
  await see('needs_input')
  await press('\r', '950', '\r')
  await see('UNDER_ALLOCATED')
  await press('y')
  const session = sessions[0]
  assert.equal(session.input.allocatedQty, '950')
  assert.ok(session.demo.calls.every(call => call === 'identity'))
  assert.deepEqual(session.demo.attempts, [])
  assert.deepEqual(session.audit.at(-1)?.result.data.proposedActions, [])
})
