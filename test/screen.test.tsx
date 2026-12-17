import assert from 'node:assert/strict'
import {setImmediate} from 'node:timers/promises'
import {afterEach, test} from 'node:test'
import {cleanup, render} from 'ink-testing-library'
import {act} from 'react'
import {Screen} from '../src/ui/screen.js'
import {Keyboard} from '../src/ui/use-keypress.js'

afterEach(cleanup)

await test('the viewport fills the terminal on resize and keeps each column independently scrollable', async () => {
  const rows = (prefix: string) => Array.from({length: 52}, (_, index) => ({text: prefix + '-' + index}))
  const ui = render(
    <Keyboard>
      <Screen
        section="Catalog"
        actor="demo-operator"
        lines={rows('item')}
        detail={rows('detail')}
        hints="↑↓ Choose   Enter Open   Q Quit"
      />
    </Keyboard>,
  )
  await setImmediate()
  const environment = globalThis as typeof globalThis & {IS_REACT_ACT_ENVIRONMENT?: boolean}
  const previous = environment.IS_REACT_ACT_ENVIRONMENT
  environment.IS_REACT_ACT_ENVIRONMENT = true
  async function press(key: string) {
    await act(async () => {
      ui.stdin.write(key)
      await setImmediate()
    })
  }
  const frame = () => (ui.lastFrame() ?? '').split('\n')
  async function resize(columns: number, rows: number) {
    Object.defineProperties(ui.stdout, {
      columns: {value: columns, configurable: true},
      rows: {value: rows, configurable: true},
    })
    await act(async () => {
      ui.stdout.emit('resize')
      await setImmediate()
    })
    assert.equal(frame().length, rows)
    assert.ok(frame().every(line => line.length <= columns))
    assert.match(frame()[0], /sutura/)
    assert.ok(frame().at(-1)?.includes('Q Quit'))
  }
  try {
    await resize(168, 32)
    assert.ok(frame()[1].length >= 165)
    await press('\x1b[6~')
    assert.match(ui.lastFrame() ?? '', /detail-0\b/)
    assert.doesNotMatch(ui.lastFrame() ?? '', /item-0\b/)
    await press('\t')
    await press('\x1b[6~')
    assert.doesNotMatch(ui.lastFrame() ?? '', /detail-0\b|item-0\b/)
    await resize(42, 14)
    await resize(100, 26)
  } finally {
    environment.IS_REACT_ACT_ENVIRONMENT = previous
  }
})
