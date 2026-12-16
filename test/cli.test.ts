import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {catalog, type Result, version} from '../src/support.js'

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url))
const workflow = 'settlement missing-account'

function run(command: string, code: number, input = '') {
  const args = command ? command.split(' ') : []
  const {status, stdout, stderr, error} = spawnSync(process.execPath, [cli, ...args], {
    input, encoding: 'utf8', timeout: 8000,
    env: {...process.env, DEBUG: 'oclif:parser', CLI_FLAGS_DEBUG: '1'},
  })
  assert.ifError(error)
  assert.equal(status, code, `${command}\n${stdout}\n${stderr}`)
  assert.doesNotMatch(stdout + stderr, /LEAK-SECRET|00DEMO00A00100|AC-42|Confirm all changes|\x1b\[/)
  return {stdout, stderr}
}

function json(command: string, code: number, input = ''): Result {
  const {stdout, stderr} = run(`${command} --json`, code, input)
  assert.equal(stderr, '')
  const result = JSON.parse(stdout)
  assert.equal(result.schemaVersion, 1)
  assert.equal(result.environment, 'demo')
  assert.ok(result.runId)
  assert.ok(result.summary)
  assert.ok(Object.hasOwn(result, 'nextAction'))
  assert.ok(Array.isArray(result.data.steps))
  assert.ok(Array.isArray(result.data.requiredInputs))
  assert.ok(Array.isArray(result.data.proposedActions))
  assert.deepEqual(result.data.effects, [])
  return result
}

test('redirected startup, usage, version and catalog-driven help', () => {
  assert.match(run('', 2).stderr, /Usage/)
  assert.match(run(workflow, 2).stderr, /Usage/)
  assert.equal(run('--version', 0).stdout.trim(), version)
  const top = run('--help', 0).stdout
  const listed = json('catalog', 0)
  assert.equal(listed.entry, 'catalog')
  assert.equal(listed.status, 'ok')
  assert.equal(listed.reason, 'CATALOG_LISTED')
  assert.deepEqual(listed.data.entries?.map(entry => entry.id), catalog.map(entry => entry.id))
  for (const entry of catalog) {
    assert.ok(top.includes(entry.id))
    const usage = run(`${entry.id} --help`, 0).stdout
    for (const text of [entry.purpose, ...entry.inputs.map(field => field.name), ...entry.examples,
      ...entry.effects, 'missing-context', 'needs_review', '--stdin']) assert.ok(usage.includes(text), text)
    assert.equal(usage.includes('--apply'), entry.effects.length > 0)
  }
})

const fixtures = [
  ['ready', 0, 'no_change', 'ACCOUNT_AVAILABLE'],
  ['wrong-owner', 3, 'needs_review', 'OWNER_CONFLICT'],
  ['inactive', 3, 'needs_review', 'ACCOUNT_INACTIVE'],
  ['not-selectable', 3, 'needs_review', 'ACCOUNT_INELIGIBLE'],
  ['pending-delivery', 3, 'pending', 'DELIVERY_PENDING'],
  ['account-missing', 0, 'proposed', 'ACCOUNT_ABSENT'],
  ['both-missing', 0, 'proposed', 'BOTH_RECORDS_ABSENT'],
  ['missing-context', 3, 'needs_input', 'CONTEXT_REQUIRED'],
  ['ambiguous', 3, 'needs_review', 'AMBIGUOUS_MATCH'],
  ['read-error', 1, 'failed', 'LOOKUP_TIMEOUT'],
  ['access-denied', 4, 'denied', 'PERMISSION_DENIED'],
  ['arrived-during-review', 0, 'proposed', 'ACCOUNT_ABSENT'],
  ['second-write-timeout', 0, 'proposed', 'BOTH_RECORDS_ABSENT'],
  ['first-write-timeout', 0, 'proposed', 'ACCOUNT_ABSENT'],
] as const

for (const [fixture, code, status, reason] of fixtures) {
  test(`CLI read-only preview ${fixture}`, () => {
    const result = json(`${workflow} --fixture ${fixture}`, code)
    assert.equal(result.entry, workflow)
    assert.equal(result.status, status)
    assert.equal(result.reason, reason)
    const actions = result.data.proposedActions.map(({operation, dependsOn}) => [operation, dependsOn])
    assert.deepEqual(actions, reason === 'BOTH_RECORDS_ABSENT'
      ? [['counterparty create', []], ['account register', ['a1']]]
      : reason === 'ACCOUNT_ABSENT' ? [['account register', []]] : [])
    assert.deepEqual(result.data.requiredInputs, status === 'needs_input' ? ['bookingContext'] : [])
  })
}

test('standalone commands enforce prerequisites, permissions and scope', () => {
  for (const cmd of ['account lookup --fixture wrong-owner', 'counterparty lookup --fixture ready']) {
    const result = json(cmd, 0)
    assert.equal(result.status, 'ok')
    assert.ok(result.data.steps.length)
    assert.deepEqual(result.data.proposedActions, [])
  }
  for (const [op, fixture] of [['counterparty create', 'both-missing'], ['account register', 'account-missing']]) {
    const result = json(`${op} --fixture ${fixture}`, 0)
    assert.deepEqual(result.data.proposedActions.map(action => action.operation), [op])
    assert.equal(json(`${op} --fixture access-denied`, 4).status, 'denied')
  }
  assert.equal(json('account register --fixture both-missing', 3).status, 'needs_review')
})

test('stdin supplies a missing desk and rejects malformed or unauthorized overrides', () => {
  const cmd = `${workflow} --stdin`
  assert.equal(json(cmd, 0, '{"fixture":"missing-context","input":{"bookingContext":"DESK-A"}}').status, 'no_change')
  for (const input of [
    'LEAK-SECRET', '{} {}', '[]', 'null', '{}', '{"fixture":"unknown"}',
    '{"fixture":"ready","approval":true}', '{"fixture":"ready","permissions":["write"]}',
    '{"fixture":"ready","input":{"backend":"LEAK-SECRET"}}', '{"fixture":"ready","input":{"cnpj":1}}',
    '{"fixture":"ready","input":{"bookingContext":"DESK-Z"}}',
  ]) assert.equal(json(cmd, 2, input).status, 'invalid_input')
  assert.equal(json('account lookup --stdin', 2, '{"fixture":"ready","input":{"cnpj":"LEAK-SECRET"}}').status, 'invalid_input')
})

test('usage errors and attempted automation bypass are sanitized and never prompt', () => {
  const preview = `${workflow} --fixture both-missing`
  for (const cmd of [
    workflow, 'LEAK-SECRET', 'catalog --apply', `${workflow} --fixture LEAK-SECRET`, `${preview} --yes`,
    `${preview} --stdin`, `${preview} --apply`, `${workflow} --stdin --apply`, 'account lookup --fixture ready --apply',
  ]) assert.equal(json(cmd, 2, 'yes\n').status, 'invalid_input')
  assert.match(run(`${preview} --apply`, 2, 'yes\n').stderr, /Usage/)
  assert.match(run(preview, 0).stdout, /BOTH_RECORDS_ABSENT/)
})
