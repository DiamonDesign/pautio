function renderInspectControls({ parent, node, add, btn, l, save }) {
  const config = window.PautioInspect || {}
  const clone = (value) => {
    if (Array.isArray(value)) return value.map(clone)
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value)
          .filter(([, v]) => typeof v !== 'function')
          .map(([k, v]) => [k, clone(v)]),
      )
    return typeof value === 'function' ? undefined : value
  }
  const initial = (schema) => {
    if (typeof schema === 'function') return undefined
    if (!schema || typeof schema !== 'object' || Array.isArray(schema))
      return clone(schema)
    if ('value' in schema) return clone(schema.value)
    return Object.fromEntries(
      Object.entries(schema)
        .map(([key, value]) => [key, initial(value)])
        .filter(([, value]) => value !== undefined),
    )
  }
  for (const control of Array.isArray(config.controls) ? config.controls : []) {
    if (!control || typeof control.name !== 'string' || !control.schema)
      continue
    const ref =
      control.ref && 'current' in Object(control.ref)
        ? control.ref.current
        : control.ref
    if (control.ref && (!node || !ref?.contains?.(node))) continue
    const section = add(parent, 'section', '', 'ix-custom-control')
    add(section, 'h4', control.name)
    const values = {
      ...initial(control.schema),
      ...clone(control.values || {}),
    }
    const changed = () => {
      control.values = clone(values)
      if (typeof control.onChange === 'function')
        control.onChange(clone(values))
    }
    function field(container, key, spec, target) {
      if (typeof spec === 'function') {
        btn(container, key, () => spec(clone(values)))
        return
      }
      if (
        spec &&
        typeof spec === 'object' &&
        !Array.isArray(spec) &&
        !('value' in spec) &&
        !('options' in spec)
      ) {
        const group = add(container, 'fieldset', '', 'ix-custom-group')
        add(group, 'legend', key)
        if (!target[key] || typeof target[key] !== 'object') target[key] = {}
        for (const [child, childSpec] of Object.entries(spec))
          field(group, child, childSpec, target[key])
        return
      }
      const descriptor =
        spec && typeof spec === 'object' && !Array.isArray(spec)
          ? spec
          : { value: spec }
      if (!(key in target)) target[key] = clone(descriptor.value)
      const row = add(container, 'label', '', 'ix-custom-field')
      add(row, 'span', key)
      let input
      if (Array.isArray(descriptor.options)) {
        input = add(row, 'select')
        descriptor.options.forEach((option, index) => {
          const item =
            option && typeof option === 'object'
              ? option
              : { value: option, label: String(option) }
          input.add(new Option(String(item.label ?? item.value), String(index)))
        })
        input.value = String(
          Math.max(
            0,
            descriptor.options.findIndex(
              (option) =>
                (option && typeof option === 'object'
                  ? option.value
                  : option) === target[key],
            ),
          ),
        )
        input.onchange = () => {
          const selected = descriptor.options[Number(input.value)]
          target[key] =
            selected && typeof selected === 'object' ? selected.value : selected
          changed()
        }
      } else {
        input = add(row, 'input')
        const value = target[key]
        input.type =
          typeof value === 'boolean'
            ? 'checkbox'
            : typeof value === 'number'
              ? 'number'
              : typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
                ? 'color'
                : 'text'
        if (input.type === 'checkbox') input.checked = value
        else input.value = value ?? ''
        for (const attr of ['min', 'max', 'step'])
          if (descriptor[attr] != null && input.type === 'number')
            input[attr] = descriptor[attr]
        input.oninput = () => {
          if (
            !input.validity.valid ||
            (input.type === 'number' && input.value === '')
          )
            return
          target[key] =
            input.type === 'checkbox'
              ? input.checked
              : input.type === 'number'
                ? Number(input.value)
                : input.value
          changed()
        }
      }
      input.setAttribute('aria-label', key)
      if (descriptor.unit) add(row, 'small', String(descriptor.unit))
    }
    for (const [key, spec] of Object.entries(control.schema))
      field(section, key, spec, values)
    const button = btn(section, l('Guardar', 'Save'), async () => {
      button.disabled = true
      try {
        await save(control.name, clone(values))
        button.textContent = l('Guardado', 'Saved')
      } catch (_) {
        button.textContent = l('Error al guardar', 'Save failed')
      } finally {
        button.disabled = false
      }
    })
  }
  const tabs = Array.isArray(config.tabs)
    ? config.tabs.filter((t) => t && typeof t.render === 'function')
    : []
  if (!tabs.length) return
  const nav = add(parent, 'nav', '', 'ix-tab-navigation')
  const panels = []
  function activate(i) {
    for (const [index, panel] of panels.entries()) {
      panel.hidden = index !== i
      nav.children[index].setAttribute('aria-pressed', String(i === index))
    }
  }
  for (const [i, tab] of tabs.entries()) {
    const title = String(tab.label || tab.id || '')
    btn(nav, title, () => activate(i))
    const section = add(parent, 'section', '', 'ix-custom-tab')
    panels.push(section)
    add(section, 'h4', title)
    const content = add(section, 'div')
    try {
      tab.render(content, node)
    } catch {
      content.textContent = l('Pestaña no disponible', 'Tab unavailable')
    }
  }
  activate(0)
}
