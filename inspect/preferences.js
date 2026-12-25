function createInspectPreferences({
  bar,
  box,
  root,
  host,
  add,
  btn,
  l,
  close,
}) {
  const key = 'pautio-inspect-preferences'
  const config = window.PautioInspect || {}
  const defaults = {
    layout: config.layout === 'panel' ? 'panel' : 'bar',
    open: config.layout !== 'panel' || !!config.startOpen,
    theme: 'auto',
    fontSize: 'px',
    lineHeight: 'px',
    wiggle: '2',
    hidden: false,
    blockLinks: true,
    blockButtons: true,
    blockHover: true,
  }
  let stored = {}
  try {
    stored = JSON.parse(localStorage.getItem(key) || '{}') || {}
  } catch (_) {}
  const state = { ...defaults, ...stored }
  if (['panel', 'bar'].includes(config.layout)) state.layout = config.layout
  const media = matchMedia('(prefers-color-scheme: dark)')
  let pill
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(state))
    } catch (_) {}
  }
  function theme() {
    return state.theme === 'auto'
      ? media.matches
        ? 'dark'
        : 'light'
      : state.theme
  }
  function sync() {
    if (!pill) {
      pill = document.createElement('button')
      pill.type = 'button'
      pill.className = 'ix-preferences-pill'
      pill.textContent = 'Inspect'
      pill.onclick = () => {
        state.open = true
        state.hidden = false
        save()
        sync()
      }
      root.appendChild(pill)
    }
    bar.classList.toggle('ix-layout-panel', state.layout === 'panel')
    bar.classList.toggle(
      'ix-preferences-collapsed',
      !state.open || state.hidden,
    )
    host.classList.toggle('ix-preferences-hidden', state.hidden)
    host.dataset.inspectTheme = theme()
    host.dataset.inspectWiggle = state.wiggle
    pill.hidden = state.open && !state.hidden
    pill.setAttribute('aria-label', l('Abrir inspector', 'Open inspector'))
    host.style.setProperty(
      'visibility',
      state.hidden ? 'hidden' : 'visible',
      'important',
    )
    for (const n of [bar, box])
      n.classList.toggle('ix-dark', theme() === 'dark')
  }
  function unit(prop) {
    return prop === 'font-size'
      ? state.fontSize
      : prop === 'line-height'
        ? state.lineHeight
        : 'px'
  }
  function allow(event) {
    if (event.altKey) return true
    const target =
      event.target instanceof Element
        ? event.target
        : event.target?.parentElement
    if (!target || host.contains(target)) return true
    if (target.closest('a, area')) return !state.blockLinks
    if (
      target.closest(
        'button, input[type=button], input[type=submit], [role=button]',
      )
    )
      return !state.blockButtons
    return false
  }
  function render(settings) {
    const select = (label, name, options) => {
      const line = add(settings, 'label', '', 'ix-pref-row')
      add(line, 'span', label)
      const field = add(line, 'select')
      for (const [value, text] of options) field.add(new Option(text, value))
      field.dataset.pref = name
      if (name === 'layout' && config.layout) field.disabled = true
      field.value = state[name]
      field.onchange = () => {
        state[name] = field.value
        save()
        sync()
      }
    }
    const check = (label, name) => {
      const line = add(settings, 'label', '', 'ix-pref-row')
      add(line, 'span', label)
      const field = add(line, 'input')
      field.type = 'checkbox'
      field.checked = state[name]
      field.onchange = () => {
        state[name] = field.checked
        save()
        sync()
      }
    }
    select(l('Disposición', 'Layout'), 'layout', [
      ['bar', l('Barra', 'Bar')],
      ['panel', l('Panel lateral', 'Side panel')],
    ])
    select(l('Tema', 'Theme'), 'theme', [
      ['auto', l('Automático', 'Auto')],
      ['light', l('Claro', 'Light')],
      ['dark', l('Oscuro', 'Dark')],
    ])
    const units = [
      ['px', 'px'],
      ['rem', 'rem'],
      ['em', 'em'],
    ]
    select(l('Unidad de fuente', 'Font size unit'), 'fontSize', units)
    select(l('Unidad de interlineado', 'Line height unit'), 'lineHeight', units)
    select('Wiggle', 'wiggle', [
      ['off', l('Desactivado', 'Off')],
      ['2', '⌘ 2'],
      ['3', '⌘ 3'],
    ])
    check(l('Bloquear enlaces', 'Block links'), 'blockLinks')
    check(l('Bloquear botones', 'Block buttons'), 'blockButtons')
    check(l('Bloquear hover', 'Block hover'), 'blockHover')
    btn(settings, l('Plegar inspector', 'Collapse inspector'), () => {
      state.open = false
      save()
      close()
      sync()
    })
  }
  function toggle() {
    state.hidden = !state.hidden
    if (!state.hidden) state.open = true
    save()
    if (state.hidden) close()
    sync()
  }
  document.addEventListener('keydown', (e) => {
    if (
      e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.repeat &&
      e.code === 'KeyI'
    ) {
      e.preventDefault()
      toggle()
    }
  })
  let last = 0,
    x = 0,
    turns = 0,
    direction = 0
  document.addEventListener('mousemove', (e) => {
    if (!e.metaKey || !['2', '3'].includes(state.wiggle)) {
      last = 0
      return
    }
    if (!last || e.timeStamp - last > 450) {
      last = e.timeStamp
      x = e.clientX
      turns = direction = 0
      return
    }
    if (Math.abs(e.clientX - x) < 24) return
    const next = Math.sign(e.clientX - x)
    if (direction && direction !== next) turns++
    direction = next
    x = e.clientX
    last = e.timeStamp
    if (turns >= Number(state.wiggle) * 2 - 1) {
      toggle()
      last = 0
    }
  })
  media.addEventListener?.('change', sync)
  return {
    render,
    theme() {
      state.theme = theme() === 'dark' ? 'light' : 'dark'
      save()
      sync()
    },
    unit,
    allow,
    sync,
    blockHover: () => state.blockHover,
  }
}
