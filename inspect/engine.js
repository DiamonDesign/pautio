// Shared by the two widgets. Synced at packaging time.
function createInspector() {
  const defaultHint = hint.textContent
  const es =
    t('Comments') === 'Comentarios' ||
    (document.documentElement.lang.startsWith('es') && !D.Comments)
  const l = (a, b) => (es ? a : b)
  let mode = '',
    dispose,
    first
  const box = document.createElement('section')
  box.className = 'inspect'
  box.hidden = true
  box.setAttribute('aria-label', 'Pautio Inspect')
  let surface,
    rulers = false,
    drawNext = false,
    undoDrawing = null
  const drafts = new Map()
  let restored,
    attemptedRecovery = false
  function recover() {
    if (PAGE.sandbox || attemptedRecovery || !state.threads.length) return
    attemptedRecovery = true
    if (
      mode ||
      host.style.visibility === 'hidden' ||
      performance.getEntriesByType('navigation')[0]?.type !== 'reload'
    )
      return
    let id
    try {
      id = sessionStorage.getItem(historyKey() + ':auto')
    } catch {}
    if (!id) return
    const thread = state.threads.find(
      (t) => t.status === 'open' && t.design_change?.draftId === id,
    )
    if (!thread || thread.breakpoint !== breakpoint()) return
    const wrap = document.createElement('div')
    detail(wrap, thread)
    queueMicrotask(() => {
      if (!mode && state.threads.includes(thread))
        wrap.querySelector('button')?.click()
    })
  }
  function historyKey() {
    return (
      'pau:ix:' + JSON.stringify([BOOT.round.id, BOOT.actor.name, pageUrl()])
    )
  }
  function historyMap() {
    if (PAGE.sandbox) return new Map()
    try {
      return new Map(JSON.parse(sessionStorage.getItem(historyKey()) || '[]'))
    } catch {
      return new Map()
    }
  }
  function remember(key, thread) {
    if (PAGE.sandbox) return
    const map = historyMap()
    map.delete(key)
    if (thread) map.set(key, thread.design_change.draftId)
    try {
      sessionStorage.setItem(historyKey(), JSON.stringify([...map].slice(-150)))
    } catch {}
  }
  let settings
  function controls(parent, node) {
    renderInspectControls({
      parent,
      node,
      add,
      btn,
      l,
      save: async (name, values) => {
        const target = node || document.querySelector('main') || document.body
        const r = target.getBoundingClientRect()
        const anchor = buildAnchor(
          target,
          Math.round(r.left + scrollX + r.width / 2),
          Math.round(r.top + scrollY + Math.max(1, Math.min(40, r.height / 2))),
        )
        const body = '[Pautio: ' + name + '] ' + JSON.stringify(values)
        if (body.length > 1500)
          throw Error(l('Máximo de 1500 caracteres', 'Maximum 1500 characters'))
        const th = await api('POST', 'threads', {
          url: pageUrl(),
          anchor,
          body,
          page_title: document.title.slice(0, 255),
          breakpoint: anchor.bp,
          viewport: innerWidth + 'x' + innerHeight,
          ...inspectContext(target),
        })
        replaceThread(th)
        renderAll()
        showToast(l('Guardado', 'Saved') + ' #' + th.number)
      },
    })
  }
  function preferences() {
    if (settings?.isConnected) {
      settings.remove()
      return
    }
    settings = add(root, 'section', '', 'ix-settings')
    add(settings, 'strong', l('Preferencias', 'Settings'))
    btn(settings, '×', () => settings.remove())
    prefs.render(settings)
    controls(settings, null)
    const open = state.threads.filter(
      (t) => t.status === 'open' && t.design_change && t.url === pageUrl(),
    )
    inspectDelivery({ settings, add, btn, l, open })
    if (open.length)
      btn(
        settings,
        l('Resolver diseños de la página', 'Resolve page designs') +
          ' (' +
          open.length +
          ')',
        async () => {
          if (
            !confirm(
              l(
                '¿Resolver todas estas propuestas, incluidas las de otros revisores?',
                'Resolve these proposals, including other reviewers’ designs?',
              ),
            )
          )
            return
          close()
          let done = 0
          for (const row of open)
            try {
              replaceThread(
                await api('POST', 'threads/' + row.id + '/status', {
                  status: 'resolved',
                }),
              )
              done++
            } catch {}
          renderAll()
          showToast(l('Resueltas ', 'Resolved ') + done + '/' + open.length)
        },
        'ix-resolve-designs',
      )
    const drawings = open.filter((t) => t.design_change?.drawing)
    if (drawings.length) {
      const group = add(settings, 'details')
      add(
        group,
        'summary',
        l('Dibujos de esta página', 'Drawings on this page') +
          ' (' +
          drawings.length +
          ')',
      )
      for (const thread of drawings) {
        const proposal = add(group, 'details')
        add(
          proposal,
          'summary',
          (
            thread.anchor?.text ||
            thread.anchor?.selector ||
            l('Propuesta', 'Proposal')
          ).slice(0, 100),
        )
        detail(proposal, thread)
      }
    }
    for (const [key, text] of [
      ['V', l('Inspeccionar', 'Inspect')],
      ['P', l('Dibujar', 'Draw')],
      ['R', l('Reglas', 'Rulers')],
      ['D', l('Acoplar panel', 'Dock panel')],
      ['T', l('Tema', 'Theme')],
    ]) {
      const b = btn(settings, text + '   ⇧ ' + key, () => {
        settings.remove()
        if (key === 'D') dock()
        else
          bar
            .querySelector(
              '[data-inspect="' +
                { V: 'inspect', P: 'draw', R: 'rulers', T: 'theme' }[key] +
                '"]',
            )
            .click()
      })
      b.disabled = key === 'D' && box.hidden
    }
    btn(
      settings,
      l(
        'Copiar propuestas abiertas de esta página',
        'Copy open proposals on this page',
      ),
      async () => {
        const rows = state.threads.filter(
          (t) => t.status === 'open' && t.design_change,
        )
        try {
          await navigator.clipboard.writeText(JSON.stringify(rows, null, 2))
          showToast(l('Propuestas copiadas: ', 'Copied: ') + rows.length)
        } catch {
          showToast(l('Portapapeles no disponible', 'Clipboard unavailable'))
        }
      },
    )
  }
  let prefs
  function theme() {
    prefs.theme()
  }
  const hoverRules = new Map()
  function freezeHover(on) {
    if (!on) {
      for (const [rule, old] of hoverRules)
        try {
          rule.selectorText = old
        } catch {}
      hoverRules.clear()
      return
    }
    if (PAGE.sandbox || !prefs?.blockHover() || hoverRules.size) return
    function walk(rules) {
      for (const rule of rules) {
        const selector = rule.selectorText
        if (selector?.includes(':hover')) {
          try {
            rule.selectorText = selector.replace(
              /:hover\b/g,
              ':is(:hover):where(:not(*))',
            )
            hoverRules.set(rule, selector)
          } catch {}
        }
        if (rule.cssRules) walk(rule.cssRules)
      }
    }
    for (const sheet of document.styleSheets)
      try {
        walk(sheet.cssRules)
      } catch {}
  }
  if (!PAGE.sandbox)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Alt') freezeHover(false)
    })
  if (!PAGE.sandbox)
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Alt' && mode && box.hidden) freezeHover(true)
    })
  function dock() {
    if (!box.hidden) {
      surface.toggleDock()
      surface.refresh()
    }
  }
  function add(parent, tag, text = '', cls = '') {
    const n = document.createElement(tag)
    n.textContent = text
    n.className = cls
    parent.append(n)
    return n
  }
  function btn(parent, label, fn, cls = '') {
    const b = add(parent, 'button', label, cls)
    b.type = 'button'
    b.onclick = fn
    return b
  }
  function reset() {
    undoDrawing = null
    freezeHover(false)
    settings?.remove()
    surface?.detach()
    drawNext = false
    layer.hidden = false
    hint.textContent = defaultHint
    dispose?.()
    dispose = null
    box.hidden = true
    box.replaceChildren()
    mode = ''
    first = null
  }
  function close() {
    reset()
    setMode('browse')
    bar.querySelector('[data-inspect]')?.focus()
  }
  function toolbar() {
    if (!BOOT.actor.canInspect) return
    if (!surface) {
      surface = createInspectCanvas({ root, host, box, bar, l })
      prefs = PAGE.sandbox
        ? {
            unit: () => 'px',
            sync() {
              box.classList.toggle('ix-dark', PAGE.theme === 'dark')
            },
          }
        : createInspectPreferences({ bar, box, root, host, add, btn, l, close })
    }
    for (const [key, title] of [
      ['inspect', l('Inspeccionar', 'Inspect')],
      ['draw', l('Dibujar', 'Draw')],
      ['measure', l('Medir', 'Measure')],
    ]) {
      if (PAGE.sandbox && key !== 'inspect' && !PAGE.tools.includes(key))
        continue
      const b = btn(
        bar,
        title,
        () => {
          const active = mode === key
          reset()
          closeCard()
          togglePanel(false)
          if (active) return close()
          layer.hidden = true
          drawNext = key === 'draw'
          mode = key
          setMode('inspect')
          freezeHover(true)
          hint.textContent =
            key === 'measure'
              ? l('Selecciona dos elementos', 'Pick two elements')
              : l('Selecciona un elemento', 'Pick an element')
        },
        'bar-btn' + (mode === key ? ' is-on' : ''),
      )
      b.dataset.inspect = key
    }
    for (const [name, title, fn] of [
      [
        'rulers',
        l('Reglas', 'Rulers'),
        () => {
          rulers = surface.toggleRulers()
          renderBar()
        },
      ],
      ['theme', '◐', theme],
      ['settings', '⚙', preferences],
    ]) {
      if (PAGE.sandbox && (name !== 'rulers' || !PAGE.tools.includes(name)))
        continue
      const b = btn(
        bar,
        title,
        fn,
        'bar-btn' + (name === 'rulers' && rulers ? ' is-on' : ''),
      )
      b.dataset.inspect = name
      b.title =
        name === 'settings'
          ? l('Preferencias · ⇧ ,', 'Settings · ⇧ ,')
          : name === 'rulers'
            ? '⇧ R'
            : l('Tema · ⇧ T', 'Theme · ⇧ T')
    }
    prefs.sync()
    recover()
  }
  function floating() {
    root.append(box)
    box.hidden = false
    const head = add(box, 'div', '', 'ix-row')
    add(
      head,
      'strong',
      'Pautio / ' + (mode === 'measure' ? l('Medir', 'Measure') : 'Inspect'),
    )
    if (mode === 'inspect') {
      const quick = btn(
        head,
        l('Guardar', 'Save'),
        () => box.querySelector('.ix-save')?.click(),
        'ix-quick',
      )
      quick.title = l('Guardar propuesta', 'Save proposal')
    }
    if (PAGE.sandbox) return
    const pin = btn(head, '◧', dock)
    pin.title = l('Acoplar · ⇧ D', 'Dock · ⇧ D')
    pin.dataset.dock = ''
    btn(head, '×', close).setAttribute('aria-label', l('Cerrar', 'Close'))
  }
  function follow(fn) {
    const events = ['resize', 'scroll']
    events.forEach((e) => window.addEventListener(e, fn, true))
    fn()
    return () => events.forEach((e) => window.removeEventListener(e, fn, true))
  }
  function measure(node) {
    if (!first) {
      first = node
      hint.textContent = l(
        'Selecciona el segundo elemento',
        'Pick the second element',
      )
      return
    }
    const a = first
    setMode('browse')
    floating()
    const info = add(box, 'pre')
    const marks = [a, node].map(() => add(root, 'div', '', 'ix-mark'))
    const stop = follow(() => {
      const [r, s] = [a, node].map((n, i) => {
        const b = n.getBoundingClientRect()
        Object.assign(marks[i].style, {
          left: b.left + 'px',
          top: b.top + 'px',
          width: b.width + 'px',
          height: b.height + 'px',
        })
        return b
      })
      const gap = (x, y) => Math.round(Math.max(0, r[x] - s[y], s[x] - r[y]))
      info.textContent =
        '↔ ' +
        gap('left', 'right') +
        ' px    ↕ ' +
        gap('top', 'bottom') +
        ' px\n' +
        [a, node]
          .map((n) => {
            const css = getComputedStyle(n),
              b = n.getBoundingClientRect()
            return (
              '\n' +
              n.localName +
              '   ' +
              Math.round(b.width) +
              ' × ' +
              Math.round(b.height) +
              '\nMargin   ' +
              css.margin +
              '\nPadding  ' +
              css.padding
            )
          })
          .join('\n')
    })
    dispose = () => {
      stop()
      marks.forEach((n) => n.remove())
    }
  }
  const groups = [
    [
      'Dimensions',
      ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height'],
    ],
    [
      'Layout',
      [
        'display',
        'flex-direction',
        'align-items',
        'justify-content',
        'flex-wrap',
        'gap',
      ],
    ],
    [
      'Typography',
      [
        'font-family',
        'font-weight',
        'text-transform',
        'font-size',
        'line-height',
        'letter-spacing',
        'color',
      ],
    ],
    ['Fill', ['background-color', 'fill']],
    [
      'Spacing',
      ['margin', 'padding'].flatMap((p) =>
        ['top', 'right', 'bottom', 'left'].map((x) => p + '-' + x),
      ),
    ],
    [
      'Border',
      [
        ...['top', 'right', 'bottom', 'left'].flatMap((x) =>
          ['width', 'style', 'color'].map((y) => 'border-' + x + '-' + y),
        ),
        'border-radius',
      ],
    ],
  ]
  const props = groups.flatMap(([, properties]) => properties)
  function color(value) {
    const tile = document.createElement('canvas')
    tile.height = tile.width = 1
    const c = tile.getContext('2d')
    c.fillStyle = value
    c.fillRect(0, 0, 1, 1)
    return (
      '#' +
      Array.from(c.getImageData(0, 0, 1, 1).data)
        .map((x) => x.toString(16).padStart(2, '0'))
        .join('')
        .replace(/^(#......)ff$/, '$1')
    )
  }
  function read(node, p) {
    const v = getComputedStyle(node).getPropertyValue(p)
    return (p.endsWith('color') || p === 'fill') && CSS.supports('color', v)
      ? color(v)
      : v
  }
  function draw(canvas, d) {
    const ctx = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height
    ctx.clearRect(0, 0, w, h)
    if (!d) return
    for (const stroke of [...(d.strokes || []), d]) paintStroke(stroke)
    function paintStroke(d) {
      const points = d.points.map(([x, y]) => [x * w, y * h])
      const [x, y] = points[0],
        [u, v] = points.at(-1)
      ctx.strokeStyle = '#ed345f'
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      ctx.beginPath()
      if (d.tool === 'rect') ctx.rect(x, y, u - x, v - y)
      else {
        ctx.moveTo(x, y)
        if (d.tool === 'pen') points.forEach(([a, b]) => ctx.lineTo(a, b))
        else {
          ctx.lineTo(u, v)
          const angle = Math.atan2(v - y, u - x)
          for (const delta of [-0.5, 0.5]) {
            ctx.moveTo(u, v)
            ctx.lineTo(
              u - 14 * Math.cos(angle + delta),
              v - 14 * Math.sin(angle + delta),
            )
          }
        }
      }
      ctx.stroke()
    }
  }
  function edit(node, x, y, saved) {
    freezeHover(false)
    if (PAGE.sandbox && !PAGE.scope.contains(node)) return
    if (mode === 'measure') return measure(node)
    const anchor = buildAnchor(node, x, y),
      url = pageUrl(),
      viewport = innerWidth + 'x' + innerHeight
    const draftKey = JSON.stringify([url, anchor.bp, anchor.selector])
    restored ??= historyMap()
    const cached =
      drafts.get(draftKey)?.design_change?.draftId || restored.get(draftKey)
    const previous =
      cached &&
      state.threads.find(
        (t) =>
          t.design_change?.draftId === cached &&
          t.status === 'open' &&
          t.design_change,
      )
    if (
      !saved &&
      previous &&
      previous.anchor.text === anchor.text &&
      previous.anchor.tag === anchor.tag &&
      (!previous.component ||
        typeof componentOf !== 'function' ||
        componentOf(node) === previous.component) &&
      previous.status === 'open'
    )
      saved = previous.design_change
    let timer,
      pending = false,
      dirty = false
    const before = Object.fromEntries(props.map((p) => [p, read(node, p)]))
    if (saved && saved.changes.some((c) => before[c.property] !== c.before)) {
      showToast(l('El estilo original ha cambiado', 'Original style changed'))
      return close()
    }
    closeCard()
    layer.hidden = true
    mode = 'inspect'
    setMode('browse')
    floating()
    box.classList.toggle(
      'ix-left',
      node.getBoundingClientRect().left > innerWidth / 2,
    )
    add(box, 'small', node.localName + ' · ' + anchor.bp + ' · ' + viewport)
    const context = add(box, 'details', '', 'ix-node-context')
    add(context, 'summary', l('Contexto del elemento', 'Element context'))
    add(
      context,
      'div',
      [node.parentElement?.localName, node.localName]
        .filter(Boolean)
        .join(' › '),
    )
    add(context, 'div', anchor.selector)
    for (const attr of Array.from(node.attributes)) {
      if (['id', 'class', 'role', 'aria-label'].includes(attr.name))
        add(context, 'div', attr.name + '="' + attr.value + '"')
    }
    const row = add(box, 'div', '', 'ix-row')
    const fields = {},
      owned = new Map(),
      history = [],
      future = []
    let values = Object.fromEntries(
        (saved?.changes || []).map((c) => [c.property, c.after]),
      ),
      compare = false,
      drawing = saved?.drawing
    const empty = !node.hasAttribute('style')
    function restore() {
      for (const [p, o] of owned) {
        if (
          node.style.getPropertyValue(p) === o.current &&
          !node.style.getPropertyPriority(p)
        ) {
          if (o.value) node.style.setProperty(p, o.value, o.priority)
          else node.style.removeProperty(p)
        }
      }
      owned.clear()
      if (empty && node.getAttribute('style') === '')
        node.removeAttribute('style')
    }
    const canvas = add(root, 'canvas', '', 'ix-mark')
    canvas.style.touchAction = 'none'
    function position() {
      const r = node.getBoundingClientRect()
      Object.assign(canvas.style, {
        left: r.left + 'px',
        top: r.top + 'px',
        width: r.width + 'px',
        height: r.height + 'px',
      })
      canvas.width = Math.min(4096, Math.round(r.width))
      canvas.height = Math.min(4096, Math.round(r.height))
      draw(canvas, compare ? null : drawing)
    }
    const stop = follow(position),
      observer = new ResizeObserver(position)
    observer.observe(node)
    dispose = () => {
      clearTimeout(timer)
      stop()
      observer.disconnect()
      cleanupType()
      canvas.remove()
      restore()
    }
    function paint() {
      original.textContent = compare
        ? l('Ver propuesta', 'Preview')
        : l('Ver original', 'Original')

      restore()
      if (!compare)
        for (const [p, v] of Object.entries(values)) {
          const o = {
            value: node.style.getPropertyValue(p),
            priority: node.style.getPropertyPriority(p),
          }
          node.style.setProperty(p, v)
          owned.set(p, { ...o, current: node.style.getPropertyValue(p) })
        }
      for (const [p, f] of Object.entries(fields)) {
        const selected = compare ? null : values[p]
        const v =
          selected && !selected.startsWith('var(') ? selected : read(node, p)
        f.title = l('Original: ', 'Original: ') + before[p]
        if (f.type === 'color')
          f.style.opacity = v.endsWith('00') && v.length === 9 ? '.25' : '1'
        const unit = f.parentElement.querySelector('.ix-unit')
        const match = v.match(/^(-?(?:\d+|\d*\.\d+))(px|rem|em)$/)

        if (unit && match) {
          const u =
            !selected && ['font-size', 'line-height'].includes(p)
              ? prefs.unit(p)
              : match[2]
          if (match[2] === 'px' && ['rem', 'em'].includes(u)) {
            const ref =
              u === 'rem'
                ? document.documentElement
                : p === 'font-size'
                  ? node.parentElement
                  : node
            const scale = parseFloat(
              getComputedStyle(ref || document.documentElement).fontSize,
            )
            if (scale > 0) {
              match[1] = String(+(Number(match[1]) / scale).toFixed(6))
              match[2] = u
            }
          }
          unit.value = match[2]
          unit.dataset.current = match[2]
        }
        f.value =
          f.type === 'color'
            ? v.slice(0, 7)
            : f.type === 'number'
              ? match
                ? match[1]
                : Number.isFinite(parseFloat(v))
                  ? String(parseFloat(v))
                  : ''
              : v
        const selector = f.parentElement.querySelector('.ix-token')
        if (selector)
          selector.value = selected?.startsWith('var(') ? selected : ''
        const provenance = f.parentElement.querySelector('.ix-provenance')
        if (provenance) {
          const matches = tokenChoices(p)
            .filter(([, token]) => literal(token, p) === v)
            .map(([name]) => name)
          const declared =
            p in values
              ? values[p].match(/^var\(\s*(--[\w-]+)/)?.[1]
              : explicitTokens.get(p)
          provenance.dataset.kind = declared
            ? 'declared'
            : matches.length
              ? 'match'
              : 'rogue'
          provenance.textContent = declared
            ? l('Declarado: ', 'Declared: ') +
              declared +
              l(' (regla coincidente)', ' (matching rule)')
            : matches.length
              ? l('Coincide: ', 'Matches: ') + matches.join(', ')
              : l('Sin token coincidente', 'No matching token')
          provenance.title = l(
            'Coincidencia por valor calculado; no confirma el origen CSS',
            'Computed value match; does not establish CSS origin',
          )
        }
        f.parentElement.classList.toggle('ix-changed', p in values)
      }
      for (const cell of box.querySelectorAll('[data-box-value]'))
        cell.textContent = parseFloat(read(node, cell.dataset.boxValue)) || 0
      const center = box.querySelector('.ix-model-content')
      if (center)
        center.textContent =
          Math.round(node.getBoundingClientRect().width) +
          ' × ' +
          Math.round(node.getBoundingClientRect().height)
      surface.refresh()
      undo.disabled = !history.length
      redo.disabled = !future.length
      position()
    }
    function blockedChange(c) {
      if (
        c.after.startsWith('var(') &&
        !tokenChoices(c.property).some(([k]) => c.after === 'var(' + k + ')')
      )
        return true
      if (!CSS.supports(c.property, c.after)) return true
      const applied = node.style.getPropertyValue(c.property)
      if (!applied || !owned.has(c.property)) return true
      const actual = getComputedStyle(node).getPropertyValue(c.property)
      const priority = node.style.getPropertyPriority(c.property)
      node.style.setProperty(c.property, applied, 'important')
      const expected = getComputedStyle(node).getPropertyValue(c.property)
      node.style.setProperty(c.property, applied, priority)
      return actual !== expected
    }
    function change(p, v) {
      if ((values[p] ?? before[p]) === v) return
      history.push({ ...values })
      future.length = 0
      compare = false
      if (v === before[p]) delete values[p]
      else values[p] = v
      paint()
      queueDraft()
    }
    const undo = btn(row, '↶', () => {
      if (history.length) {
        future.push(values)
        values = history.pop()
        paint()
        queueDraft()
      }
    })
    const redo = btn(row, '↷', () => {
      if (future.length) {
        history.push(values)
        values = future.pop()
        paint()
        queueDraft()
      }
    })
    const original = btn(row, l('Ver original', 'Original'), () => {
      compare = !compare
      original.textContent = compare
        ? l('Ver propuesta', 'Preview')
        : l('Ver original', 'Original')
      paint()
    })
    btn(row, l('Restaurar', 'Reset'), () => {
      history.push(values)
      values = {}
      drawing = undefined
      future.length = 0
      paint()
      queueDraft()
    })
    const tokens = new Map(),
      css = getComputedStyle(node)
    for (const name of Array.from(css).filter((s) => s.startsWith('--'))) {
      const v = css.getPropertyValue(name).trim()
      if (v && !v.includes('var(')) tokens.set(name, v)
    }
    function tokenChoices(p) {
      const category =
        p.endsWith('color') || p === 'fill'
          ? 'color'
          : p === 'font-size'
            ? 'text'
            : p === 'font-weight'
              ? 'font-weight'
              : p === 'font-family'
                ? 'font'
                : p === 'line-height'
                  ? 'leading'
                  : p === 'letter-spacing'
                    ? 'tracking'
                    : p.includes('radius')
                      ? 'radius'
                      : p.startsWith('border-') && p.endsWith('width')
                        ? 'border'
                        : /^(gap|(?:margin|padding)-)/.test(p)
                          ? 'spacing'
                          : ''
      if (!category) return []
      const defaults = {
        spacing: ['--space-', '--spacing-', '--gap-'],
        text: ['--text-', '--font-size-'],
        leading: ['--leading-', '--line-height-'],
        tracking: ['--tracking-', '--letter-spacing-'],
        radius: ['--radius', '--rounded-'],
        border: ['--border-'],
        'font-weight': ['--font-weight-', '--weight-'],
        font: ['--font-'],
      }
      const aliases = {
        spacing: 'space',
        text: 'fontSize',
        leading: 'lineHeight',
        'font-weight': 'weight',
        border: 'borderWidth',
      }
      const custom = window.PautioInspect?.tokens || {}
      const out = [...tokens].filter(([name, value]) => {
        if (!/^--[a-zA-Z0-9_-]+$/.test(name)) return false
        if (category === 'color') return CSS.supports('color', value)
        if (!CSS.supports(p, value)) return false
        if (name === '--spacing') return category === 'spacing'
        for (const [kind, prefix] of Object.entries(defaults)) {
          const extra = custom[aliases[kind] || kind] || custom[kind]
          if (
            [...(Array.isArray(extra) ? extra : []), ...prefix].some((x) =>
              name.startsWith(x),
            )
          )
            return kind === category
        }
        return (
          ['spacing', 'text'].includes(category) && /(px|rem|em)$/.test(value)
        )
      })
      return out
    }
    function literal(v, p) {
      if (CSS.supports('color', v)) return color(v)
      if (/^-?[0-9.]+rem$/.test(v))
        return (
          +(
            parseFloat(v) *
            parseFloat(getComputedStyle(document.documentElement).fontSize)
          ).toFixed(5) + 'px'
        )
      return v
    }
    const spaces = new Map(tokenChoices('gap').map(([k, v]) => [k, literal(v)]))
    const scale = parseFloat(spaces.get('--spacing'))
    if (scale > 0)
      for (let i = 2; i <= 96; i++)
        spaces.set('spacing-' + i, +(scale * i).toFixed(4) + 'px')
    const explicitTokens = new Map()
    function scanRules(rules) {
      for (const rule of rules) {
        if (rule.media && !matchMedia(rule.media.mediaText).matches) continue
        if (rule.cssRules) {
          try {
            scanRules(rule.cssRules)
          } catch (_) {}
        }
        if (!rule.selectorText || !rule.style) continue
        try {
          if (!node.matches(rule.selectorText)) continue
          for (const p of props) {
            const token = rule.style
              .getPropertyValue(p)
              .match(/var\(\s*(--[\w-]+)/)
            if (token) explicitTokens.set(p, token[1])
          }
        } catch (_) {}
      }
    }
    for (const sheet of document.styleSheets) {
      try {
        scanRules(sheet.cssRules)
      } catch (_) {}
    }
    for (const p of props) {
      const token = node.style.getPropertyValue(p).match(/var\(\s*(--[\w-]+)/)
      if (token) explicitTokens.set(p, token[1])
    }
    for (const [group, properties] of groups) {
      const section = add(box, 'details', '', 'ix-section')
      section.open = true
      const summary = add(
        section,
        'summary',
        es
          ? {
              Dimensions: 'Dimensiones',
              Layout: 'Distribución',
              Typography: 'Tipografía',
              Fill: 'Relleno',
              Spacing: 'Espaciado',
              Border: 'Bordes',
            }[group]
          : group,
      )
      const reset = add(summary, 'button', '↺', 'ix-section-reset')
      reset.type = 'button'
      reset.title = l('Restaurar sección', 'Reset section')
      reset.onclick = (event) => {
        event.preventDefault()
        event.stopPropagation()
        history.push({ ...values })
        future.length = 0
        for (const p of properties) delete values[p]
        paint()
        queueDraft()
      }
      const content = add(section, 'div', '', 'ix-section-content')
      if (group === 'Border') {
        const sides = add(content, 'div', '', 'ix-border-sides')
        sides.setAttribute('role', 'group')
        sides.setAttribute('aria-label', l('Lado del borde', 'Border side'))
        for (const [side, label] of [
          ['top', '↑'],
          ['right', '→'],
          ['bottom', '↓'],
          ['left', '←'],
        ]) {
          const button = add(sides, 'button', label)
          button.type = 'button'
          button.setAttribute('aria-label', side)
          button.onclick = () => {
            for (const other of sides.querySelectorAll('button'))
              other.setAttribute('aria-pressed', String(other === button))
            fields['border-' + side + '-width']?.focus()
          }
        }
      }
      if (group === 'Spacing') {
        const model = add(content, 'div', '', 'ix-model-margin')
        add(model, 'span', 'MARGIN')
        const padding = add(model, 'div', '', 'ix-model-padding')
        add(padding, 'span', 'PADDING')
        const center = add(padding, 'div', '', 'ix-model-content')
        center.textContent =
          Math.round(node.getBoundingClientRect().width) +
          ' × ' +
          Math.round(node.getBoundingClientRect().height)
        for (const kind of ['margin', 'padding'])
          for (const side of ['top', 'right', 'bottom', 'left']) {
            const cell = add(
              kind === 'margin' ? model : padding,
              'button',
              '',
              'ix-model-value ix-' + side,
            )
            cell.dataset.boxValue = kind + '-' + side
            cell.type = 'button'
            cell.textContent = parseFloat(before[kind + '-' + side]) || '0'
            cell.onclick = () => fields[kind + '-' + side]?.focus()
          }
      }
      if (group === 'Layout') {
        const grid = add(content, 'div', '', 'ix-align-grid')
        for (const align of ['flex-start', 'center', 'flex-end'])
          for (const justify of ['flex-start', 'center', 'flex-end']) {
            const point = add(grid, 'button', '•')
            point.type = 'button'
            point.setAttribute(
              'aria-label',
              'Align ' + align + ' justify ' + justify,
            )
            point.onclick = () => {
              change('align-items', align)
              change('justify-content', justify)
            }
          }
      }
      for (const p of properties) {
        const line = add(content, 'label', '', 'ix-row ix-field')
        const title = add(line, 'span', p)
        const f = (fields[p] = add(line, 'input'))
        f.setAttribute('aria-label', p)
        const isColor = p.endsWith('color') || p === 'fill'
        const numeric =
          /^(font-size|line-height|letter-spacing|gap|(?:min-|max-)?(?:width|height)|(?:margin|padding)-|border-.*-width|border-radius)/.test(
            p,
          )
        f.type =
          isColor && /^#[0-9a-f]{6}/i.test(before[p])
            ? 'color'
            : numeric
              ? 'number'
              : 'text'
        if (f.type === 'number') {
          f.step = 'any'
          f.min =
            p.startsWith('margin') || p === 'letter-spacing' ? '-4096' : '0'
          f.max = '4096'
          title.style.cursor = 'ew-resize'
          title.onpointerdown = (event) => {
            event.preventDefault()
            title.setPointerCapture(event.pointerId)
            const start = event.clientX,
              initial = Number(f.value) || 0
            title.onpointermove = (move) =>
              change(
                p,
                String(
                  Math.max(
                    +f.min,
                    Math.min(+f.max, initial + move.clientX - start),
                  ),
                ) + unit.value,
              )
            title.onlostpointercapture = () => {
              title.onpointermove = null
            }
          }
          f.onkeydown = (event) => {
            if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return
            event.preventDefault()
            change(
              p,
              String(
                Math.max(
                  +f.min,
                  Math.min(
                    +f.max,
                    (+f.value || 0) +
                      (event.key === 'ArrowUp' ? 1 : -1) *
                        (event.shiftKey ? 10 : 1),
                  ),
                ),
              ) + unit.value,
            )
          }
        }
        let unit
        if (f.type === 'number') {
          unit = add(line, 'select', '', 'ix-unit')
          unit.setAttribute('aria-label', 'Unit ' + p)
          for (const value of ['px', 'rem', 'em'])
            unit.add(new Option(value, value))
          let previousUnit = unit.value
          unit.onfocus = () => {
            previousUnit = unit.value
          }
          unit.onchange = () => {
            if (!f.value || !f.validity.valid) {
              unit.value = previousUnit
              return
            }
            const rootSize = parseFloat(
              getComputedStyle(document.documentElement).fontSize,
            )
            const emNode = p === 'font-size' ? node.parentElement : node
            const emSize = parseFloat(
              getComputedStyle(emNode || document.documentElement).fontSize,
            )
            const factor = (u) =>
              u === 'px' ? 1 : u === 'rem' ? rootSize : emSize
            const result =
              (Number(f.value) * factor(unit.dataset.current || previousUnit)) /
              factor(unit.value)
            if (
              !Number.isFinite(result) ||
              result < +f.min ||
              result > +f.max ||
              !CSS.supports(p, result + unit.value)
            ) {
              unit.value = previousUnit
              return
            }
            previousUnit = unit.value
            change(p, String(+result.toFixed(6)) + unit.value)
          }
        }
        f.oninput = () => {
          if (
            f.value &&
            f.validity.valid &&
            CSS.supports(
              p,
              f.type === 'number' ? f.value + unit.value : f.value,
            )
          )
            change(
              p,
              f.type === 'number' ? String(+f.value) + unit.value : f.value,
            )
        }
        const options = {
          display: [
            'block',
            'inline',
            'inline-block',
            'flex',
            'inline-flex',
            'grid',
            'none',
          ],
          'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
          'flex-wrap': ['nowrap', 'wrap', 'wrap-reverse'],
          'align-items': [
            'stretch',
            'flex-start',
            'center',
            'flex-end',
            'baseline',
          ],
          'justify-content': [
            'flex-start',
            'center',
            'flex-end',
            'space-between',
            'space-around',
            'space-evenly',
          ],
          'font-weight': [
            'normal',
            'bold',
            ...Array.from({ length: 9 }, (_, i) => String((i + 1) * 100)),
          ],
          'text-transform': ['none', 'uppercase', 'lowercase', 'capitalize'],
          'font-family': [
            ...new Set([...document.fonts].map((font) => font.family)),
          ],
        }
        const presets =
          options[p] ||
          (p.endsWith('-style')
            ? ['none', 'solid', 'dashed', 'dotted', 'double']
            : [])
        if (presets.length) {
          const picker = add(line, 'select', '', 'ix-preset')
          picker.setAttribute('aria-label', 'Choose ' + p)
          picker.add(new Option('—', ''))
          for (const value of presets) picker.add(new Option(value, value))
          picker.onchange = () => {
            if (picker.value) change(p, picker.value)
          }
        }
        const choices = tokenChoices(p)
        if (choices.length) {
          const select = add(line, 'select', '', 'ix-token')
          select.setAttribute('aria-label', 'Token ' + p)
          select.add(new Option('—', ''))
          for (const [name, v] of choices)
            select.add(new Option(name + ' · ' + v, 'var(' + name + ')'))
          select.title = l('Coincidencia por valor', 'Value match')
          select.onchange = () => {
            if (select.value) change(p, select.value)
          }
          add(line, 'small', '', 'ix-provenance')
          if (isColor) {
            const toggle = add(
              line,
              'button',
              l('Ver lista', 'Show list'),
              'ix-swatches-toggle',
            )
            toggle.type = 'button'
            const swatches = add(line, 'div', '', 'ix-swatches')
            toggle.onclick = (event) => {
              event.preventDefault()
              const list = swatches.classList.toggle('ix-swatches-list')
              toggle.textContent = list
                ? l('Ver cuadrícula', 'Show grid')
                : l('Ver lista', 'Show list')
            }
            for (const [name, value] of choices) {
              const swatch = add(swatches, 'button', '', 'ix-swatch')
              swatch.type = 'button'
              swatch.title = name + ' · ' + value
              swatch.style.setProperty('--ix-swatch-color', value)
              swatch.setAttribute('aria-label', name + ' · ' + value)
              swatch.textContent = name
              swatch.onclick = (event) => {
                event.preventDefault()
                change(p, 'var(' + name + ')')
              }
            }
          }
        }
      }
    }
    const cleanupType = createTypeStyles({
      node,
      box,
      fields,
      change,
      read,
      add,
      btn,
      l,
    })
    if (!PAGE.sandbox) controls(box, node)
    const tools = add(box, 'div', '', 'ix-row')
    if (PAGE.sandbox && !PAGE.tools.includes('draw'))
      tools.style.display = 'none'
    for (const [tool, label] of [
      ['arrow', '↗'],
      ['rect', '□'],
      ['pen', '✎'],
    ]) {
      btn(tools, label, () => {
        canvas.style.zIndex = '2147483645'
        canvas.style.pointerEvents = 'auto'
        canvas.style.cursor = 'crosshair'
        canvas.onpointerdown = (e) => {
          canvas.setPointerCapture(e.pointerId)
          const r = canvas.getBoundingClientRect()
          const unit = (x) =>
            Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000
          const point = (m) => [
            unit((m.clientX - r.left) / r.width),
            unit((m.clientY - r.top) / r.height),
          ]
          const strokes = drawing
            ? [
                ...(drawing.strokes || []),
                { tool: drawing.tool, points: drawing.points },
              ]
            : []
          if (strokes.length > 12) {
            error.textContent = l('Máximo de 13 trazos', 'Maximum 13 strokes')
            return
          }
          const d = {
            strokes,
            tool,
            width: r.width,
            height: r.height,
            points: [point(e)],
          }
          canvas.onpointermove = (m) => {
            if (tool === 'pen') {
              if (d.points.length === 128)
                d.points = d.points.filter((_, i) => i % 2 === 0)
              d.points.push(point(m))
            } else d.points[1] = point(m)
            draw(canvas, d)
          }
          canvas.onpointercancel = () => {
            canvas.onpointermove = null
            canvas.style.pointerEvents = 'none'
            position()
          }
          canvas.onpointerup = (m) => {
            canvas.onpointermove(m)
            drawing = d
            canvas.onpointermove = null
            queueDraft()
          }
        }
      }).title = tool
    }
    const undoStroke = () => {
      if (!drawing) return
      const strokes = [...(drawing.strokes || [])]
      drawing = strokes.length
        ? { ...drawing, ...strokes.pop(), strokes }
        : undefined
      position()
      queueDraft()
    }
    btn(tools, '⟲', undoStroke).title = l('Deshacer trazo', 'Undo stroke')
    undoDrawing = undoStroke
    btn(tools, l('Borrar dibujo', 'Clear drawing'), () => {
      drawing = undefined
      queueDraft()
      canvas.style.pointerEvents = 'none'
      position()
    })
    const autoLabel = add(box, 'label', '', 'ix-auto')
    const auto = add(autoLabel, 'input')
    auto.type = 'checkbox'
    if (!PAGE.sandbox && saved?.draftId)
      try {
        auto.checked =
          sessionStorage.getItem(historyKey() + ':auto') === saved.draftId
      } catch {}
    add(autoLabel, 'span', l('Autoguardar en la ronda', 'Autosave to round'))
    const status = add(box, 'small', '', 'ix-status')
    const scope = add(box, 'select')
    scope.add(
      new Option(l('Solo este rango', 'This breakpoint'), 'current_breakpoint'),
    )
    scope.add(new Option(l('Todos los tamaños', 'All sizes'), 'all'))
    if (saved) scope.value = saved.scope
    scope.setAttribute('aria-label', l('Alcance', 'Scope'))
    const note = add(box, 'textarea')
    note.placeholder = l(
      'Nota visible para la ronda',
      'Note visible to reviewers',
    )
    note.maxLength = 1500
    const source =
      saved?.draftId &&
      state.threads.find((t) => t.design_change?.draftId === saved.draftId)
    if (source) note.value = source.comments[0].body
    function queueDraft() {
      dirty = true
      clearTimeout(timer)
      if (!auto.checked) return
      status.textContent = l('Pendiente…', 'Pending…')
      timer = setTimeout(() => {
        if (!pending && dispose === owner) persist(true)
      }, 950)
    }
    const owner = dispose
    auto.onchange = () => {
      if (!PAGE.sandbox && !auto.checked)
        try {
          sessionStorage.removeItem(historyKey() + ':auto')
        } catch {}
      clearTimeout(timer)
      status.textContent = ''
      if (auto.checked) queueDraft()
    }
    note.oninput = scope.onchange = queueDraft
    note.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        save.click()
      }
    }
    const error = add(box, 'div', '', 'ix-warning')
    error.setAttribute('role', 'status')
    function checkGeometry() {
      if (
        drawing &&
        (Math.abs(canvas.width - drawing.width) > 2 ||
          Math.abs(canvas.height - drawing.height) > 2)
      )
        error.textContent = l('El tamaño ha cambiado', 'Size changed')
    }
    const request_id =
      crypto.randomUUID?.() ||
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15
        return (c === 'x' ? n : (n & 3) | 8).toString(16)
      })
    const save = btn(
      box,
      l('Guardar propuesta', 'Save proposal'),
      () => persist(false),
      'ix-save',
    )
    async function persist(background) {
      clearTimeout(timer)
      if (pending) return
      error.textContent = ''
      if (Object.values(fields).some((f) => !f.validity.valid)) {
        error.textContent = l('Revisa los valores', 'Check field values')
        return
      }
      const changes = Object.entries(values).map(([property, after]) => ({
        property,
        before: before[property],
        after,
      }))
      const noteOnly = !changes.length && !drawing
      if (
        noteOnly &&
        (background || !note.value.trim() || saved || drafts.has(draftKey))
      ) {
        if (background) {
          status.textContent = ''
          return
        }
        error.textContent = l('Haz un cambio o dibuja', 'Edit or draw first')
        return
      }
      restore()
      if (
        !node.isConnected ||
        url !== pageUrl() ||
        viewport !== innerWidth + 'x' + innerHeight ||
        elText(node) !== anchor.text
      ) {
        error.textContent = l('La página ha cambiado', 'Page changed')
        return
      }
      if (changes.some((c) => read(node, c.property) !== c.before)) {
        error.textContent = l(
          'El estilo original ha cambiado',
          'Original style changed',
        )
        return
      }
      compare = false
      paint()
      const blocked = changes.find(blockedChange)
      if (blocked) {
        error.textContent =
          l('Comprueba la regla de ', 'Check rule for ') + blocked.property
        return
      }
      pending = true
      dirty = false
      save.disabled = true
      const session = dispose
      try {
        const nt = await api('POST', 'threads', {
          request_id,
          url,
          page_title: document.title.slice(0, 255),
          body:
            note.value.trim() || l('Propuesta de diseño', 'Design proposal'),
          anchor,
          breakpoint: anchor.bp,
          viewport,
          design_change: noteOnly
            ? undefined
            : {
                version: 1,
                breakpointInfo: surface.breakpointInfo(),
                draftId: saved?.draftId || request_id,
                scope: scope.value,
                changes,
                drawing,
              },
          ...inspectContext(node),
        })
        if (session !== dispose) return
        if (noteOnly) {
          close()
          replaceThread(nt)
          renderAll()
          openThread(nt.id)
          return
        }
        if (!nt.design_change)
          throw Error(
            l(
              'Actualiza el servidor para guardar diseños',
              'Update the server to save designs',
            ),
          )
        remember(draftKey, nt)
        if (auto.checked && !PAGE.sandbox)
          try {
            sessionStorage.setItem(
              historyKey() + ':auto',
              nt.design_change.draftId,
            )
          } catch {}
        if (auto.checked || saved?.draftId) drafts.set(draftKey, nt)
        if (background || dirty) {
          replaceThread(nt)
          status.textContent =
            l('Guardado en la ronda', 'Saved to round') + ' #' + nt.number
          if (dirty) queueDraft()
          return
        }
        close()
        replaceThread(nt)
        renderAll()
        openThread(nt.id)
      } catch (e) {
        error.textContent = e.message
        status.textContent = ''
      } finally {
        pending = false
        save.disabled = false
      }
    }
    surface.attach(node, change, spaces)
    paint()
    checkGeometry()
    box.scrollTop = 0
    if (drawNext) {
      tools.querySelector('[title=pen]').click()
      tools.scrollIntoView({ block: 'nearest' })
    } else box.querySelector('button').focus({ preventScroll: true })
  }
  function detail(list, th) {
    const d = th.design_change
    if (!d || !BOOT.actor.canInspect) return
    const summary = add(list, 'div', '', 'ix-detail')
    add(
      summary,
      'strong',
      l('Diseño', 'Design') +
        ' · ' +
        (d.scope === 'all' ? l('Todos', 'All') : th.breakpoint),
    )
    for (const c of d.changes)
      add(summary, 'div', c.property + ' ' + c.before + ' → ' + c.after)
    if (d.drawing)
      add(
        summary,
        'div',
        '✎ ' + d.drawing.tool + ' × ' + (1 + (d.drawing.strokes?.length || 0)),
      )
    btn(summary, l('Previsualizar', 'Preview'), () => {
      let nodes
      try {
        nodes = document.querySelectorAll(th.anchor.selector)
      } catch {}
      if (
        nodes?.length !== 1 ||
        (PAGE.sandbox
          ? !PAGE.scope.contains(nodes[0])
          : nodes[0].closest(excluded)) ||
        (th.component &&
          typeof componentOf === 'function' &&
          componentOf(nodes[0]) !== th.component) ||
        elText(nodes[0]) !== th.anchor.text ||
        nodes[0].localName !== th.anchor.tag ||
        th.breakpoint !== breakpoint()
      )
        return showToast(
          l('Comprueba el elemento y el tamaño', 'Check target and size'),
        )
      reset()
      const n = nodes[0],
        r = n.getBoundingClientRect()
      edit(n, r.left + scrollX + r.width / 2, r.top + scrollY + r.height / 2, d)
    })
    btn(summary, l('Copiar cambios', 'Copy changes'), async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(th, null, 2))
        showToast(l('Copiado', 'Copied'))
      } catch {
        showToast(l('Sin acceso al portapapeles', 'Clipboard unavailable'))
      }
    })
  }
  if (!PAGE.sandbox)
    document.addEventListener(
      'keydown',
      (e) => {
        if (!BOOT?.actor?.canInspect) return
        if (
          mode === 'inspect' &&
          undoDrawing &&
          (e.ctrlKey || e.metaKey) &&
          !e.altKey &&
          !e.shiftKey &&
          e.key.toLowerCase() === 'z' &&
          !e
            .composedPath()[0]
            .closest?.('input,textarea,select,[contenteditable]')
        ) {
          e.preventDefault()
          e.stopImmediatePropagation()
          undoDrawing()
          return
        }
        if (settings?.isConnected && e.key === 'Escape') {
          settings.remove()
          e.stopImmediatePropagation()
          return
        }
        if (
          e.shiftKey &&
          !e.ctrlKey &&
          !e.altKey &&
          !e.metaKey &&
          !e.repeat &&
          !e
            .composedPath()[0]
            .closest?.('textarea,input,select,[contenteditable]')
        ) {
          if (e.code === 'Comma') {
            e.preventDefault()
            preferences()
            return
          }
          const key = {
            KeyV: 'inspect',
            KeyR: 'rulers',
            KeyP: 'draw',
            KeyT: 'theme',
            KeyD: 'dock',
          }[e.code]
          if (key) {
            e.preventDefault()
            e.stopImmediatePropagation()
            if (key === 'dock') dock()
            else bar.querySelector('[data-inspect="' + key + '"]')?.click()
            return
          }
        }
        if (mode && e.key === 'Escape') {
          e.stopImmediatePropagation()
          close()
        }
      },
      true,
    )
  if (!PAGE.sandbox) window.addEventListener('pagehide', shutdown)
  if (!PAGE.sandbox)
    document.addEventListener('astro:before-swap', () => {
      if (dispose) showToast(l('Vista previa descartada', 'Preview discarded'))
      shutdown()
    })
  function shutdown() {
    reset()
    if (rulers) rulers = surface.toggleRulers()
  }
  return {
    destroy() {
      shutdown()
      surface?.destroy()
    },
    allow: (e) => !!mode && prefs?.allow(e),
    shutdown,
    toolbar,
    detail,
    reset,
    edit,
    active: () => !!mode,
  }
}
