import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {type Result} from '../src/support.js'

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url))

export function run(command: string, code: number, input = '') {
  const args = command ? command.split(' ') : []
  const {status, stdout, stderr, error} = spawnSync(process.execPath, [cli, ...args], {
    input,
    encoding: 'utf8',
    timeout: 8000,
    env: {...process.env, DEBUG: 'oclif:parser', CLI_FLAGS_DEBUG: '1'},
  })
  assert.ifError(error)
  assert.equal(status, code, `${command}\n${stdout}\n${stderr}`)
  assert.doesNotMatch(stdout + stderr, /LEAK-SECRET|00DEMO00A00100|AC-42|Confirm all changes/)
  assert.ok(!(stdout + stderr).includes('\x1b['))
  return {stdout, stderr}
}

export function json(command: string, code: number, input = ''): Result {
  const {stdout, stderr} = run(`${command} --json`, code, input)
  assert.equal(stderr, '')
  const result = JSON.parse(stdout) as Result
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
