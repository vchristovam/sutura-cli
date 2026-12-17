import {useInput} from 'ink'
import {createContext, useCallback, useContext, useLayoutEffect, useState, type ReactNode} from 'react'

type Handler = Parameters<typeof useInput>[0]
const Handlers = createContext<Set<Handler> | null>(null)

export function Keyboard({children}: {children: ReactNode}) {
  const [handlers] = useState(() => new Set<Handler>())
  const dispatch = useCallback<Handler>(
    (input, key) => {
      for (const handle of [...handlers]) handle(input, key)
    },
    [handlers],
  )
  useInput(dispatch)
  return <Handlers.Provider value={handlers}>{children}</Handlers.Provider>
}

export function useKeypress(handler: Handler, options?: Parameters<typeof useInput>[1]) {
  const handlers = useContext(Handlers)
  if (!handlers) throw Error('A keyboard handler needs the session keyboard')
  useLayoutEffect(() => {
    if (options?.isActive === false) return
    handlers.add(handler)
    return () => {
      handlers.delete(handler)
    }
  }, [handlers, handler, options?.isActive])
}
