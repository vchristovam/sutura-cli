import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {Command, Flags, Parser} from '@oclif/core'
import {
  catalog, createCase, exitCodes, failure, invalid, listCatalog,
  parseRequest, version, type Entry, type Result,
} from '../support.js'

function options(entry?: Entry) {
  const json = Flags.boolean({description: 'Print one read-only JSON result.'})
  return {
    json,
    ...(entry && {
      fixture: Flags.string({options: Object.keys(entry.fixtures), exclusive: ['stdin'], description: 'Load a synthetic scenario.'}),
      stdin: Flags.boolean({description: 'Read one JSON object containing fixture and optional input overrides.'}),
    }),
    ...(entry?.effects.length && {
      apply: Flags.boolean({exclusive: ['stdin', 'json'], description: 'Review changes and confirm once in a terminal. Enter cancels.'}),
    }),
  }
}

export function help(entry?: Entry, entries = catalog): string {
  if (!entry) {
    return [
      'Support · simulated demo',
      'Usage: support [--help | --version]',
      '       support catalog [--json]',
      '       support <command> --help',
      '       support <command> (--fixture ID | --stdin) [--json]',
      'Run support in a terminal to open the interactive catalog.',
      ...entries.map(item => `  ${item.id}  ${item.purpose}`),
    ].join('\n')
  }
  const flags = Object.entries(options(entry)).map(([name, flag]) => ({...flag, name}))
  return [
    entry.title, entry.purpose,
    `Usage: support ${entry.id} (--fixture ID | --stdin) [--json]`,
    ...(entry.effects.length ? [`       support ${entry.id} --fixture ID --apply`] : []),
    ...Parser.flagUsages(flags).map(([flag, description]) => ` ${flag}  ${description}`),
    'Inputs: ' + entry.inputs.map(input => input.name + (input.required ? ' (required)' : '')).join(', '),
    'Checks: ' + entry.checks.join(', '),
    'Effects: ' + (entry.effects.join(', ') || 'Read only'),
    'Demo fixtures: ' + Object.keys(entry.fixtures).join(', '),
    'Results: ok = read complete, no_change = verified, proposed = preview only, applied = verified changes.',
    'needs_input = supply missing values, needs_review = investigate, pending = recheck later.',
    'invalid_input = check usage, denied = check access, failed = technical failure, cancelled = no writes.',
    'partial = some changes verified, unknown = uncertain outcome. Reconcile references before retrying.',
    'Examples:', ...entry.examples.map(example => '  ' + example),
  ].join('\n')
}

async function readRequest() {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const text = new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks))
  return parseRequest(JSON.parse(text))
}

async function confirm(): Promise<boolean> {
  const terminal = createInterface({input: process.stdin, output: process.stdout})
  terminal.once('SIGINT', () => terminal.close())
  try {
    terminal.setPrompt('Confirm all changes? [y/N] ')
    terminal.prompt()
    for await (const line of terminal) return /^(y|yes)$/i.test(line.trim())
    return false
  } finally {
    terminal.close()
  }
}

function show(result: Result) {
  console.log(`DEMO · ${result.status} · ${result.reason}`)
  for (const step of result.data.steps) console.log(`  ${step.id}: ${step.evidence} · ${step.reason}`)
  if (result.data.requiredInputs.length) console.log('Required: ' + result.data.requiredInputs.join(', '))
  for (const line of result.data.review ?? []) console.log(line)
  for (const effect of result.data.effects) console.log(`${effect.reference} · ${effect.operation} · ${effect.outcome}`)
  console.log(result.summary)
  if (result.nextAction) console.log(result.nextAction)
}

export async function dispatch(argv: string[], entries = catalog): Promise<number> {
  const interactive = process.stdin.isTTY && process.stdout.isTTY
  const json = argv.includes('--json')
  const entry = entries.find(item => item.id.split(' ').every((word, index) => argv[index] === word))
  const id = entry?.id ?? (argv[0] === 'catalog' ? 'catalog' : null)
  const args = argv.slice(id?.split(' ').length ?? 0)
  function finish(result: Result) {
    if (json) console.log(JSON.stringify(result))
    else if (result.status === 'invalid_input') console.error(result.summary + '\n' + help(entry, entries))
    else if (id === 'catalog' && result.status === 'ok') console.log(help(undefined, entries))
    else show(result)
    return exitCodes[result.status]
  }

  if (argv.length === 1 && argv[0] === '--version') {
    console.log(version)
    return 0
  }
  if (args.length === 1 && args[0] === '--help') {
    console.log(help(entry, entries))
    return 0
  }
  if (!argv.length && interactive) {
    const {runTui} = await import('../tui.js')
    await runTui()
    return 0
  }
  if (!id) return finish(invalid(null))

  class CatalogCommand extends Command {
    static override id = id ?? 'catalog'
    static override flags = options(entry)
    static override description = entry?.purpose
    static override examples = entry?.examples ?? []

    protected override async init() {
      this.warnIfCommandDeprecated()
    }

    async run() {
      const {flags} = await this.parse(CatalogCommand)
      if (!entry) return finish(listCatalog(entries))
      if ((flags.apply && !interactive) || (flags.stdin && process.stdin.isTTY)) {
        return finish(invalid(id))
      }
      const request = flags.stdin ? await readRequest() : parseRequest({fixture: flags.fixture})
      const session = createCase(entry, request.fixture, request.input)
      try {
        const diagnosis = session.diagnose()
        if (!flags.apply || diagnosis.status !== 'proposed') return finish(diagnosis)
        show(diagnosis)
        return finish(await confirm() ? session.confirm(diagnosis) : session.cancel())
      } catch {
        return finish(failure(id))
      }
    }
  }
  try {
    return await CatalogCommand.run(args, {
      root: fileURLToPath(new URL('../../', import.meta.url)), userPlugins: false, devPlugins: false,
    })
  } catch {
    return finish(invalid(id))
  }
}
