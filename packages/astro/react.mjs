import { useEffect, useRef, useState } from 'react'
import { defaults, registerControls } from './controls.mjs'
export function useControls(
  name,
  schema,
  { ref, enabled = import.meta.env?.DEV } = {},
) {
  const [values, set] = useState(null)
  const current = useRef(schema)
  current.current = schema
  useEffect(() => {
    const group = registerControls(name, current.current, {
      ref,
      enabled,
      onChange: set,
    })
    return group.dispose
  }, [name, ref, enabled])
  return enabled && values ? values : defaults(schema)
}
