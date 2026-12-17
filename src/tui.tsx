import {useApp} from 'ink'
import {renderFullscreen} from './ui/terminal.js'
import {useEffect, useState} from 'react'
import {Keyboard, useKeypress} from './ui/use-keypress.js'
import {
  catalog,
  createCase,
  defaultActor,
  defaultInput,
  mask,
  validate,
  type Entry,
  type Input,
  type SupportCase,
} from './support.js'
import {Screen, type Line} from './ui/screen.js'
import {Investigation} from './ui/investigation.js'
import {Editor} from './ui/editor.js'

type Options = {entries?: Entry[]; factory?: typeof createCase}

export function App(props: Options) {
  return (
    <Keyboard>
      <Session {...props} />
    </Keyboard>
  )
}

function Session({entries = catalog, factory = createCase}: Options) {
  const [actor, setActor] = useState(defaultActor)
  const [entry, select] = useState<Entry>()
  const [session, start] = useState<SupportCase>()
  function home() {
    select(undefined)
    start(undefined)
  }
  if (!entry) return <Catalog {...{actor, entries, select}} />
  if (!session) return <Setup {...{actor, entry, factory, start, home}} />
  return <Investigation {...{entry, session, home, setActor}} />
}

function Catalog({
  actor,
  entries,
  select,
}: {
  actor: string
  entries: Entry[]
  select: (entry: Entry) => void
}) {
  const {exit} = useApp()
  const [focus, move] = useState(0)
  const [ready, setReady] = useState(false)
  const ordered: Entry[] = []
  const lines: Line[] = []
  for (const kind of ['workflow', 'operation']) {
    const group = entries.filter(entry => entry.kind === kind)
    if (lines.length) lines.push({text: ''})
    lines.push({
      text: (kind === 'workflow' ? 'Workflows' : 'Operations') + '  ' + group.length,
      tone: 'title',
    })
    for (const domain of new Set(group.map(entry => entry.domain))) {
      lines.push({text: '  ' + domain, tone: 'muted'})
      for (const entry of group.filter(item => item.domain === domain)) {
        const selected = focus === ordered.length
        ordered.push(entry)
        lines.push({text: (selected ? '  › ' : '    ') + entry.title, selected})
      }
    }
  }
  const current = ordered[focus]
  const detail: Line[] = [
    {text: 'sutura ' + current.name, tone: 'accent'},
    {text: ''},
    {text: current.purpose},
    {text: ''},
    {text: 'Required inputs', tone: 'muted'},
    {
      text:
        current.inputs
          .filter(f => f.required)
          .map(f => f.name)
          .join('  ·  ') || 'None',
    },
    {text: ''},
    {text: current.effects.length ? 'Changes after review' : 'Read only', tone: 'muted'},
    ...current.effects.map((op, index) => ({text: index + 1 + '  ' + op})),
    {text: ''},
    {text: 'Example', tone: 'muted'},
    {text: current.examples[0] ?? 'sutura ' + current.name + ' --help', tone: 'accent'},
  ]
  useKeypress((input, key) => {
    if (key.downArrow) move((focus + 1) % ordered.length)
    if (key.upArrow) move((focus + ordered.length - 1) % ordered.length)
    if (key.return) select(current)
    if (key.escape || input.toLowerCase() === 'q') exit()
  })
  useEffect(() => {
    setReady(true)
  }, [])
  if (!ready) return null
  return <Screen {...{actor, lines, detail}} section="Catalog" hints="↑↓ Choose   Enter Open   Q Quit" />
}

interface SetupProps {
  actor: string
  entry: Entry
  factory: typeof createCase
  start: (session: SupportCase) => void
  home: () => void
}

function Setup({actor, entry, factory, start, home}: SetupProps) {
  const [ready, setReady] = useState(false)
  const fixtures = Object.keys(entry.fixtures)
  const [index, choose] = useState(0)
  const [focus, move] = useState(0)
  const [editing, edit] = useState(false)
  const [error, warn] = useState('')
  const [input, update] = useState<Input>(() => defaultInput(entry, fixtures[0]))
  const field = entry.inputs[focus]?.name
  const fixture = fixtures[index]

  useKeypress(
    (char, key) => {
      if (key.escape) home()
      if (field && (key.upArrow || key.downArrow)) {
        move((focus + (key.downArrow ? 1 : -1) + entry.inputs.length) % entry.inputs.length)
      }
      if (key.leftArrow || key.rightArrow) {
        const next = (index + (key.rightArrow ? 1 : -1) + fixtures.length) % fixtures.length
        choose(next)
        update(defaultInput(entry, fixtures[next]))
        warn('')
      }
      if (key.return && field) edit(true)
      if (char.toLowerCase() === 'r') {
        try {
          start(factory(entry, fixture, input, actor))
        } catch {
          warn('Check the input values and try again.')
        }
      }
    },
    {isActive: !editing},
  )

  useEffect(() => {
    setReady(true)
  }, [])
  if (!ready) return null

  if (editing)
    return (
      <Editor
        actor={actor}
        field={entry.inputs[focus]}
        value={input[field]}
        cancel={() => edit(false)}
        save={value => {
          update(validate(entry, {...input, [field]: value}))
          edit(false)
          warn('')
        }}
      />
    )

  const detail: Line[] = [
    {text: entry.title, tone: 'title'},
    {text: entry.purpose},
    {text: ''},
    {text: 'Checks', tone: 'muted'},
    {text: entry.checks.map(id => id.replaceAll('-', ' ')).join(' → ') || 'Input and access validation'},
    {text: 'Possible changes', tone: 'muted'},
    {text: entry.effects.join(' → ') || 'None (read only)'},
    {text: 'Example', tone: 'muted'},
    {text: entry.examples[0], tone: 'accent'},
  ]
  const lines: Line[] = [
    {text: 'Scenario  ‹ ' + fixture + ' ›  ' + (index + 1) + '/' + fixtures.length, tone: 'title'},
    {text: ''},
    {text: 'Case inputs', tone: 'muted'},
    ...entry.inputs.map((field, i) => ({
      text:
        (i === focus ? '› ' : '  ') +
        (field.name + (field.required ? ' *' : '')).padEnd(17) +
        mask(field, input[field.name]),
      selected: i === focus,
    })),
    {text: entry.inputs[focus]?.description ?? '', tone: 'accent'},
    {text: ''},
    {text: '* Required   ·   Synthetic values only', tone: 'muted'},
  ]
  return (
    <Screen
      {...{actor, lines, detail, error}}
      section="Setup"
      hints="←→ Scenario   ↑↓ Field   Enter Edit   R Run checks   Esc Back"
    />
  )
}

export async function runTui(): Promise<void> {
  await renderFullscreen(<App />)
}
