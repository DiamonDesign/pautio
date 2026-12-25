function createInspectCanvas({ root, host, box, bar, l }) {
  let node,
    change,
    tokens = new Map(),
    rulers = false,
    dock = false,
    drag,
    guides = []
  const layer = document.createElement('div')
  layer.className = 'inspect-canvas'
  root.appendChild(layer)
  const guideKey = PAGE.sandbox ? 'pautio-embed-guides' : 'pautio-guides'
  const saved = () => {
    try {
      localStorage.setItem(guideKey, JSON.stringify(guides))
    } catch (_) {}
  }
  try {
    guides = JSON.parse(localStorage.getItem(guideKey) || '[]')
  } catch (_) {}
  guides = Array.isArray(guides)
    ? guides
        .filter(
          (g) => g && ['x', 'y'].includes(g.axis) && Number.isFinite(g.value),
        )
        .slice(0, 100)
    : []
  const snap = (n, free) => {
    if (free) return Math.round(n) + 'px'
    let best = null,
      distance = 5
    for (const [name, value] of tokens) {
      const m = String(value).match(/^(-?\d+(?:\.\d+)?)px$/)
      if (m && Math.abs(+m[1] - n) < distance) {
        distance = Math.abs(+m[1] - n)
        best = name.startsWith('--') ? 'var(' + name + ')' : value
      }
    }
    return best || Math.round(n) + 'px'
  }
  const mediaRules = new Map()
  const edges = new Set()
  const widthPattern =
    /\(\s*(min|max)-width\s*:\s*(\d*\.?\d+)\s*(px|rem|em)\s*\)/gi
  function updateMedia() {
    edges.clear()
    const width = Math.max(
      0,
      window.innerWidth -
        (dock && window.innerWidth > 600
          ? box.getBoundingClientRect().width
          : 0),
    )
    const visit = (rules) => {
      for (const rule of rules) {
        if (rule.media && rule.conditionText != null) {
          if (dock && !mediaRules.has(rule))
            mediaRules.set(rule, rule.conditionText)
          const original = mediaRules.get(rule) ?? rule.conditionText
          const length = (value, unit) => {
            // Media-query em and rem units use the browser's initial font size.
            const edge = Number(value) * (unit.toLowerCase() === 'px' ? 1 : 16)
            edges.add(edge)
            return edge
          }
          const compare = (a, op, b) =>
            ({
              '<': a < b,
              '<=': a <= b,
              '>': a > b,
              '>=': a >= b,
              '=': a === b,
            })[op]
          const truth = (value) =>
            value ? '(min-width: 0px)' : '(max-width: 0px)'
          const transformed = original
            .replace(widthPattern, (_, kind, value, unit) => {
              const edge = length(value, unit)
              return truth(
                kind.toLowerCase() === 'min' ? width >= edge : width <= edge,
              )
            })
            .replace(
              /\(\s*(?:(\d*\.?\d+)\s*(px|rem|em)\s*(<=|>=|<|>|=)\s*)?width\s*(<=|>=|<|>|=)\s*(\d*\.?\d+)\s*(px|rem|em)\s*\)/gi,
              (_, left, leftUnit, leftOp, rightOp, right, rightUnit) =>
                truth(
                  (left == null ||
                    compare(length(left, leftUnit), leftOp, width)) &&
                    compare(width, rightOp, length(right, rightUnit)),
                ),
            )
            .replace(
              /\(\s*(\d*\.?\d+)\s*(px|rem|em)\s*(<=|>=|<|>|=)\s*width\s*\)/gi,
              (_, value, unit, op) =>
                truth(compare(length(value, unit), op, width)),
            )
          if (dock && rule.conditionText !== transformed)
            rule.media.mediaText = transformed
        }
        if (rule.cssRules) visit(rule.cssRules)
      }
    }
    for (const sheet of document.styleSheets) {
      try {
        visit(sheet.cssRules)
      } catch (_) {}
    }
  }
  function restoreMedia() {
    for (const [rule, original] of mediaRules) {
      try {
        rule.media.mediaText = original
      } catch (_) {}
    }
    mediaRules.clear()
    edges.clear()
  }
  const rulerStyles = new Map()
  function setRulers(enabled) {
    if (!enabled) {
      for (const [el, props] of rulerStyles)
        for (const [prop, old] of Object.entries(props)) {
          if (old.value) el.style.setProperty(prop, old.value, old.priority)
          else el.style.removeProperty(prop)
        }
      rulerStyles.clear()
      return
    }
    if (PAGE.sandbox) return
    const save = (el, prop, value) => {
      if (!rulerStyles.has(el)) rulerStyles.set(el, {})
      rulerStyles.get(el)[prop] = {
        value: el.style.getPropertyValue(prop),
        priority: el.style.getPropertyPriority(prop),
      }
      el.style.setProperty(prop, value, 'important')
    }
    const html = document.documentElement
    const htmlStyle = getComputedStyle(html)
    save(html, 'padding-top', `calc(${htmlStyle.paddingTop} + 16px)`)
    save(html, 'padding-left', `calc(${htmlStyle.paddingLeft} + 16px)`)
    for (const el of document.body.querySelectorAll('*')) {
      if (el === host || host.contains(el)) continue
      const style = getComputedStyle(el)
      if (style.position !== 'sticky') continue
      if (style.top !== 'auto') save(el, 'top', `calc(${style.top} + 16px)`)
      if (style.left !== 'auto') save(el, 'left', `calc(${style.left} + 16px)`)
    }
  }
  let originalPadding = null,
    priority = '',
    basePadding = 0,
    dockSize = 0
  const splitter = document.createElement('div')
  splitter.className = 'ix-splitter'
  splitter.tabIndex = 0
  splitter.setAttribute('role', 'separator')
  splitter.setAttribute('aria-orientation', 'vertical')
  splitter.setAttribute(
    'aria-label',
    l('Ancho del inspector', 'Inspector width'),
  )
  splitter.hidden = true
  root.appendChild(splitter)
  const resizeDock = (width) => {
    dockSize = Math.round(Math.max(290, Math.min(innerWidth * 0.72, width)))
    box.style.width = dockSize + 'px'
    reserve()
    refresh()
  }
  splitter.onpointerdown = (e) => {
    splitter.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  splitter.onpointermove = (e) => {
    if (dock && splitter.hasPointerCapture(e.pointerId))
      resizeDock(innerWidth - e.clientX)
  }
  splitter.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      resizeDock(
        box.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 16 : -16),
      )
    }
  }
  function reserve() {
    if (!dock) return
    const html = document.documentElement
    if (originalPadding === null) {
      originalPadding = html.style.paddingRight
      priority = html.style.getPropertyPriority('padding-right')
      basePadding = parseFloat(getComputedStyle(html).paddingRight) || 0
    }
    const width = box.getBoundingClientRect().width
    splitter.hidden = innerWidth <= 600
    splitter.style.right = width - 5 + 'px'
    splitter.setAttribute('aria-valuenow', String(Math.round(width)))
    if (innerWidth > 600)
      html.style.setProperty(
        'padding-right',
        basePadding + width + 'px',
        'important',
      )
    else html.style.setProperty('padding-right', originalPadding, priority)
    updateMedia()
  }
  function restore() {
    if (originalPadding !== null) {
      document.documentElement.style.setProperty(
        'padding-right',
        originalPadding,
        priority,
      )
      splitter.hidden = true
      box.style.width = ''
      originalPadding = null
    }
    restoreMedia()
  }
  const observer = new ResizeObserver(() => {
    if (dock) reserve()
  })
  observer.observe(box)
  function refresh() {
    layer.replaceChildren()
    if (rulers) {
      for (const axis of ['x', 'y']) {
        const ruler = document.createElement('div')
        ruler.className = `inspect-ruler inspect-ruler-${axis}`
        ruler.addEventListener('pointerdown', (e) => {
          e.preventDefault()
          if (guides.length >= 100) return
          drag = { guide: guides.length, axis }
          guides.push({ axis, value: axis === 'x' ? e.clientX : e.clientY })
          refresh()
        })
        for (
          let n = 0;
          n < (axis === 'x' ? innerWidth : innerHeight);
          n += 100
        ) {
          const tick = document.createElement('span')
          tick.className = 'inspect-ruler-label'
          tick.style[axis === 'x' ? 'left' : 'top'] = n + 'px'
          tick.textContent = n
          ruler.appendChild(tick)
        }
        layer.appendChild(ruler)
      }
      const corner = document.createElement('button')
      corner.className = 'inspect-corner'
      corner.title = l(
        'Doble clic para quitar las guías',
        'Double click to clear guides',
      )
      corner.ondblclick = () => {
        guides = []
        saved()
        refresh()
      }
      layer.append(corner)
      guides.forEach((g, i) => {
        const el = document.createElement('div')
        el.className = `inspect-guide inspect-guide-${g.axis}`
        el.style[g.axis === 'x' ? 'left' : 'top'] = g.value + 'px'
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault()
          if (e.detail >= 2) {
            guides.splice(i, 1)
            saved()
            refresh()
            return
          }
          drag = { guide: i, axis: g.axis, stationary: true }
        })
        el.addEventListener('dblclick', () => {
          guides.splice(i, 1)
          saved()
          refresh()
        })
        layer.appendChild(el)
      })
    }
    if (!node || !node.isConnected) return
    const r = node.getBoundingClientRect()
    const style = getComputedStyle(node)
    function band(prop, rect, axis, sign) {
      const h = document.createElement('div')
      h.className =
        'inspect-canvas-band ' +
        (prop.startsWith('margin')
          ? 'inspect-margin-band'
          : 'inspect-padding-band')
      Object.assign(h.style, {
        left: rect.left + 'px',
        top: rect.top + 'px',
        width: Math.max(6, rect.width) + 'px',
        height: Math.max(6, rect.height) + 'px',
        cursor: axis === 'x' ? 'ew-resize' : 'ns-resize',
      })
      h.title = prop
      h.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        drag = {
          prop,
          initial:
            prop === 'gap'
              ? parseFloat(style.getPropertyValue('gap')) || 0
              : parseFloat(style.getPropertyValue(prop)) || 0,
          x: e.clientX,
          y: e.clientY,
          axis,
          sign,
        }
      })
      layer.appendChild(h)
    }
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const vertical = side === 'top' || side === 'bottom',
        sign = side === 'top' || side === 'left' ? -1 : 1
      for (const kind of ['margin', 'padding']) {
        const prop = kind + '-' + side,
          size = Math.max(6, parseFloat(style.getPropertyValue(prop)) || 0),
          outward = kind === 'margin'
        let rect
        if (vertical)
          rect = {
            left: r.left,
            top:
              side === 'top'
                ? r.top + (outward ? -size : 0)
                : r.bottom - (outward ? 0 : size),
            width: r.width,
            height: size,
          }
        else
          rect = {
            left:
              side === 'left'
                ? r.left + (outward ? -size : 0)
                : r.right - (outward ? 0 : size),
            top: r.top,
            width: size,
            height: r.height,
          }
        band(prop, rect, vertical ? 'y' : 'x', outward ? sign : -sign)
      }
    }
    const children = [...node.children].filter(
      (el) =>
        el.getBoundingClientRect().width && el.getBoundingClientRect().height,
    )
    if (/flex|grid/.test(style.display))
      for (let i = 1; i < Math.min(children.length, 101); i++) {
        const a = children[i - 1].getBoundingClientRect(),
          b = children[i].getBoundingClientRect(),
          horizontal = b.left >= a.right,
          space = horizontal ? b.left - a.right : b.top - a.bottom
        if (
          space >= 0 &&
          (horizontal
            ? Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)
            : Math.min(a.right, b.right) > Math.max(a.left, b.left))
        )
          band(
            'gap',
            horizontal
              ? {
                  left: a.right,
                  top: Math.max(a.top, b.top),
                  width: space,
                  height: Math.min(a.height, b.height),
                }
              : {
                  left: Math.max(a.left, b.left),
                  top: a.bottom,
                  width: Math.min(a.width, b.width),
                  height: space,
                },
            horizontal ? 'x' : 'y',
            1,
          )
      }
    for (const [prop, x, y, axis] of [
      ['width', r.right, r.top + r.height / 2, 'x'],
      ['height', r.left + r.width / 2, r.bottom, 'y'],
    ]) {
      const h = document.createElement('div')
      h.className = 'inspect-canvas-handle'
      h.style.left = x + 'px'
      h.style.top = y + 'px'
      h.textContent = axis === 'x' ? '↔' : '↕'
      h.title = prop
      h.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        drag = {
          prop,
          initial: parseFloat(style.getPropertyValue(prop)) || 0,
          x: e.clientX,
          y: e.clientY,
          axis,
          sign: 1,
        }
      })
      layer.appendChild(h)
    }
  }
  function move(e) {
    if (!drag) return
    if (drag.guide != null) {
      let v = drag.axis === 'x' ? e.clientX : e.clientY
      if (!e.ctrlKey && !e.metaKey) {
        const bounds = node?.getBoundingClientRect()
        const points = [
          ...(bounds
            ? [
                drag.axis === 'x'
                  ? bounds.left + bounds.width / 2
                  : bounds.top + bounds.height / 2,
              ]
            : []),
          0,
          ...(node
            ? drag.axis === 'x'
              ? [
                  node.getBoundingClientRect().left,
                  node.getBoundingClientRect().right,
                ]
              : [
                  node.getBoundingClientRect().top,
                  node.getBoundingClientRect().bottom,
                ]
            : []),
          ...guides
            .filter((g, i) => i !== drag.guide && g.axis === drag.axis)
            .map((g) => g.value),
        ]
        for (const point of points)
          if (Math.abs(point - v) < 6) {
            v = point
            break
          }
      }
      drag.stationary = false
      guides[drag.guide].value = v
      refresh()
      return
    }
    const delta =
      (drag.axis === 'y' ? e.clientY - drag.y : e.clientX - drag.x) * drag.sign
    change(
      drag.prop,
      snap(
        drag.prop.startsWith('margin')
          ? drag.initial + delta
          : Math.max(0, drag.initial + delta),
        e.ctrlKey || e.metaKey,
      ),
    )
    refresh()
  }
  function up() {
    if (drag?.guide != null && !drag.stationary) {
      if (
        guides[drag.guide]?.value < 16 ||
        guides[drag.guide]?.value >
          (drag.axis === 'x' ? innerWidth : innerHeight)
      )
        guides.splice(drag.guide, 1)
      saved()
      refresh()
    }
    drag = null
  }
  const draggables = (PAGE.sandbox ? [] : [box, bar])
    .filter(Boolean)
    .map((el) => {
      const down = (e) => {
        if (
          (dock && el === box) ||
          (el === box && !box.firstElementChild?.contains(e.target)) ||
          e.target.closest('button,input,textarea,select,a')
        )
          return
        const rect = el.getBoundingClientRect()
        const sx = e.clientX,
          sy = e.clientY
        const moving = (ev) => {
          el.style.position = 'fixed'
          el.style.transform = 'none'
          el.style.left =
            Math.max(
              0,
              Math.min(window.innerWidth - 40, rect.left + ev.clientX - sx),
            ) + 'px'
          el.style.top =
            Math.max(
              0,
              Math.min(window.innerHeight - 30, rect.top + ev.clientY - sy),
            ) + 'px'
          el.style.right = 'auto'
          el.style.bottom = 'auto'
        }
        const end = () => {
          const pos = el.getBoundingClientRect()
          if (
            (el === bar &&
              Math.abs(pos.left + pos.width / 2 - innerWidth / 2) < 25 &&
              innerHeight - pos.bottom < 38) ||
            (el === box && innerWidth - pos.right < 18)
          ) {
            for (const k of [
              'position',
              'left',
              'top',
              'right',
              'bottom',
              'transform',
            ])
              el.style[k] = ''
            if (el === box) el.classList.remove('ix-left')
          }
          window.removeEventListener('pointermove', moving)
          window.removeEventListener('pointerup', end)
        }
        window.addEventListener('pointermove', moving)
        window.addEventListener('pointerup', end)
      }
      el.addEventListener('pointerdown', down)
      return () => el.removeEventListener('pointerdown', down)
    })
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  const onResize = () => {
    if (dock) reserve()
    refresh()
  }
  window.addEventListener('resize', onResize)
  window.addEventListener('scroll', refresh, true)
  return {
    breakpointInfo() {
      updateMedia()
      const width = Math.max(
        0,
        window.innerWidth -
          (dock && window.innerWidth > 600
            ? box.getBoundingClientRect().width
            : 0),
      )
      const sorted = [...edges].sort((a, b) => a - b)
      const from = sorted.filter((n) => n <= width).at(-1) ?? 0
      const to = sorted.find((n) => n > width) ?? null
      const css = getComputedStyle(document.documentElement)
      const name = Array.from(css).find(
        (k) =>
          /^--(?:breakpoint|bp|screen)-/.test(k) &&
          parseFloat(css.getPropertyValue(k)) *
            (css.getPropertyValue(k).trim().endsWith('rem') ? 16 : 1) ===
            from,
      )
      return { width: Math.round(width), from, to, name: name || null }
    },
    toggleRulers() {
      rulers = !rulers
      setRulers(rulers)
      refresh()
      return rulers
    },
    toggleDock() {
      dock = !dock
      if (dock) {
        box.style.left = ''
        box.style.top = ''
        box.style.right = ''
        box.style.bottom = ''
      }
      if (dock && dockSize) box.style.width = dockSize + 'px'
      box.classList.toggle('inspect-docked', dock)
      if (dock) reserve()
      else restore()
      return dock
    },
    attach(n, c, t) {
      node = n
      change = c
      tokens = t || new Map()
      refresh()
    },
    detach() {
      drag = null
      node = null

      if (dock) {
        dock = false
        box.classList.remove('inspect-docked')
        restore()
      }
      refresh()
    },
    refresh,
    destroy() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', refresh, true)
      observer.disconnect()
      setRulers(false)
      restore()
      draggables.forEach((fn) => fn())
      splitter.remove()
      layer.remove()
      box.classList.remove('inspect-docked')
    },
  }
}
