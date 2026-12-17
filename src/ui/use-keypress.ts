import {useInput} from 'ink'
import {useCallback, useLayoutEffect, useRef} from 'react'

type Handler = Parameters<typeof useInput>[0]

export function useKeypress(handler: Handler, options?: Parameters<typeof useInput>[1]) {
  const current = useRef(handler)
  useLayoutEffect(() => {
    current.current = handler
  }, [handler])
  const onKey = useCallback<Handler>((input, key) => current.current(input, key), [])
  useInput(onKey, options)
}
