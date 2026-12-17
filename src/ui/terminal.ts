import {render} from 'ink'
import type {ReactNode} from 'react'

const enter = '\x1b[?1049h\x1b[2J\x1b[H\x1b[?25l'
const leave = '\x1b[0m\x1b[2J\x1b[H\x1b[?1049l\x1b[?25h'

function viewport(stream: NodeJS.WriteStream) {
  // Ink 6 clears scrollback (CSI 3 J) on full-height repaints. Clear only the alternate viewport.
  const write = new Proxy(stream.write.bind(stream), {
    apply(target, _receiver, args: unknown[]) {
      if (typeof args[0] === 'string') args[0] = args[0].replaceAll('\x1b[3J', '')
      return Reflect.apply(target, stream, args) as boolean
    },
  })
  return new Proxy(stream, {
    get(target, property) {
      if (property === 'write') return write
      const value: unknown = Reflect.get(target, property)
      return typeof value === 'function' ? (value.bind(target) as unknown) : value
    },
  })
}

export async function renderFullscreen(tree: ReactNode) {
  const fullscreen = process.stdout.isTTY && process.stdin.isTTY && process.env.TERM !== 'dumb'
  if (!fullscreen) {
    await render(tree).waitUntilExit()
    return
  }

  const restore = () => process.stdout.write(leave)
  process.once('exit', restore)
  try {
    process.stdout.write(enter)
    const app = render(tree, {stdout: viewport(process.stdout)})
    const stop = () => app.unmount()
    process.once('SIGTERM', stop)
    process.once('SIGINT', stop)
    try {
      await app.waitUntilExit()
    } finally {
      process.off('SIGTERM', stop)
      process.off('SIGINT', stop)
    }
  } finally {
    process.off('exit', restore)
    restore()
  }
}
