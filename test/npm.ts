import {execFileSync} from 'node:child_process'
import {dirname, join} from 'node:path'

export function runNpm(cwd: string, ...args: string[]) {
  const env = {...process.env}
  delete env.NODE_TEST_CONTEXT
  const npm = env.npm_execpath ?? join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  const options = {cwd, env, encoding: 'utf8'} as const
  if (env.npm_execpath || process.platform === 'win32') {
    return execFileSync(process.execPath, [npm, ...args], options)
  }
  return execFileSync('npm', args, options)
}
