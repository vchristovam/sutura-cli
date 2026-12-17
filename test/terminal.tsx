import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setImmediate} from 'node:timers/promises'
import {act} from 'react'
import {render} from 'ink-testing-library'
import {App} from '../src/tui.js'
import {catalog, createCase, version, type SupportCase} from '../src/support.js'

const enter = '\r'
const right = '\x1b[C'
const down = '\x1b[B'

export async function open(
  fixture: string,
  entries = catalog,
  id: string,
  configure?: (session: SupportCase) => void,
) {
  const sessions: SupportCase[] = []
  const ui = render(
    <App
      entries={entries}
      factory={(...args) => {
        const session = createCase(...args)
        configure?.(session)
        sessions.push(session)
        return session
      }}
    />,
  )
  const write = ui.stdout.write
  ui.stdout.write = text => {
    write(text)
    ui.stdout.emit('frame')
  }
  const frame = () => ui.lastFrame() || ''
  async function see(text: string) {
    const signal = AbortSignal.timeout(2000)
    while (!frame().includes(text)) {
      await once(ui.stdout, 'frame', {signal}).catch(() => assert.fail('Expected ' + text + '\n' + frame()))
    }
    await setImmediate()
  }
  async function press(...keys: string[]) {
    const environment = globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT?: boolean}
    const previous = environment.IS_REACT_ACT_ENVIRONMENT
    environment.IS_REACT_ACT_ENVIRONMENT = true
    try {
      for (const key of keys)
        await act(async () => {
          ui.stdin.write(key)
          await setImmediate()
        })
    } finally {
      environment.IS_REACT_ACT_ENVIRONMENT = previous
    }
  }
  await see('Workflows')
  for (const label of ['Operations', 'DEMO', 'Simulated data', version]) assert.ok(frame().includes(label))
  const selected = '› ' + entries.find(entry => entry.id === id)?.title
  for (let i = 0; i < entries.length && !frame().includes(selected); i++) await press(down)
  assert.ok(frame().includes(selected), frame())
  await press(enter)
  await see('Run checks')
  const fixtures = Object.keys(entries.find(entry => entry.id === id)!.fixtures)
  await press(...Array<string>(fixtures.indexOf(fixture)).fill(right))
  await see('‹ ' + fixture + ' ›')
  assert.equal(sessions.length, 0)
  await press('r')
  return {ui, frame, see, press, sessions}
}
