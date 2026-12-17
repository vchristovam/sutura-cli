import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {Args, Command, Flags, Parser} from '@oclif/core'
import {
  catalog,
  createCase,
  exitCodes,
  failure,
  fieldOptions,
  fieldType,
  invalid,
  listCatalog,
  parseRequest,
  version,
  type Entry,
  type Result,
} from '../support.js'

function options(entry?: Entry) {
  const json = Flags.boolean({description: 'Print one read-only JSON result.'})
  return {
    json,
    ...(entry && {
      fixture: Flags.string({
        options: Object.keys(entry.fixtures),
        exclusive: ['stdin'],
        description: 'Load a synthetic scenario.',
      }),
      stdin: Flags.boolean({
        description: 'Read one JSON object containing fixture and optional input overrides.',
      }),
    }),
    ...(entry?.effects.length && {
      apply: Flags.boolean({
        exclusive: ['stdin', 'json'],
        description: 'Review changes and confirm once in a terminal. Enter cancels.',
      }),
    }),
  }
}

function usage(entry: Entry) {
  return [
    entry.name,
    ...entry.inputs.map(field => (field.required ? `<${field.name}>` : `[${field.name}]`)),
  ].join(' ')
}

export function help(entry?: Entry, entries = catalog): string {
  if (!entry) {
    return [
      'Sutura · simulated support',
      'Usage: sutura [--help | --version]',
      '       sutura catalog [--json]',
      '       sutura <command> --help',
      '       sutura <command> <arguments> [--json]',
      '       sutura <command> (--fixture ID | --stdin) [--json]',
      'Run sutura in a terminal to open the catalog. The support alias is also available.',
      ...entries.flatMap(item => [
        '',
        '  ' + usage(item) + (item.name === item.id ? '' : '  (alias: ' + item.id + ')'),
        '    ' + item.purpose,
      ]),
    ].join('\n')
  }
  const flags = Object.entries(options(entry)).map(([name, flag]) => ({...flag, name}))
  return [
    entry.title,
    entry.purpose,
    `Usage: sutura ${usage(entry)} ${entry.effects.length ? '[--json | --apply]' : '[--json]'}`,
    `       sutura ${entry.name} (--fixture ID | --stdin) [--json]`,
    ...(entry.effects.length ? [`       sutura ${entry.name} --fixture ID --apply`] : []),
    ...(entry.id === entry.name ? [] : ['Legacy topic: ' + entry.id]),
    'Direct arguments use the ' + entry.defaultFixture + ' demo scenario. Supply only one input source.',
    '',
    'Arguments in order',
    ...entry.inputs.flatMap(field => {
      const type = fieldType(field)
      const choices = fieldOptions(field)
      return [
        `  ${field.name} (${field.required ? 'required' : 'optional'})  ${field.description}` +
          (choices ? ' [' + choices.map(option => option.value).join(' | ') + ']' : '') +
          (field.example ? '  Example: ' + field.example : ''),
        ...(type === 'multiselect'
          ? ['    multiselect · comma-separated values or a JSON array on stdin']
          : type === 'boolean'
            ? ['    boolean · true or false']
            : type === 'enum'
              ? ['    enum · choose one']
              : []),
        ...(choices ?? []).map(
          ({value, label, description}) =>
            '    ' +
            value +
            (label !== value ? ' · ' + label : '') +
            (description ? ' — ' + description : ''),
        ),
      ]
    }),
    '',
    'Options',
    ...Parser.flagUsages(flags).map(([flag, description]) => ` ${flag}  ${description}`),
    'Checks: ' + (entry.checks.join(', ') || 'Input and access validation'),
    'Effects: ' + (entry.effects.join(', ') || 'Read only'),
    'Demo fixtures: ' + Object.keys(entry.fixtures).join(', '),
    'Results: ok = read complete, no_change = verified, proposed = preview only, applied = verified changes.',
    'needs_input = supply missing values, needs_review = investigate, pending = recheck later.',
    'invalid_input = check usage, denied = check access, failed = technical failure, cancelled = no writes.',
    'partial = some changes verified, unknown = uncertain outcome. Reconcile references before retrying.',
    'Examples:',
    ...entry.examples.map(example => '  ' + example),
  ].join('\n')
}

async function readRequest() {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) {
    if (!Buffer.isBuffer(chunk)) throw Error('Expected UTF-8 input')
    chunks.push(chunk)
  }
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
  for (const effect of result.data.effects)
    console.log(`${effect.reference} · ${effect.operation} · ${effect.outcome}`)
  console.log(result.summary)
  if (result.nextAction) console.log(result.nextAction)
}

export async function dispatch(argv: string[], entries = catalog): Promise<number> {
  const interactive = process.stdin.isTTY && process.stdout.isTTY
  const json = argv.includes('--json')
  const matches = (name: string) => name.split(' ').every((word, index) => argv[index] === word)
  const entry = entries.find(item => matches(item.name) || matches(item.id))
  const id = entry?.id ?? (argv[0] === 'catalog' ? 'catalog' : null)
  const command = entry && matches(entry.name) ? entry.name : id
  const args = argv.slice(command?.split(' ').length ?? 0)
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
    static override args = Object.fromEntries(
      (entry?.inputs ?? []).map(field => [
        field.name,
        Args.string({description: field.description, required: false, ignoreStdin: true}),
      ]),
    )
    static override description = entry?.purpose
    static override examples = entry?.examples ?? []

    protected override init() {
      this.warnIfCommandDeprecated()
      return Promise.resolve()
    }

    async run() {
      const {flags, args: values} = await this.parse(CatalogCommand)
      if (!entry) return finish(listCatalog(entries))
      if ((flags.apply && !interactive) || (flags.stdin && process.stdin.isTTY)) {
        return finish(invalid(id))
      }
      const external = flags.stdin || flags.fixture !== undefined
      if (external && Object.keys(values).length) return finish(invalid(id))
      if (!external && entry.inputs.some(field => field.required && !values[field.name]))
        return finish(invalid(id))
      const request = flags.stdin
        ? await readRequest()
        : external
          ? parseRequest({fixture: flags.fixture})
          : {fixture: entry.defaultFixture, input: values}
      const session = createCase(entry, request.fixture, request.input)
      try {
        const diagnosis = session.diagnose()
        if (!flags.apply || diagnosis.status !== 'proposed') return finish(diagnosis)
        show(diagnosis)
        return finish((await confirm()) ? session.confirm(diagnosis) : session.cancel())
      } catch {
        return finish(failure(id))
      }
    }
  }
  try {
    return await CatalogCommand.run(args, {
      root: fileURLToPath(new URL('../../', import.meta.url)),
      userPlugins: false,
      devPlugins: false,
    })
  } catch {
    return finish(invalid(id))
  }
}
