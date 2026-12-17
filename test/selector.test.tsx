import assert from 'node:assert/strict'
import {afterEach, test} from 'node:test'
import {setImmediate} from 'node:timers/promises'
import {cleanup, render} from 'ink-testing-library'
import {act} from 'react'
import type {Argument} from '../src/support.js'
import {Editor} from '../src/ui/editor.js'
import {Keyboard} from '../src/ui/use-keypress.js'

afterEach(cleanup)

const down = '\x1b[B'
const up = '\x1b[A'
const enter = '\r'
const clear = '\x15'
const field = {name: 'scope', description: 'Choose scope'}
const options = [
  {value: 'a', label: 'Accounts', description: 'Settlement references'},
  {value: 'b', label: 'Bookings'},
]

async function edit(argument: Argument, value?: string) {
  const saved: string[] = []
  let cancelled = false
  const ui = render(
    <Keyboard>
      <Editor
        field={argument}
        actor="demo"
        value={value}
        save={result => saved.push(result)}
        cancel={() => {
          cancelled = true
        }}
      />
    </Keyboard>,
  )
  await setImmediate()
  async function press(...keys: string[]) {
    const environment = globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT?: boolean}
    const previous = environment.IS_REACT_ACT_ENVIRONMENT
    environment.IS_REACT_ACT_ENVIRONMENT = true
    try {
      for (const key of keys) {
        await act(async () => {
          ui.stdin.write(key)
          await setImmediate()
        })
      }
    } finally {
      environment.IS_REACT_ACT_ENVIRONMENT = previous
    }
  }
  return {ui, saved, press, cancelled: () => cancelled, frame: () => ui.lastFrame() ?? ''}
}

await test('enum starts on the saved value and saves the focused option by ID', async () => {
  const {frame, press, saved} = await edit({...field, type: 'enum', options}, 'b')
  assert.match(frame(), /› ● Bookings/)
  await press(up)
  assert.match(frame(), /› ○ Accounts · Settlement references/)
  assert.deepEqual(saved, [])
  await press(enter)
  assert.deepEqual(saved, ['a'])
})

await test('boolean uses canonical values and optional fields can be cleared', async () => {
  const argument = {...field, type: 'boolean'} as const
  const first = await edit(argument)
  await first.press(down, enter)
  assert.deepEqual(first.saved, ['false'])
  first.ui.unmount()
  const next = await edit(argument, 'false')
  assert.match(next.frame(), /› ● No/)
  await next.press(clear, enter)
  assert.deepEqual(next.saved, [''])
})

await test('multiselect validates required input and orders selections by declaration', async () => {
  const {frame, press, saved} = await edit({...field, type: 'multiselect', required: true, options})
  await press(enter)
  assert.match(frame(), /A value is required/)
  await press(down, ' ', up, ' ')
  assert.match(frame(), /2 selected/)
  assert.deepEqual(saved, [])
  await press(enter)
  assert.deepEqual(saved, ['a,b'])
})

await test('multiselect edits a local draft and Escape discards changes', async () => {
  const {frame, press, saved, cancelled} = await edit({...field, type: 'multiselect', options}, 'a,b')
  await press(' ')
  assert.match(frame(), /\[ \] Accounts/)
  assert.match(frame(), /\[x\] Bookings/)
  await press('\x1b')
  assert.equal(cancelled(), true)
  assert.deepEqual(saved, [])
})

await test('a narrow terminal keeps the focused choice visible in a long list', async () => {
  const choices = Array.from({length: 30}, (_, i) => 'Desk-' + i)
  const {ui, press, frame, saved} = await edit({...field, choices}, 'Desk-28')
  Object.defineProperties(ui.stdout, {columns: {value: 36}, rows: {value: 14}})
  ui.stdout.emit('resize')
  await press(down)
  assert.match(frame(), /› ○ Desk-29/)
  const lines = frame().split('\n')
  assert.ok(lines.length <= 14 && lines.every(line => line.length <= 36), frame())
  await press(enter)
  assert.deepEqual(saved, ['Desk-29'])
})
