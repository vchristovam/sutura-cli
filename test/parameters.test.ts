import assert from 'node:assert/strict'
import test from 'node:test'
import {help} from '../src/commands/support.js'
import {
  createCase,
  definePipeline,
  fieldOptions,
  fieldType,
  listCatalog,
  mask,
  outcome,
  validate,
  validateRegistry,
  type Argument,
} from '../src/support.js'

const options = [
  {value: 'W', label: 'West', description: 'Pacific offices'},
  {value: 'E', label: 'East'},
]
const probe = definePipeline({
  name: 'parameters',
  title: 'Parameters',
  description: 'Check parameters',
  domain: 'Tests',
  arguments: [
    {name: 'region', description: 'Region', type: 'enum', options},
    {name: 'active', description: 'Active', type: 'boolean'},
    {name: 'areas', description: 'Areas', type: 'multiselect', options, required: false},
    {name: 'legacy', description: 'Legacy', choices: ['A', 'B'], required: false},
    {name: 'note', description: 'Note', required: false},
  ],
  fixtures: {ready: {input: {region: 'W', active: 'true', areas: 'W'}}},
  run: ({input}) => outcome('ok', 'CHECKED', JSON.stringify(input)),
})

await test('string and JSON selector values reach the pipeline as canonical strings', () => {
  validateRegistry([probe])
  for (const input of [
    {active: false, areas: ['E', 'W']},
    {active: 'false', areas: 'E,W'},
  ]) {
    const session = createCase(probe, 'ready', input)
    assert.deepEqual(session.input, {region: 'W', active: 'false', areas: 'W,E', legacy: '', note: ''})
    assert.equal(session.diagnose().summary, JSON.stringify(session.input))
  }
  assert.deepEqual(validate(probe, {areas: [], legacy: ''}), {areas: '', legacy: ''})
  assert.deepEqual(validate(probe, {active: true, areas: ''}), {active: 'true', areas: ''})
})

await test('rejects invalid values, duplicates, wrong JSON types and prototype keys', () => {
  for (const areas of [
    'W,W',
    'W, E',
    'W,',
    ',E',
    'W,,E',
    'West',
    ['E', 'E'],
    ['W,E'],
    ['W', 1],
    null,
    true,
  ]) {
    assert.throws(() => createCase(probe, 'ready', {areas}))
  }
  for (const input of [
    {region: 'West'},
    {region: ['W']},
    {active: 'yes'},
    {active: 1},
    {active: ['true']},
    {legacy: 'C'},
    {note: 'W,E'},
    {note: true},
    {note: ['W']},
    {constructor: 'A'},
    JSON.parse('{"__proto__":"A"}') as unknown,
    Object.create({region: 'W'}) as unknown,
  ])
    assert.throws(() => validate(probe, input))
  const restricted = {...probe, inputs: [{...probe.inputs[2], validate: (v: string) => v === 'W,E'}]}
  assert.throws(() => validate(restricted, {areas: 'E'}))
  assert.deepEqual(validate(restricted, {areas: ['E', 'W']}), {areas: 'W,E'})
})

await test('labels are displayed only for known selections and never override protected masking', () => {
  const [region, active, areas, legacy, note] = probe.inputs
  assert.equal(mask(region, 'E'), 'East')
  assert.equal(mask(active, 'false'), 'No')
  assert.equal(mask(areas, 'E,W'), 'West, East')
  assert.equal(mask(legacy, 'B'), 'B')
  assert.equal(mask(areas, ''), '(unset)')
  assert.equal(mask(areas, 'W,SECRET'), '***')
  assert.equal(mask(note, 'SECRET'), '***ET')
  for (const name of ['accountRef', 'cnpj', 'ticketRef']) {
    const field = {...region, name, options: [{value: 'SECRET', label: 'SECRET'}]}
    assert.equal(mask(field, 'SECRET'), '***ET')
    assert.throws(() => validateRegistry([{...probe, inputs: [field], fixtures: {ready: {}}}]))
    assert.throws(() => validateRegistry([{...probe, inputs: [{...legacy, name}], fixtures: {ready: {}}}]))
  }
})

await test('registration rejects ambiguous or unsafe declarations and invalid fixture defaults', () => {
  for (const invalid of [
    {type: 'date'},
    {type: 'enum'},
    {type: 'multiselect', options: []},
    {options},
    {type: 'boolean', options},
    {type: 'enum', options, choices: ['W']},
    {type: 'boolean', format: 'whole-units'},
    {choices: []},
    {choices: ['A', 'A']},
    {name: 'toString'},
    {name: 'constructor'},
    {name: 'prototype'},
    ...[
      [options[0], options[0]],
      [options[0], {...options[1], label: 'West'}],
      [{value: 'W,E', label: 'West'}],
      [{value: 'W', label: ' '}],
      [{value: 'W'}],
      [{...options[0], description: '\n'}],
      [Object.create(options[0]) as unknown],
    ].map(options => ({type: 'enum', options})),
  ]) {
    const field = {...probe.inputs[4], ...invalid} as Argument & {required: boolean}
    assert.throws(() => validateRegistry([{...probe, inputs: [field], fixtures: {ready: {}}}]))
  }
  for (const input of [{areas: 'E,E'}, {region: 'X'}, {active: 'No'}]) {
    assert.throws(() => validateRegistry([{...probe, fixtures: {ready: {input}}}]))
  }
})

await test('help and catalog include selector metadata and legacy choices', () => {
  const inputs = listCatalog([probe]).data.entries![0].inputs
  assert.deepEqual(inputs.map(fieldType), ['enum', 'boolean', 'multiselect', 'enum', 'string'])
  assert.deepEqual(inputs[0].options?.[0], options[0])
  assert.deepEqual(
    inputs[1].options?.map(option => option.label),
    ['Yes', 'No'],
  )
  assert.deepEqual(inputs[3].choices, ['A', 'B'])
  assert.deepEqual(fieldOptions(probe.inputs[3]), [
    {value: 'A', label: 'A'},
    {value: 'B', label: 'B'},
  ])
  const usage = help(probe)
  for (const text of ['W · West', 'Pacific offices', 'false · No', 'comma-separated', '[A | B]']) {
    assert.ok(usage.includes(text), usage)
  }
})
