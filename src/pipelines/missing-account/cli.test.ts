import assert from 'node:assert/strict'
import test from 'node:test'
import {json, run} from '../../../test/cli-helpers.js'

const workflow = 'settlement missing-account'
const inline = 'missing-account AC-42 00DEMO00A00100'

await test('positional arguments select the actual target and keep the canonical v1 entry', () => {
  const result = json(inline, 0)
  assert.equal(result.entry, workflow)
  assert.equal(result.reason, 'BOTH_RECORDS_ABSENT')
  assert.deepEqual(
    result.data.proposedActions.map(a => a.operation),
    ['counterparty create', 'account register'],
  )
  assert.equal(json('missing-account AC-91 00DEMO00A00100', 3).reason, 'SOURCE_UNVERIFIED')
  assert.equal(json('missing-account AC-42 OTHER', 3).reason, 'SOURCE_UNVERIFIED')
  assert.equal(json(inline + ' DESK-B DEMO-12', 0).summary.startsWith('DEMO-12'), true)
})

await test('bad arity, mixed sources and automation never approve inline changes', () => {
  for (const command of [
    'missing-account AC-42',
    inline + ' DESK-A DEMO-17 EXTRA',
    inline + ' DESK-X',
    inline + ' --stdin',
    inline + ' --fixture ready',
    inline + ' --apply',
    inline + ' --yes',
    inline + ' --approval LEAK-SECRET',
  ]) {
    assert.equal(json(command, 2, 'yes\n').reason, 'INVALID_INPUT')
  }
  run(inline + ' --apply', 2, 'yes\n')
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
  await test(`CLI read-only preview ${fixture}`, () => {
    const result = json(`${workflow} --fixture ${fixture}`, code)
    assert.equal(result.entry, workflow)
    assert.equal(result.status, status)
    assert.equal(result.reason, reason)
    const actions = result.data.proposedActions.map(({operation, dependsOn}) => [operation, dependsOn])
    assert.deepEqual(
      actions,
      reason === 'BOTH_RECORDS_ABSENT'
        ? [
            ['counterparty create', []],
            ['account register', ['a1']],
          ]
        : reason === 'ACCOUNT_ABSENT'
          ? [['account register', []]]
          : [],
    )
    assert.deepEqual(result.data.requiredInputs, status === 'needs_input' ? ['bookingContext'] : [])
  })
}

await test('stdin supplies a missing desk and rejects malformed or unauthorized overrides', () => {
  const cmd = `${workflow} --stdin`
  assert.equal(
    json(cmd, 0, '{"fixture":"missing-context","input":{"bookingContext":"DESK-A"}}').status,
    'no_change',
  )
  for (const input of [
    'LEAK-SECRET',
    '{} {}',
    '[]',
    'null',
    '{}',
    '{"fixture":"unknown"}',
    '{"fixture":"ready","approval":true}',
    '{"fixture":"ready","permissions":["write"]}',
    '{"fixture":"ready","input":{"backend":"LEAK-SECRET"}}',
    '{"fixture":"ready","input":{"cnpj":1}}',
    '{"fixture":"ready","input":{"bookingContext":"DESK-Z"}}',
  ])
    assert.equal(json(cmd, 2, input).status, 'invalid_input')
  assert.equal(
    json('account lookup --stdin', 2, '{"fixture":"ready","input":{"cnpj":"LEAK-SECRET"}}').status,
    'invalid_input',
  )
})

await test('usage errors and attempted automation bypass are sanitized and never prompt', () => {
  assert.match(run(workflow, 2).stderr, /Usage/)
  const preview = `${workflow} --fixture both-missing`
  for (const cmd of [
    workflow,
    'LEAK-SECRET',
    'catalog --apply',
    `${workflow} --fixture LEAK-SECRET`,
    `${preview} --yes`,
    `${preview} --stdin`,
    `${preview} --apply`,
    `${workflow} --stdin --apply`,
    'account lookup --fixture ready --apply',
  ])
    assert.equal(json(cmd, 2, 'yes\n').status, 'invalid_input')
  assert.match(run(`${preview} --apply`, 2, 'yes\n').stderr, /Usage/)
  assert.match(run(preview, 0).stdout, /BOTH_RECORDS_ABSENT/)
})
