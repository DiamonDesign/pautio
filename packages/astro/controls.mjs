export function defaults(schema) {
  return Object.fromEntries(
    Object.entries(schema).map(([k, v]) => [
      k,
      v && typeof v === 'object' ? ('value' in v ? v.value : defaults(v)) : v,
    ]),
  )
}
export function registerControls(name, schema, options = {}) {
  const values = defaults(schema)
  if (
    typeof window === 'undefined' ||
    !(options.enabled ?? import.meta.env?.DEV)
  )
    return { values, dispose() {} }
  const config = (window.PautioInspect ??= {})
  const list = (config.controls ??= [])
  const group = {
    name,
    schema,
    ref: options.ref,
    values,
    onChange(next) {
      Object.assign(values, next)
      options.onChange?.({ ...values })
    },
  }
  list.push(group)
  return {
    values,
    dispose() {
      const i = list.indexOf(group)
      if (i >= 0) list.splice(i, 1)
    },
  }
}
