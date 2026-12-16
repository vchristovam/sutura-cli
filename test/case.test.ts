import assert from 'node:assert/strict'
import test from 'node:test'
import {catalog, createCase, defaultInput, Demo, fixtures, listCatalog, registerAccount,
  createCounterparty, SupportCase, type Entry, type Operation} from '../src/support.js'
import {help} from '../src/commands/support.js'

const [workflow, lookup, register, partyLookup, create] = [
  'settlement missing-account', 'account lookup', 'account register', 'counterparty lookup', 'counterparty create',
].map(id => {
  const matches = catalog.filter(entry => entry.id === id)
  assert.equal(matches.length, 1, id)
  return matches[0]
})
const clock = () => new Date('2026-12-16T12:00:00Z')
const fixed = (fixture: string, demo = new Demo(fixture, undefined, clock)) =>
  new SupportCase(workflow, demo, defaultInput(workflow, fixture))

test('all previews are deterministic, read-only and hide future adapter behavior', () => {
  function preview(fixture: string) {
    const session = fixed(fixture)
    const before = {...session.demo.state}
    const {runId, ...result} = session.diagnose()
    assert.ok(runId)
    assert.deepEqual(session.demo.attempts, [])
    assert.deepEqual(session.demo.state, before)
    assert.doesNotMatch(JSON.stringify(session.audit), /AC-42|00DEMO00A00100/)
    return result
  }
  for (const fixture of fixtures) assert.deepEqual(preview(fixture), preview(fixture))
  assert.deepEqual(preview('both-missing'), preview('second-write-timeout'))
  assert.deepEqual(preview('account-missing'), preview('first-write-timeout'))
  assert.deepEqual(preview('account-missing'), preview('arrived-during-review'))
})

test('one confirmation verifies each prerequisite before use and can never be replayed', () => {
  const c = fixed('both-missing')
  const review = c.diagnose()
  assert.equal(c.confirm(review).status, 'applied')
  const calls = c.demo.calls
  const first = calls.indexOf('counterparty create')
  const second = calls.indexOf('account register')
  assert.ok(first > 0 && second > first)
  assert.ok(calls.slice(first + 1, second).includes('counterparty-lookup'))
  assert.deepEqual(calls.slice(second + 1), ['identity', 'account-lookup', 'counterparty-lookup', 'ownership-check', 'eligibility-check'])
  assert.equal(c.confirm(review).reason, 'ACCOUNT_AVAILABLE')
  assert.deepEqual(c.demo.attempts.map(e => e.outcome), ['confirmed', 'confirmed'])
  assert.equal(fixed('both-missing').diagnose().reason, 'BOTH_RECORDS_ABSENT')
})

test('cancellation, altered plans, different cases and changed targets invalidate approval', () => {
  const c = fixed('both-missing')
  const old = c.diagnose()
  assert.equal(c.cancel().status, 'cancelled')
  const again = c.confirm(old)
  again.data.proposedActions.pop()
  c.confirm(again)
  c.confirm(fixed('both-missing').diagnose())
  const valid = c.diagnose()
  c.diagnose({accountRef: 'OTHER-42'})
  assert.equal(c.confirm(valid).status, 'needs_review')
  assert.deepEqual(c.demo.attempts, [])
})

test('revalidation handles arrival, changed proposal, access loss, operator replacement and stale data', () => {
  const arrived = fixed('arrived-during-review')
  assert.equal(arrived.confirm(arrived.diagnose()).status, 'no_change')
  assert.equal(arrived.demo.attempts.length, 0)
  const c = fixed('both-missing')
  const original = c.diagnose()
  c.demo.state.party = true
  const one = c.confirm(original)
  assert.equal(one.reason, 'ACCOUNT_ABSENT')
  c.demo.expired = true
  assert.equal(c.confirm(one).reason, 'ACCESS_EXPIRED')
  c.reauthenticate('demo-backup')
  const replacement = c.confirm(one)
  assert.equal(replacement.status, 'proposed')
  c.demo.canWrite = false
  assert.equal(c.confirm(replacement).status, 'denied')
  c.demo.canWrite = true
  const fresh = c.diagnose()
  c.demo.stale = true
  assert.equal(c.confirm(fresh).reason, 'STALE_DATA')
  assert.deepEqual(c.demo.attempts, [])
})

test('direct operation scope and independent service policy', () => {
  const party = createCase(create, 'both-missing')
  assert.equal(party.confirm(party.diagnose()).status, 'applied')
  assert.equal(party.demo.state.account, false)
  assert.equal(party.demo.state.party, true)
  const account = createCase(register, 'account-missing')
  assert.equal(account.confirm(account.diagnose()).status, 'applied')
  assert.deepEqual(account.demo.attempts.map(e => e.operation), ['account register'])
  for (const entry of [create, register]) {
    const denied = createCase(entry, 'access-denied')
    assert.equal(denied.diagnose().status, 'denied')
    assert.equal(denied.demo.write(entry.effects[0] as Operation, denied.input, denied.actor).outcome, 'rejected')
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

test('no local permission, wrong source and missing fields block creation', () => {
  const c = fixed('both-missing')
  c.demo.localAllowed = false
  assert.equal(c.diagnose().status, 'needs_review')
  assert.deepEqual(c.diagnose({accountRef: '', cnpj: ''}).data.requiredInputs, ['accountRef', 'cnpj'])
  assert.equal(createCase(workflow, 'missing-context', {bookingContext: 'DESK-B'}).diagnose().reason, 'ACCOUNT_INELIGIBLE')
  assert.equal(createCase(workflow, 'ready', {cnpj: 'OTHER'}).diagnose().reason, 'OWNER_CONFLICT')
  assert.throws(() => createCase(workflow, 'ready', {approval: true}))
  assert.throws(() => createCase(workflow, '__proto__'))
})

test('known rejection stops without retry or rollback', () => {
  for (const [operation, status] of [['counterparty create', 'failed'], ['account register', 'partial']] as const) {
    const c = fixed('both-missing')
    c.demo.reject = operation
    const result = c.confirm(c.diagnose())
    assert.equal(result.status, status)
    assert.equal(result.data.effects.at(-1)?.outcome, 'rejected')
    assert.equal(c.demo.state.party, status === 'partial')
    assert.equal(c.demo.state.account, false)
  }
})

test('destination verification catches an accepted write that failed its objective', () => {
  class Omitted extends Demo {
    protected override register() {}
  }
  const c = fixed('both-missing', new Omitted('both-missing'))
  const result = c.confirm(c.diagnose())
  assert.equal(result.status, 'unknown')
  assert.equal(result.data.effects[0].outcome, 'unknown')
  assert.equal(c.diagnose().status, 'unknown')
  assert.equal(c.demo.attempts.length, 1)
})

test('uncertain requests remain blocked during same-case reconciliation', () => {
  for (const [fixture, status, count] of [['first-write-timeout', 'unknown', 1], ['second-write-timeout', 'partial', 2]] as const) {
    const c = fixed(fixture)
    const result = c.confirm(c.diagnose())
    assert.equal(result.status, status)
    const ref = result.data.effects.at(-1)?.reference
    assert.ok(ref && result.summary.includes(ref))
    assert.equal(c.diagnose().status, status)
    assert.equal(c.demo.calls.at(-1), 'reconcile ' + ref)
    assert.equal(c.demo.attempts.length, count)
    assert.equal(c.demo.state.party, true)
    assert.equal(c.demo.state.account, false)
  }
})

test('sanitized adapter failures remain safe in ticket output, audit and review', () => {
  const marker = 'SECRET-MARKER'
  class Broken extends Demo {
    protected override register() { throw Error(marker) }
  }
  const c = fixed('both-missing', new Broken('both-missing'))
  const result = c.confirm(c.diagnose({ticketRef: marker}))
  assert.equal(result.status, 'unknown')
  assert.doesNotMatch(JSON.stringify([result, c.audit]), /SECRET-MARKER|AC-42|00DEMO00A00100/)
  const read = fixed('ready')
  read.demo.account = () => {throw Error(marker)}
  assert.equal(read.diagnose().status, 'failed')
  assert.doesNotMatch(JSON.stringify(read.audit), /SECRET-MARKER/)
})

test('test-only composition registers through catalog, command help and execution', () => {
  const extra: Entry = {...workflow, id: 'test availability', title: 'Investigate availability',
    decide(facts) {
      return facts.party === 'absent' ? createCounterparty(facts) : registerAccount(facts)
    }}
  const entries = [...catalog, extra]
  assert.ok(listCatalog(entries).data.entries?.some(e => e.id === extra.id))
  assert.ok(help(undefined, entries).includes(extra.id))
  assert.ok(help(extra, entries).includes(extra.id))
  assert.equal(createCase(extra, 'both-missing').diagnose().reason, 'COUNTERPARTY_ABSENT')
  assert.equal(createCase(extra, 'account-missing').diagnose().reason, 'ACCOUNT_ABSENT')
  assert.ok(!catalog.some(entry => entry.id === extra.id))
})
