import {useApp} from 'ink'
import {useEffect, useState} from 'react'
import {useKeypress} from './use-keypress.js'
import {mask, type Entry, type Field, type Result, type SupportCase} from '../support.js'
import {Editor} from './editor.js'
import {Screen, type Line} from './screen.js'

interface Props {
  entry: Entry
  session: SupportCase
  home: () => void
  setActor: (actor: string) => void
}

function state(outcome: string) {
  if (outcome === 'waiting') return 'waiting for input'
  if (outcome === 'skipped') return 'skipped'
  if (['timeout', 'denied', 'expired', 'rejected', 'unknown', 'stale'].includes(outcome)) return 'failed'
  return 'completed'
}

export function Investigation({entry, session, home, setActor}: Props) {
  const {exit} = useApp()
  const [result, display] = useState<Result>()
  const [focus, move] = useState(0)
  const [expanded, expand] = useState(false)
  const [editing, edit] = useState<Field>()
  const [picking, pick] = useState(false)
  const [finished, finish] = useState(false)
  const [applying, apply] = useState(false)
  const [expired, expire] = useState(false)
  const actor = session.actor

  function show(next: Result) {
    display(next)
    move(0)
    expand(false)
    edit(undefined)
    pick(false)
    apply(false)
  }

  useEffect(() => {
    if (result && !applying) return
    const timer = setTimeout(() => {
      show(result ? session.confirm(result) : session.diagnose())
    }, 40)
    return () => clearTimeout(timer)
  }, [result, applying, session])

  const review = result?.status === 'proposed'
  const pending = result?.status === 'pending' && !finished
  const required = result?.data.requiredInputs[0]
  const auth = result?.reason === 'ACCESS_EXPIRED'
  const active = review || pending || auth || !!required
  const steps = result?.data.steps ?? []
  const hints: string[] = []
  const lines: Line[] = [{text: entry.title, tone: 'title'}]

  useKeypress(
    (keyText, key) => {
      if (key.ctrl || (key.meta && !key.escape) || key.eventType === 'repeat') return
      const char = keyText.toLowerCase()
      if (key.upArrow || key.downArrow) {
        const count = picking ? entry.inputs.length : steps.length
        if (count) move((focus + (key.downArrow ? 1 : -1) + count) % count)
        return
      }
      if (picking) {
        if (key.return) edit(entry.inputs[focus].name)
        if (key.escape) {
          pick(false)
          move(0)
        }
        return
      }
      if (key.escape) {
        if (active || !result) show(session.cancel())
        else home()
        return
      }
      if (!result || applying) return
      if (char === ' ') expand(!expanded)
      if (char === 'q') exit()
      if (required && key.return) edit(required)
      if (pending && char === 'f') finish(true)
      if (auth && (char === 'a' || char === 'b')) {
        session.reauthenticate(char === 'a' ? actor : 'demo-backup')
        setActor(session.actor)
        expire(false)
        show(session.diagnose())
      }
      if (review) {
        if (char === 'e') {
          pick(true)
          move(0)
        }
        if (char === 'x') {
          session.demo.expired = true
          expire(true)
        }
        if (char === 'y') apply(true)
      }
      if (char === 'r' && (pending || !active)) {
        finish(false)
        display(undefined)
        move(0)
        expand(false)
      }
      if (!active && char === 'n') home()
    },
    {isActive: !editing},
  )

  if (editing)
    return (
      <Editor
        actor={actor}
        field={entry.inputs.find(field => field.name === editing)!}
        value={session.input[editing]}
        cancel={() => edit(undefined)}
        reason={required ? result?.nextAction || result?.summary : undefined}
        save={value => show(session.diagnose({[editing]: value}))}
      />
    )

  if (picking) {
    lines.push({text: 'Edit inputs and run checks again'})
    entry.inputs.forEach((field, i) =>
      lines.push({
        text: (focus === i ? '› ' : '  ') + field.name + '  ' + mask(field, session.input[field.name]),
        selected: focus === i,
      }),
    )
    return <Screen {...{actor, lines}} hints="↑↓ Field   Enter Edit   Esc Back" />
  }

  if (!result || applying) {
    const tasks = result
      ? ['Recheck facts and access', ...result.data.proposedActions.map(action => action.description)]
      : entry.checks.length
        ? entry.checks
        : ['Input and access validation']
    tasks.forEach((task, i) => lines.push({text: (i ? 'pending' : 'running') + ' · ' + task}))
    return <Screen {...{actor, lines}} hints="Esc Cancel" />
  }

  const success = ['applied', 'no_change', 'ok'].includes(result.status)
  lines.push({text: result.status + ' · ' + result.reason, tone: success ? 'success' : 'warning'}, {text: ''})
  const evidence: Line[] = []
  steps.forEach((step, i) => {
    const selected = focus === i
    const label = state(step.outcome)
    const mark = label === 'completed' ? '✓' : label === 'skipped' ? '·' : label === 'failed' ? '×' : '?'
    const name = step.id.replace(/^verify-(a\d+)-/, '$1 / ').replaceAll('-', ' ')
    evidence.push({
      text:
        (selected ? '› ' : '  ') +
        mark +
        ' ' +
        label.padEnd(10) +
        '  ' +
        name.padEnd(25) +
        '  ' +
        step.outcome.replaceAll('_', ' '),
      selected,
      tone: label === 'failed' ? 'warning' : label === 'skipped' ? 'muted' : undefined,
    })
    if (selected && expanded) {
      evidence.push(
        {text: '    ╭ ' + step.source + ' · ' + step.observedAt, tone: 'accent'},
        {text: '    │ ' + step.evidence},
        {text: '    ╰ ' + step.reason},
      )
    }
  })
  if (steps.length) hints.push('↑↓ Step', 'Space Details')
  if (review) {
    lines.push({text: 'Review all changes', tone: 'warning'})
    for (const text of result.data.review ?? []) lines.push({text})
    if (expired) lines.push({text: 'Session expired · Confirmation will require sign-in.', tone: 'warning'})
    hints.push('Y Confirm all', 'E Edit', 'X Expire access')
  } else {
    for (const effect of result.data.effects) {
      lines.push({
        text: effect.operation + ' · ' + effect.outcome + ' · ' + effect.reference,
        tone: effect.outcome === 'confirmed' ? 'success' : 'warning',
      })
    }
    if (!active) lines.push({text: 'Ticket summary · Select text to copy', tone: 'title'})
    lines.push({text: result.summary})
    if (result.nextAction) lines.push({text: result.nextAction})
    if (required) hints.push('Enter Supply ' + required)
    if (pending) hints.push('R Recheck delivery', 'F Finish pending')
    if (auth) hints.push('A Sign in again', 'B Switch to demo-backup')
    if (!active) hints.push('R Recheck', 'N New case', 'Q Quit')
  }
  if (active) hints.push('Esc Cancel')
  if (steps.length) lines.push({text: ''}, {text: 'Evidence  ' + steps.length, tone: 'muted'}, ...evidence)
  return (
    <Screen
      {...{actor, lines}}
      section={review ? 'Review' : active ? 'Investigation' : 'Result'}
      hints={hints.join('   ')}
    />
  )
}
