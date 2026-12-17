import assert from 'node:assert/strict'
import {execFileSync, spawnSync} from 'node:child_process'
import {cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {runNpm} from './npm.js'
import {
  catalog,
  createCase,
  definePipeline,
  listCatalog,
  mask,
  outcome,
  validateRegistry,
  type Result,
} from '../src/support.js'

const probe = definePipeline({
  name: 'probe',
  description: 'Probe a region',
  domain: 'Tests',
  title: 'Probe',
  arguments: [{name: 'region', description: 'Target region', choices: ['WEST', 'EAST']}],
  fixtures: {'local-only': {input: {region: 'WEST'}}},
  run: ({input}) => outcome('ok', input.region === 'WEST' ? 'WEST_REGION' : 'EAST_REGION', 'Region checked.'),
})

await test('collision with a reserved command, slug or alias rejects the whole catalog', () => {
  for (const name of ['catalog', 'account', 'probe']) {
    assert.throws(() => validateRegistry([...catalog, probe, {...probe, name, id: name}]))
  }
})

await test('invalid field values fail before execution and local fixtures stay private', () => {
  assert.throws(() => createCase(probe, 'local-only', {region: 'OUTSIDE'}))
  assert.throws(() => createCase(probe, 'ready'))
  assert.throws(() => createCase(probe, 'local-only', {approval: 'YES'}))
  assert.equal(createCase(probe, 'local-only').diagnose().reason, 'WEST_REGION')
  assert.equal(createCase(probe, 'local-only', {region: 'EAST'}).diagnose().reason, 'EAST_REGION')
  assert.doesNotMatch(JSON.stringify(listCatalog([probe])), /"input":|"scenario":/)
})

await test('quantities must be explicitly visible and cannot override protected identifiers', () => {
  const field = {name: 'quantity', description: 'Whole units', required: true}
  const quantity = {...field, format: 'whole-units'} as const
  assert.notEqual(mask(field, '123456'), '123456')
  assert.equal(mask(quantity, '123456'), '123456')
  assert.notEqual(mask(quantity, 'LEAK-SECRET'), 'LEAK-SECRET')
  for (const name of ['accountRef', 'cnpj', 'ticketRef', 'bookingContext']) {
    const protectedField = {...quantity, name}
    assert.throws(() =>
      validateRegistry([{...probe, inputs: [protectedField], fixtures: {'local-only': {}}}]),
    )
  }
})

await test('undeclared proposals cannot reach the approval or write path', () => {
  const eligible = catalog.find(entry => entry.id === 'counterparty create')!
  assert.equal(createCase(eligible, 'both-missing').diagnose().status, 'proposed')
  const c = createCase({...eligible, effects: []}, 'both-missing')
  const review = c.diagnose()
  assert.equal(review.reason, 'INVALID_PROPOSAL')
  assert.deepEqual(review.data.proposedActions, [])
  assert.equal(c.confirm(review).status, 'failed')
  assert.deepEqual(c.demo.attempts, [])
})

await test('folder lifecycle discovers a new procedure and removes its compiled and documented traces', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'sutura-registry-'))
  t.after(() => rmSync(cwd, {recursive: true, force: true}))
  const root = join(import.meta.dirname, '..')
  for (const file of ['src', 'scripts', 'package.json', 'tsconfig.json', 'tsconfig.build.json']) {
    cpSync(join(root, file), join(cwd, file), {recursive: true})
  }
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction')
  mkdirSync(join(cwd, 'docs'))
  const env = {...process.env}
  delete env.NODE_TEST_CONTEXT
  const run = (args: string[]) => execFileSync(process.execPath, args, {cwd, env, encoding: 'utf8'})
  const dest = join(cwd, 'src/pipelines/check-region')
  cpSync(join(root, 'templates/check-region'), dest, {recursive: true})
  for (const present of [true, false]) {
    if (!present) rmSync(dest, {recursive: true})
    runNpm(cwd, 'run', 'docs')
    const source = run([
      '--import',
      'tsx',
      '--input-type=module',
      '-e',
      "import {catalog} from './src/support.ts'; console.log(JSON.stringify(catalog.map(entry => entry.id)))",
    ])
    const built = JSON.parse(run(['dist/cli.js', 'catalog', '--json'])) as Result
    const ids = JSON.parse(source) as string[]
    assert.deepEqual(
      ids,
      built.data.entries?.map(entry => entry.id),
    )
    assert.equal(ids.includes('check-region'), present)
    assert.equal(run(['dist/cli.js', '--help']).includes('check-region'), present)
    assert.equal(readFileSync(join(cwd, 'docs/commands.md'), 'utf8').includes('check-region'), present)
    const frame = run([
      '--input-type=module',
      '-e',
      `
      import {render} from 'ink-testing-library'
      import {createElement, act} from 'react'
      import {App} from './dist/tui.js'
      globalThis.IS_REACT_ACT_ENVIRONMENT = true
      let ui
      await act(async () => {ui = render(createElement(App))})
      console.log(ui.lastFrame())
      await act(async () => ui.unmount())
    `,
    ])
    assert.equal(frame.includes('Check region'), present, frame)
    if (present) {
      const inline = JSON.parse(run(['dist/cli.js', 'check-region', 'WEST', '--json'])) as Result
      assert.equal(inline.reason, 'WEST_REGION')
      const east = spawnSync(process.execPath, ['dist/cli.js', 'check-region', 'EAST', '--json'], {
        cwd,
        env,
        encoding: 'utf8',
      })
      assert.equal(east.status, 3)
      assert.equal((JSON.parse(east.stdout) as Result).reason, 'OTHER_REGION')
      const result = JSON.parse(
        run(['dist/cli.js', 'check-region', '--fixture', 'local-only', '--json']),
      ) as Result
      assert.equal(result.reason, 'WEST_REGION')
      assert.deepEqual(result.data.effects, [])
    }
  }
})
