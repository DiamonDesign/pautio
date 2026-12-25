function createTypeStyles({ node, box, fields, change, read, add, btn, l }) {
  const properties = [
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'line-height',
    'letter-spacing',
    'text-transform',
    'text-decoration',
    'color',
  ].filter((p) => fields[p])
  const candidates = new Map()
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.selectorText && rule.style) {
        const selectors = rule.selectorText.split(',')
        for (const selector of selectors) {
          const match = selector.trim().match(/^\.([\w-]+)$/)
          if (!match) continue
          const filter = window.PautioInspect?.tokens?.typeClass
          if (filter instanceof RegExp) {
            filter.lastIndex = 0
            if (!filter.test(match[1])) continue
          }
          const declared = properties.filter((p) =>
            rule.style.getPropertyValue(p),
          )
          if (declared.length < 2) continue
          candidates.set(
            match[1],
            new Set([...(candidates.get(match[1]) || []), ...declared]),
          )
        }
      }
      if (rule.cssRules) walk(rule.cssRules)
    }
  }
  for (const sheet of document.styleSheets) {
    try {
      walk(sheet.cssRules)
    } catch (_) {}
  }
  if (!candidates.size || !properties.length) return () => {}
  const section = add(box, 'div', '', 'ix-type-styles')
  const label = add(
    section,
    'label',
    l('Estilo tipográfico', 'Typography style'),
  )
  const select = add(label, 'select')
  const option = (value, text) => {
    const item = add(select, 'option', text)
    item.value = value
  }
  option('', l('Personalizado', 'Custom'))
  for (const name of candidates.keys()) option(name, '.' + name)
  const initial = [...node.classList].find((name) => candidates.has(name))
  const disabled = new Map()
  function unlock() {
    for (const [field, wasDisabled] of disabled) field.disabled = wasDisabled
    disabled.clear()
    select.value = ''
  }
  function lock(name) {
    unlock()
    select.value = name
    for (const p of candidates.get(name) || []) {
      const field = fields[p]
      if (field) {
        disabled.set(field, field.disabled)
        field.disabled = true
      }
    }
  }
  select.addEventListener('change', () => {
    const name = select.value
    if (!name) return unlock()
    // The probe inherits the same context and classes, without touching the live node.
    const probe = node.cloneNode(false)
    probe.removeAttribute('id')
    probe.removeAttribute('style')
    for (const other of candidates.keys()) probe.classList.remove(other)
    probe.classList.add(name)
    Object.assign(probe.style, {
      position: 'absolute',
      visibility: 'hidden',
      pointerEvents: 'none',
    })
    node.parentNode.insertBefore(probe, node.nextSibling)
    const values = Object.fromEntries(
      [...candidates.get(name)].map((p) => [p, read(probe, p)]),
    )
    probe.remove()
    for (const [p, value] of Object.entries(values))
      if (value !== read(node, p)) change(p, value)
    lock(name)
  })
  btn(section, l('Desvincular', 'Detach'), unlock)
  if (initial) lock(initial)
  return () => {
    unlock()
    section.remove()
  }
}
