import assert from 'node:assert/strict'
import test from 'node:test'
import {catalog, version} from '../src/support.js'
import {json, run} from './cli-helpers.js'

await test('redirected startup, usage, version and catalog-driven help', () => {
  assert.match(run('', 2).stderr, /Usage/)
  assert.equal(run('--version', 0).stdout.trim(), version)
  const top = run('--help', 0).stdout
  const listed = json('catalog', 0)
  assert.equal(listed.entry, 'catalog')
  assert.equal(listed.status, 'ok')
  assert.equal(listed.reason, 'CATALOG_LISTED')
  assert.deepEqual(
    listed.data.entries?.map(entry => entry.id),
    catalog.map(entry => entry.id),
  )
  for (const entry of catalog) {
    assert.ok(top.includes(entry.id))
    const usage = run(`${entry.id} --help`, 0).stdout
    for (const text of [
      entry.purpose,
      ...entry.inputs.map(field => field.name),
      ...entry.examples,
      ...entry.effects,
      ...Object.keys(entry.fixtures),
      'needs_review',
      '--stdin',
    ])
      assert.ok(usage.includes(text), text)
    assert.equal(usage.includes('--apply'), entry.effects.length > 0)
  }
})

await test('standalone commands enforce prerequisites, permissions and scope', () => {
  for (const cmd of ['account lookup --fixture wrong-owner', 'counterparty lookup --fixture ready']) {
    const result = json(cmd, 0)
    assert.equal(result.status, 'ok')
    assert.ok(result.data.steps.length)
    assert.deepEqual(result.data.proposedActions, [])
  }
  for (const [op, fixture] of [
    ['counterparty create', 'both-missing'],
    ['account register', 'account-missing'],
  ]) {
    const result = json(`${op} --fixture ${fixture}`, 0)
    assert.deepEqual(
      result.data.proposedActions.map(action => action.operation),
      [op],
    )
    assert.equal(json(`${op} --fixture access-denied`, 4).status, 'denied')
  }
  assert.equal(json('account register --fixture both-missing', 3).status, 'needs_review')
})

await test('automation bypass is blocked for standalone operations', () => {
  assert.equal(json('account register --fixture account-missing --apply', 2, 'yes\n').status, 'invalid_input')
})
