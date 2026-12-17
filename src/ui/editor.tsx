import {useState} from 'react'
import {useKeypress} from './use-keypress.js'
import {fieldOptions, fieldType, mask, type Argument, type FieldOption} from '../support.js'
import {Screen} from './screen.js'

type Props = {
  actor: string
  field: Argument
  value?: string
  reason?: string
  cancel: () => void
  save: (value: string) => void
}

export function Editor(props: Props) {
  const options = fieldOptions(props.field)
  return options ? (
    <Selector key={props.field.name} {...props} options={options} />
  ) : (
    <TextEditor key={props.field.name} {...props} />
  )
}

type SelectorProps = Props & {options: readonly FieldOption[]}

function Selector({actor, field, options, value, reason, cancel, save}: SelectorProps) {
  const multiple = fieldType(field) === 'multiselect'
  const required = Boolean(reason || field.required)
  const [selected, select] = useState(() => new Set(value ? value.split(',') : []))
  const [focus, move] = useState(() => {
    const initial = options.findIndex(option => selected.has(option.value))
    return Math.max(0, initial)
  })
  const [query, type] = useState('')
  const [error, warn] = useState('')
  const clearable = !required && !multiple
  const current = options[focus]

  useKeypress((text, key) => {
    if (key.escape) return cancel()
    warn('')
    if (key.upArrow || key.downArrow) {
      type('')
      const last = clearable ? options.length : options.length - 1
      move(index => Math.max(0, Math.min(last, index + (key.downArrow ? 1 : -1))))
    } else if (key.ctrl && text === 'u') {
      type('')
      if (multiple) select(new Set())
      else move(clearable ? options.length : 0)
    } else if (multiple && text === ' ' && current) {
      const next = new Set(selected)
      if (next.has(current.value)) next.delete(current.value)
      else next.add(current.value)
      select(next)
    } else if (key.return) {
      if (query && current?.value !== query) return warn('Choose a listed option.')
      const result = multiple
        ? options
            .filter(option => selected.has(option.value))
            .map(option => option.value)
            .join(',')
        : (current?.value ?? '')
      if (required && !result) return warn('A value is required.')
      try {
        save(result)
      } catch {
        warn('Check your selection.')
      }
    } else if (!multiple && !key.ctrl && !key.meta && (text || key.backspace || key.delete)) {
      const next = key.backspace || key.delete ? query.slice(0, -1) : query + text
      type(next.slice(0, 65))
      if (!next) return
      const exact = options.findIndex(option => option.value === next)
      const match = exact >= 0 ? exact : options.findIndex(option => option.value.startsWith(next))
      if (match >= 0) move(match)
      else warn('Choose a listed option.')
    }
  })

  const lines = options.map(({value, label, description}, index) => {
    const marker = multiple ? (selected.has(value) ? '[x] ' : '[ ] ') : selected.has(value) ? '● ' : '○ '
    return {
      text: (index === focus ? '› ' : '  ') + marker + label + (description ? ' · ' + description : ''),
      selected: index === focus,
    }
  })
  if (clearable) lines.push({text: (current ? '  ' : '› ') + 'Clear value', selected: !current})
  return (
    <Screen
      section="Select"
      actor={actor}
      error={error}
      hints={
        '↑↓ Move   ' +
        (multiple ? 'Space Toggle   Enter Save' : 'Enter Select') +
        (required && !multiple ? '' : '   Ctrl+U Clear') +
        '   Esc Back'
      }
      lines={[
        {text: field.name + (multiple ? ' · ' + selected.size + ' selected' : ''), tone: 'title'},
        {text: field.description},
        ...(reason ? [{text: reason}] : []),
        {text: ''},
        ...lines,
      ]}
    />
  )
}

function TextEditor({actor, field, reason, cancel, save}: Props) {
  const [draft, change] = useState('')
  const [error, warn] = useState('')
  useKeypress((text, key) => {
    if (key.escape) return cancel()
    if (key.return) {
      if (reason && !draft) return warn('A value is required.')
      try {
        save(draft)
      } catch {
        warn('Invalid value. ' + field.description)
      }
    } else if (key.backspace || key.delete) change(value => value.slice(0, -1))
    else if (key.ctrl && text === 'u') change('')
    else if (text && !key.ctrl && !key.meta) change(value => (value + text).slice(0, 65))
  })
  return (
    <Screen
      section="Edit"
      actor={actor}
      error={error}
      hints="Enter Save   Ctrl+U Clear   Esc Back"
      lines={[
        {text: reason || 'Replace the current value. Leave blank to clear.', tone: 'title'},
        {text: field.description},
        {
          text: '› ' + field.name + '  ' + (draft ? mask(field, draft) + ' (' + draft.length + ')' : '▏'),
          selected: true,
        },
      ]}
    />
  )
}
