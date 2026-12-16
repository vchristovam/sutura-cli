import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'

test('colocated tests run without shipping and deleted pipelines disappear on rebuild', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'sutura-build-'))
  t.after(() => rmSync(cwd, {recursive: true, force: true}))
  const root = join(import.meta.dirname, '..')
  for (const file of ['package.json', 'tsconfig.json', 'tsconfig.build.json']) {
    copyFileSync(join(root, file), join(cwd, file))
  }
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction')

  const env = {...process.env}
  delete env.NODE_TEST_CONTEXT
  const run = (script: string) => execFileSync('npm', ['run', script], {cwd, env, encoding: 'utf8'})
  const probe = join(cwd, 'src/pipelines/probe')
  mkdirSync(probe, {recursive: true})
  writeFileSync(join(probe, 'index.ts'), 'export const value = 42')
  for (const ext of ['ts', 'tsx']) {
    writeFileSync(join(probe, `probe-${ext}.test.${ext}`), `
      import test from 'node:test'
      import assert from 'node:assert/strict'
      import {value} from './index.js'
      test('nested ${ext} probe', () => assert.equal(value, 42))
    `)
  }

  run('build')
  const output = join(cwd, 'dist/pipelines/probe')
  assert.ok(statSync(join(output, 'index.js')).isFile())
  const result = run('test:unit')
  for (const ext of ['ts', 'tsx']) {
    assert.ok(result.includes(`nested ${ext} probe`), result)
    assert.throws(() => statSync(join(output, `probe-${ext}.test.js`)), {code: 'ENOENT'})
  }

  rmSync(probe, {recursive: true})
  writeFileSync(join(cwd, 'src/current.ts'), 'export const current = true')
  run('build')
  assert.throws(() => statSync(join(output, 'index.js')), {code: 'ENOENT'})
  assert.match(readFileSync(join(cwd, 'dist/current.js'), 'utf8'), /current = true/)
})
