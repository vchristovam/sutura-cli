import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {runNpm} from './npm.js'
import pkg from '../package.json' with {type: 'json'}

await test('a release consumes its notes, selects the highest bump and keeps the lockfile and history', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'sutura-version-'))
  t.after(() => rmSync(cwd, {recursive: true, force: true}))
  const root = join(import.meta.dirname, '..')
  mkdirSync(join(cwd, '.changeset'))
  mkdirSync(join(cwd, 'scripts'))
  for (const file of [
    'package.json',
    'package-lock.json',
    'CHANGELOG.md',
    '.changeset/config.json',
    'scripts/check-release.mjs',
  ]) {
    copyFileSync(join(root, file), join(cwd, file))
  }
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'), 'junction')
  execFileSync('git', ['init', '-q', '-b', 'main'], {cwd})

  const notes = ['patch', 'minor'].map(bump => {
    const path = join(cwd, '.changeset', bump + '.md')
    writeFileSync(path, `---\n"${pkg.name}": ${bump}\n---\n\nSample ${bump} change.\n`)
    return path
  })
  const [major, minor] = pkg.version.split('.').map(Number)
  const expected = `${major}.${minor + 1}.0`
  runNpm(cwd, 'run', 'release:version')
  const manifest = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as typeof pkg
  assert.equal(manifest.version, expected)
  const changelog = readFileSync(join(cwd, 'CHANGELOG.md'), 'utf8')
  const headings = [...changelog.matchAll(/^## (.+)$/gm)].map(match => match[1])
  assert.deepEqual(headings.slice(0, 2), [expected, pkg.version])
  for (const path of notes) assert.throws(() => readFileSync(path), {code: 'ENOENT'})
  const lockfile = join(cwd, 'package-lock.json')
  const lock = JSON.parse(readFileSync(lockfile, 'utf8')) as {
    version: string
    packages: Record<string, {version: string}>
  }
  assert.equal(lock.version, expected)
  assert.equal(lock.packages[''].version, expected)
  lock.packages[''].version = pkg.version
  writeFileSync(lockfile, JSON.stringify(lock))
  const check = execFileSync.bind(null, process.execPath, ['scripts/check-release.mjs'], {cwd, stdio: 'pipe'})
  assert.throws(check, /Root package version is stale/)
})
