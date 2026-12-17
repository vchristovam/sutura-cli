import assert from 'node:assert/strict'
import {afterEach, test} from 'node:test'
import {cleanup} from 'ink-testing-library'
import {open as openEntry} from '../../../test/terminal.js'
import {catalog, createCase, type SupportCase} from '../../support.js'
import workflow from './index.js'

const fixtures = Object.keys(workflow.fixtures)
const enter = '\r'
const esc = '\x1b'
const down = '\x1b[B'

afterEach(cleanup)

function open(
  fixture: string,
  entries = catalog,
  id = workflow.id,
  configure?: (session: SupportCase) => void,
) {
  return openEntry(fixture, entries, id, configure)
}

for (const fixture of fixtures) {
  await test('TUI preview matches shared diagnosis without writes · ' + fixture, async () => {
    const {ui, frame, see, sessions} = await open(fixture)
    const expected = createCase(workflow, fixture).diagnose()
    await see(expected.status + ' · ' + expected.reason)
    assert.ok(ui.frames.some(value => value.includes('running') && value.includes('pending')))
    for (const line of expected.data.review ?? []) {
      assert.ok(frame().replace(/\s+/g, ' ').includes(line.replace(/\s+/g, ' ')), frame())
    }
    assert.equal(frame().includes('Y Confirm all'), expected.status === 'proposed')
    assert.deepEqual(sessions[0].demo.attempts, [])
    assert.doesNotMatch(ui.frames.join(''), /00DEMO00A00100|AC-42/)
  })
}

await test('one approval verifies both operations before a clean new case', async () => {
  const {see, press, sessions, frame, ui} = await open('both-missing')
  Object.defineProperties(ui.stdout, {columns: {value: 80}, rows: {value: 24}})
  ui.stdout.emit('resize')
  await see('Y Confirm all')
  await press(enter, '\x19')
  assert.equal(sessions[0].demo.attempts.length, 0)
  await press('y')
  await see('applied')
  const {calls, state} = sessions[0].demo
  assert.equal(state.account && state.party, true)
  assert.match(
    calls.join('|'),
    /counterparty create.*counterparty-lookup.*account register.*account-lookup.*eligibility-check/,
  )
  await see('DEMO-OP-02')
  await see('Ticket summary')
  assert.ok(frame().split('\n').length <= 24)
  await press('n')
  await see('Workflows')
  assert.doesNotMatch(frame(), /DEMO-OP|Confirm all|DEMO-17/)
  for (let i = 0; i < catalog.length && !frame().includes('› ' + workflow.title); i++) await press(down)
  await press(enter, 'r')
  await see('ACCOUNT_AVAILABLE')
  assert.equal(sessions.length, 2)
  assert.deepEqual(sessions[1].demo.attempts, [])
})

await test('details use stored evidence and the missing desk resumes the same case', async () => {
  const {see, press, frame, sessions, ui} = await open('missing-context')
  await see('waiting for input')
  const {calls} = sessions[0].demo
  const first = [...calls]
  const compact = frame()
  await press(' ')
  assert.notEqual(frame(), compact)
  await press(' ', ' ', ' ')
  assert.equal(frame(), compact)
  assert.deepEqual(calls, first)
  await press(enter)
  await see('DESK-B')
  await press('SECRET-MARKER', enter)
  await see('Choose a listed option.')
  assert.deepEqual(calls, first)
  await press('\x15', 'DESK-A', enter)
  await see('ACCOUNT_AVAILABLE')
  assert.equal(calls.filter(item => item === 'account-lookup').length, 1)
  assert.doesNotMatch(ui.frames.join(''), /SECRET-MARKER|00DEMO00A00100|AC-42/)
})

await test('changing a desk at review refreshes the proposal without authorizing it', async () => {
  const {press, see, sessions} = await open('account-missing')
  await see('Y Confirm all')
  await press('e', down, down, enter)
  await see('Enter Select')
  await press(down, enter)
  await see('Y Confirm all')
  const session = sessions[0]
  assert.equal(session.input.bookingContext, 'DESK-B')
  assert.deepEqual(session.demo.attempts, [])
  await press(esc)
  await see('cancelled')
  assert.deepEqual(session.demo.attempts, [])
})

await test('delivery recheck is explicit and finish leaves delivery pending', async () => {
  const {see, press, sessions} = await open('pending-delivery')
  await see('F Finish pending')
  await press(' ', ' ', 'y')
  const reads = () => sessions[0].demo.calls.filter(call => call === 'delivery-check').length
  assert.equal(reads(), 1)
  await press('r')
  await see('F Finish pending')
  assert.equal(reads(), 2)
  await press('f')
  await see('Ticket summary')
  await see('DELIVERY_PENDING')
  assert.equal(reads(), 2)
  assert.deepEqual(sessions[0].demo.attempts, [])
})

await test('cancel a review without a write', async () => {
  const {see, press, sessions} = await open('both-missing')
  await see('Y Confirm all')
  await press(esc)
  await see('cancelled')
  assert.deepEqual(sessions[0].demo.attempts, [])
})

await test('replacing an input abandons the old review', async () => {
  const {see, press, sessions} = await open('account-missing')
  await see('Y Confirm all')
  await press('e', enter, 'AC-91', enter)
  await see('needs_review')
  await press('y')
  assert.deepEqual(sessions[0].demo.attempts, [])
})

await test('an expired session requires a fresh review for the replacement operator', async () => {
  const {see, press, sessions} = await open('account-missing')
  await see('Y Confirm all')
  await press('x', 'y')
  await see('ACCESS_EXPIRED')
  await press('b')
  await see('demo-backup')
  await see('Y Confirm all')
  assert.deepEqual(sessions[0].demo.attempts, [])
  await press('y')
  await see('applied')
  await press('n')
  await see('demo-backup')
})

for (const [fixture, status, count] of [
  ['first-write-timeout', 'unknown', 1],
  ['second-write-timeout', 'partial', 2],
  ['arrived-during-review', 'no_change', 0],
] as const) {
  await test('review and recheck · ' + fixture, async () => {
    const {press, see, sessions} = await open(fixture)
    await see('Y Confirm all')
    await press('y')
    await see(status + ' · ')
    await press('r')
    await see(status + ' · ')
    if (count) await see('DEMO-OP-0' + count)
    assert.equal(sessions[0].demo.attempts.length, count)
  })
}

await test('a registered procedure is discovered automatically and fits a resized terminal', async () => {
  const procedure = {...workflow, title: 'Investigate availability', id: 'test availability'}
  const {ui, see, frame} = await open('ready', [...catalog, procedure], procedure.id)
  await see('ACCOUNT_AVAILABLE')
  await see(procedure.title)
  Object.defineProperties(ui.stdout, {columns: {value: 42}, rows: {value: 14}})
  ui.stdout.emit('resize')
  await see('PgUp/PgDn')
  assert.ok(
    frame()
      .split('\n')
      .every(line => line.length <= 42),
    frame(),
  )
  assert.ok(frame().split('\n').length <= 14, frame())
})

await test('a faulty adapter cannot leak its exception into terminal output', async () => {
  const {ui, see} = await open('ready', catalog, workflow.id, session => {
    session.demo.account = () => {
      throw Error('SECRET-MARKER')
    }
  })
  await see('TECHNICAL_FAILURE')
  assert.doesNotMatch(ui.frames.join(''), /SECRET-MARKER|00DEMO00A00100|AC-42/)
})
