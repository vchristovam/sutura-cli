import {useInput} from 'ink'
import {useEffectEvent, useState} from 'react'
import {mask, type Field} from '../support.js'
import {Screen} from './screen.js'

type Props = {
  actor: string
  field: Field
  reason?: string
  cancel: () => void
  save: (value: string) => void
}

export function Editor({actor, field, reason, cancel, save}: Props) {
  const [draft, change] = useState('')
  const [error, warn] = useState('')
  const desk = field === 'bookingContext'
  useInput(useEffectEvent((text, key) => {
    if (key.escape) return cancel()
    if (key.return) {
      if (reason && !draft) return warn('A value is required.')
      try {save(draft)}
      catch {warn(desk ? 'Enter DESK-A or DESK-B.' : 'Use up to 64 letters, numbers or hyphens.')}
    } else if (key.backspace || key.delete) change(value => value.slice(0, -1))
    else if (key.ctrl && text === 'u') change('')
    else if (text && !key.ctrl && !key.meta) change(value => (value + text).slice(0, 65))
  }))
  return <Screen actor={actor} error={error} hints="Enter Save   Ctrl+U Clear   Esc Back" lines={[
    {text: reason || 'Replace the current value. Leave blank to clear.', tone: 'title'},
    {text: desk ? 'Enter DESK-A or DESK-B.' : 'Use synthetic values only.'},
    {text: '› ' + field + '  ' + (draft ? mask(field, draft) + ' (' + draft.length + ')' : '▏'), selected: true},
  ]}/>
}
