import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, mkdtempSync, readdirSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import pkg from '../package.json' with {type: 'json'}

const npm = process.env.npm_execpath
assert.ok(npm, 'Run this check with npm run test:package')
const cwd = mkdtempSync(join(tmpdir(), 'sutura-package-'))
const windows = process.platform === 'win32'

function run(bin, args) {
  const file = join('node_modules', '.bin', windows ? bin + '.cmd' : bin)
  const options = {cwd, encoding: 'utf8', timeout: 15000}
  return (
    windows
      ? execFileSync('cmd.exe', ['/d', '/c', file, ...args], options)
      : execFileSync(join(cwd, file), args, options)
  ).trim()
}

try {
  execFileSync(process.execPath, [npm, 'pack', '--pack-destination', cwd, '--silent'], {stdio: 'inherit'})
  const [tarball] = readdirSync(cwd)
  assert.ok(tarball?.endsWith('.tgz'), 'npm pack must produce a tarball')
  execFileSync(
    process.execPath,
    [
      npm,
      'install',
      '--prefix',
      cwd,
      '--ignore-scripts',
      '--prefer-offline',
      '--no-audit',
      '--no-fund',
      join(cwd, tarball),
    ],
    {cwd, stdio: 'inherit'},
  )

  const installed = join(cwd, 'node_modules', pkg.name)
  for (const file of [
    'README.md',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'docs/commands.md',
    'docs/releases.md',
  ]) {
    assert.ok(existsSync(join(installed, file)), `Missing packaged documentation: ${file}`)
  }
  assert.ok(!readdirSync(join(installed, 'dist'), {recursive: true}).some(file => file.endsWith('.test.js')))
  for (const bin of ['sutura', 'support']) {
    assert.equal(run(bin, ['--version']), pkg.version)
    const result = JSON.parse(run(bin, ['catalog', '--json']))
    assert.equal(result.status, 'ok')
    assert.ok(result.data.entries.length > 0)
    console.log(`Installed ${bin} ${pkg.version} with ${result.data.entries.length} catalog entries.`)
  }
} finally {
  rmSync(cwd, {recursive: true, force: true})
}
