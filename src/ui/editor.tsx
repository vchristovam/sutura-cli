import {useState} from 'react'
import {useKeypress} from './use-keypress.js'
import {mask, type Argument} from '../support.js'
import {Screen} from './screen.js'

type Props = {
  actor: string
  field: Argument
  reason?: string
  cancel: () => void
  save: (value: string) => void
}

export function Editor({actor, field, reason, cancel, save}: Props) {
  const [draft, change] = useState('')
  const [error, warn] = useState('')
  const guidance = field.choices ? 'Enter ' + field.choices.join(' or ') + '.' : field.description
  useKeypress((text, key) => {
    if (key.escape) return cancel()
    if (key.return) {
      if (reason && !draft) return warn('A value is required.')
      try {
        save(draft)
      } catch {
        warn(field.choices ? guidance : 'Invalid value. ' + guidance)
      }
    } else if (key.backspace || key.delete) change(value => value.slice(0, -1))
    else if (key.ctrl && text === 'u') change('')
    else if (text && !key.ctrl && !key.meta) change(value => (value + text).slice(0, 65))
  })
  return (
    <Screen
      actor={actor}
      error={error}
      hints="Enter Save   Ctrl+U Clear   Esc Back"
      lines={[
        {text: reason || 'Replace the current value. Leave blank to clear.', tone: 'title'},
        {text: guidance},
        {
          text:
            '› ' + field.name + '  ' + (draft ? mask(field.name, draft) + ' (' + draft.length + ')' : '▏'),
          selected: true,
        },
      ]}
    />
  )
}
