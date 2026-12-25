/* Pautio — widget de feedback visual. Sin dependencias. Todo el texto de usuario se pinta con textContent. */
;(function () {
  'use strict'
  var D = window.PAU_I18N || {}
  function t(s) {
    var r = D[s] || s
    for (var i = 1; i < arguments.length; i++)
      r = r.replace(/%[sd]/, arguments[i])
    return r
  }
  if (window.__pauLoaded) return
  window.__pauLoaded = true

  var PAGE = window.PAU_PAGE || {}
  var BOOT = null
  if (!PAGE.rest) return

  /* ------------------------------------------------------------------ utilidades */
  var token = sessionStorage.getItem(PAGE.key)
  var generation = 0,
    expired = false,
    revision = 0
  function expire() {
    if (expired) return
    expired = true; inspector.shutdown()
    if (sessionStorage.getItem(PAGE.key) === token)
      sessionStorage.removeItem(PAGE.key)
    if (BOOT) setMode('browse')
    host.remove()
    fontCss.remove()
    var msg = el('div', {
      role: 'alert',
      text: t('The review link is no longer active.'),
    })
    msg.style.cssText =
      'position:fixed;bottom:15px;left:15px;background:#1f1d2b;color:white;padding:16px;border-radius:12px;z-index:2147483645'
    document.body.appendChild(msg)
    setTimeout(function () {
      msg.remove()
    }, 6000)
  }
  function api(method, path, body, params) {
    var url = new URL(path, PAGE.rest)
    if (params) url.search = new URLSearchParams(params)
    var h = { Authorization: 'Bearer ' + token }
    if (body) h['Content-Type'] = 'application/json'
    var version = generation
    if (method === 'POST') revision++
    var request = fetch(url, {
      headers: h,
      method: method,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      body: body ? JSON.stringify(body) : undefined,
    }).then(async function (r) {
      if (r.status === 401 || r.status === 403) expire()
      if (version !== generation) throw Error('Navigation')
      var j = await r.json()
      if (!r.ok) throw Error(j.message || t('Error %d', r.status))
      return j
    })
    if (method !== 'POST') return request
    return request.finally(function () {
      revision++
    })
  }
  function pageUrl() {
    // Only public content selectors. Never persist campaign, login or invitation parameters.
    var params = new URLSearchParams()
    new URLSearchParams(location.search).forEach(function (value, key) {
      if (
        /^(ficha|id|p|page|paged|post|product|producto|item|category|categoria|cat|tag|lang|locale|filter|sort|order|tab|view|variant|slug)$/.test(
          key,
        ) &&
        /^[a-zA-Z0-9._~-]{1,100}$/.test(value)
      )
        params.append(key, value)
    })
    params.sort()
    var query = params.toString()
    return location.pathname + (query ? '?' + query : '')
  }

  function breakpoint() {
    var w = window.innerWidth
    return w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop'
  }
  var BP_LABEL = {
    mobile: t('Mobile'),
    tablet: t('Tablet'),
    desktop: t('Desktop'),
  }
  var STATUS_LABEL = {
    open: t('Open'),
    in_progress: t('In progress'),
    resolved: t('Resolved'),
    merged: t('Merged'),
  }

  function el(tag, attrs, children) {
    var n = document.createElement(tag)
    if (attrs)
      Object.keys(attrs).forEach(function (k) {
        if (k === 'text') n.textContent = attrs[k]
        else if (k === 'html')
          n.innerHTML = attrs[k] // sólo se usa con SVG propios
        else if (k === 'class') n.className = attrs[k]
        else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k])
        else n.setAttribute(k, attrs[k])
      })
    ;(children || []).forEach(function (c) {
      if (c)
        n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c)
    })
    return n
  }

  /** Marca: por defecto Pautio; con marca blanca (plan Agencia) llega nombre y logo propios y sin insignia. */
  function brand() {
    return (BOOT && BOOT.brand) || { name: 'Pautio', logo: '', badge: true }
  }
  function logoEl() {
    var b = brand()
    if (b.logo && /^https:\/\//i.test(b.logo))
      return el('span', { class: 'logo has-img' }, [
        el('img', { src: b.logo, alt: '' }),
      ])
    return el('span', { class: 'logo', html: ICONS.logo })
  }

  var ICONS = {
    logo: '<svg viewBox="0 0 24 24" fill="none" stroke="#1f1d2b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V5h11l-2 4 2 4H5"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 20l1.3-5.1A8.5 8.5 0 1 1 21 11.5z"/><path d="M12 8v6M9 11h6"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    min: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    arrow:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    check:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  }

  function timeAgo(iso) {
    if (!iso) return ''
    var d = (new Date(iso).getTime() - Date.now()) / 1000
    var rtf =
      window.Intl && Intl.RelativeTimeFormat
        ? new Intl.RelativeTimeFormat(t('en'), { numeric: 'auto' })
        : null
    var units = [
      ['year', 31536000],
      ['month', 2592000],
      ['week', 604800],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
    ]
    for (var i = 0; i < units.length; i++) {
      if (Math.abs(d) >= units[i][1])
        return rtf
          ? rtf.format(Math.round(d / units[i][1]), units[i][0])
          : new Date(iso).toLocaleString()
    }
    return t('now')
  }

  /* ------------------------------------------------------------------ anclaje */
  function norm(s) {
    return String(s || '')
      .replace(/\s+/g, ' ')
      .trim()
  }
  var excluded =
    '[data-pau-ignore],input,textarea,select,[contenteditable],script,style,noscript,template,[hidden]'
  function elText(n) {
    if (n.closest(excluded)) return ''
    if (n.tagName === 'IMG')
      return 'img:' + (n.getAttribute('alt') || '').slice(0, 120)
    if (!n.querySelector(excluded)) return norm(n.innerText || '').slice(0, 120)
    // Prune entire private subtrees before reading any text, including inside links.
    var walker = document.createTreeWalker(
      n,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (child) {
          if (child.nodeType === 3) return NodeFilter.FILTER_ACCEPT
          if (
            child.matches(excluded) ||
            (!child.getClientRects().length &&
              getComputedStyle(child).display === 'none') ||
            getComputedStyle(child).visibility === 'hidden'
          )
            return NodeFilter.FILTER_REJECT
          return NodeFilter.FILTER_SKIP
        },
      },
    )
    var out = '',
      child
    while (out.length < 120 && (child = walker.nextNode()))
      out = norm(out + ' ' + child.nodeValue)
    return out.slice(0, 120)
  }
  var BAD_CLASS =
    /^(is-|has-|pau|active|current|hover|focus|open|show|visible|animated|wp-elements-|lazy)/

  function cssPath(node) {
    var parts = []
    var n = node
    while (n && n.nodeType === 1 && n !== document.documentElement) {
      var part = n.tagName.toLowerCase()
      if (n.id && /^[A-Za-z][\w-]{0,60}$/.test(n.id) && !/\d{4,}/.test(n.id)) {
        parts.unshift('#' + CSS.escape(n.id))
        var s1 = parts.join(' > ')
        try {
          if (document.querySelectorAll(s1).length === 1) return s1
        } catch (e) {}
        n = n.parentElement
        continue
      }
      var cls = [].filter
        .call(n.classList, function (c) {
          return (
            /^[A-Za-z][\w-]{1,40}$/.test(c) &&
            !/\d{3,}/.test(c) &&
            !BAD_CLASS.test(c)
          )
        })
        .slice(0, 2)
      if (cls.length)
        part +=
          '.' +
          cls
            .map(function (c) {
              return CSS.escape(c)
            })
            .join('.')
      var parent = n.parentElement
      if (parent) {
        var same = [].filter.call(parent.children, function (s) {
          return s.tagName === n.tagName
        })
        if (same.length > 1)
          part += ':nth-of-type(' + (same.indexOf(n) + 1) + ')'
      }
      parts.unshift(part)
      var s2 = parts.join(' > ')
      try {
        if (document.querySelectorAll(s2).length === 1) return s2
      } catch (e2) {}
      n = parent
    }
    return parts.join(' > ')
  }

  function xPath(node) {
    var p = []
    var n = node
    while (n && n.nodeType === 1) {
      var i = 1,
        s = n.previousElementSibling
      while (s) {
        if (s.tagName === n.tagName) i++
        s = s.previousElementSibling
      }
      p.unshift(n.tagName.toLowerCase() + '[' + i + ']')
      n = n.parentElement
    }
    return '/' + p.join('/')
  }

  function docSize() {
    var d = document.documentElement
    return {
      w: Math.max(d.scrollWidth, d.clientWidth),
      h: Math.max(d.scrollHeight, d.clientHeight),
    }
  }

  function buildAnchor(node, pageX, pageY) {
    var r = node.getBoundingClientRect()
    var ax = r.left + window.scrollX,
      ay = r.top + window.scrollY
    var ds = docSize()
    return {
      v: 1,
      selector: cssPath(node).slice(0, 1000),
      xpath: xPath(node).length <= 1000 ? xPath(node) : '',
      tag: node.tagName.toLowerCase(),
      text: elText(node),
      rx: r.width ? Math.min(1, Math.max(0, (pageX - ax) / r.width)) : 0,
      ry: r.height ? Math.min(1, Math.max(0, (pageY - ay) / r.height)) : 0,
      abs: { x: Math.round(pageX), y: Math.round(pageY), dw: ds.w },
      eid: (function () {
        var e = node.closest && node.closest('.elementor-element[data-id]')
        return e ? e.getAttribute('data-id') : ''
      })(),
      bp: breakpoint(),
    }
  }

  function visible(n) {
    var r = n.getBoundingClientRect()
    return r.width > 0 || r.height > 0
  }

  function resolveAnchor(a) {
    if (!a || typeof a !== 'object') return null
    a = {
      selector:
        typeof a.selector === 'string' && a.selector.length <= 1000
          ? a.selector
          : '',
      xpath:
        typeof a.xpath === 'string' && a.xpath.length <= 1000 ? a.xpath : '',
      text: typeof a.text === 'string' ? a.text : '',
      tag:
        typeof a.tag === 'string' && /^[a-z][a-z0-9-]{0,30}$/i.test(a.tag)
          ? a.tag.toLowerCase()
          : '',
      eid: typeof a.eid === 'string' ? a.eid : '',
      rx: a.rx,
      ry: a.ry,
    }
    var bySel = null,
      byX = null
    try {
      bySel = a.selector ? document.querySelector(a.selector) : null
    } catch (e) {}
    if (bySel && (!a.text || elText(bySel) === a.text) && visible(bySel))
      return { el: bySel, how: 'selector' }
    try {
      byX = a.xpath
        ? document.evaluate(
            a.xpath,
            document,
            null,
            XPathResult.FIRST_ORDERED_NODE_TYPE,
            null,
          ).singleNodeValue
        : null
    } catch (e2) {}
    if (byX && (!a.text || elText(byX) === a.text) && visible(byX))
      return { el: byX, how: 'xpath' }
    // Elementor: el data-id del widget sobrevive a cambios de estructura y de clases.
    if (a.eid && /^[a-z0-9]{1,12}$/i.test(a.eid)) {
      var w = document.querySelector(
        '.elementor-element[data-id="' + a.eid + '"]',
      )
      if (w && visible(w)) {
        var inner = a.tag ? w.querySelectorAll(a.tag) : []
        for (var j = 0; j < inner.length; j++) {
          if (visible(inner[j]) && (!a.text || elText(inner[j]) === a.text))
            return { el: inner[j], how: 'elementor' }
        }
        if (w.tagName.toLowerCase() === a.tag)
          return { el: w, how: 'elementor' }
        if (inner.length === 1 && visible(inner[0]))
          return { el: inner[0], how: 'elementor-loose' }
        return { el: w, how: 'elementor-widget' }
      }
    }
    if (a.text && a.text.length >= 3 && a.tag) {
      var cands = document.getElementsByTagName(a.tag)
      for (var i = 0; i < cands.length && i < 3000; i++) {
        if (
          !host.contains(cands[i]) &&
          elText(cands[i]) === a.text &&
          visible(cands[i])
        )
          return { el: cands[i], how: 'text' }
      }
    }
    // El texto puede haber cambiado precisamente porque se atendió el comentario: aceptamos la estructura.
    if (bySel && visible(bySel)) return { el: bySel, how: 'selector-loose' }
    if (byX && visible(byX)) return { el: byX, how: 'xpath-loose' }
    // Sin elemento no pintamos por coordenadas: un pin mal colocado confunde más que uno "sin ubicar".
    // Las coordenadas absolutas se guardan igualmente como contexto para la IA.
    return null
  }

  function anchorPoint(a) {
    var r
    // Un anclaje corrupto o malicioso no debe romper el resto de pins de la página.
    try {
      r = resolveAnchor(a)
    } catch (e) {
      return null
    }
    if (!r) return null
    if (!r.el) return { x: r.x, y: r.y, approx: true }
    var b = r.el.getBoundingClientRect()
    return {
      x: b.left + window.scrollX + (a.rx || 0) * b.width,
      y: b.top + window.scrollY + (a.ry || 0) * b.height,
      approx: r.how === 'absolute',
    }
  }

  function componentOf(node) {
    var target = node.closest('[data-pau-component]')
    return target ? target.getAttribute('data-pau-component') : ''
  }
  /* ------------------------------------------------------------------ montaje */
  var host = el('div', { id: 'pau-root', 'data-pau-ignore': '' })
  host.style.cssText =
    'position:absolute!important;top:0!important;left:0!important;width:0!important;height:0!important;z-index:2147483000!important;pointer-events:none!important;'
  var root = host.attachShadow({ mode: 'open' })

  var fontCss = document.createElement('style')
  fontCss.id = 'pau-fonts'
  var fb = PAGE.assets + 'fonts/'
  fontCss.textContent =
    "@font-face{font-family:'Pau Unbounded';font-weight:500;font-display:swap;src:url(" +
    fb +
    "unbounded-latin-500-normal.woff2) format('woff2')}" +
    "@font-face{font-family:'Pau Unbounded';font-weight:600;font-display:swap;src:url(" +
    fb +
    "unbounded-latin-600-normal.woff2) format('woff2')}" +
    "@font-face{font-family:'Pau Ubuntu';font-weight:400;font-display:swap;src:url(" +
    fb +
    "ubuntu-latin-400-normal.woff2) format('woff2')}" +
    "@font-face{font-family:'Pau Ubuntu';font-weight:500;font-display:swap;src:url(" +
    fb +
    "ubuntu-latin-500-normal.woff2) format('woff2')}" +
    "@font-face{font-family:'Pau Ubuntu';font-weight:700;font-display:swap;src:url(" +
    fb +
    "ubuntu-latin-700-normal.woff2) format('woff2')}"

  var wrap = el('div', { class: 'pau' })
  var layer = el('div', { class: 'layer' })
  var hoverBox = el('div', { class: 'hover-box' }, [
    el('span', { class: 'hover-tag' }),
  ])
  var hint = el('div', {
    class: 'hint',
    text: t('Click any element to comment on it · Esc to exit'),
  })
  var toast = el('div', { class: 'toast' })
  var panel = el('div', { class: 'panel' })
  var bar = el('div', { class: 'bar' })
  wrap.appendChild(layer)
  wrap.appendChild(hoverBox)
  wrap.appendChild(hint)
  wrap.appendChild(panel)
  wrap.appendChild(bar)
  wrap.appendChild(toast)

  /* ------------------------------------------------------------------ estado */
  var state = {
    threads: [],
    otherPages: 0,
    mode: 'browse',
    panel: false,
    minimized: false,
    showResolved: false,
    allSizes: false,
    activeId: null,
    card: null,
  }
  try {
    state.minimized = sessionStorage.getItem('pau_min') === '1'
  } catch (e) {}

  function showToast(msg) {
    toast.textContent = msg
    toast.classList.add('is-on')
    clearTimeout(showToast.t)
    showToast.t = setTimeout(function () {
      toast.classList.remove('is-on')
    }, 2400)
  }

  function visibleThreads() {
    var bp = breakpoint()
    return state.threads.filter(function (t) {
      if (t.status === 'merged') return false
      if (t.status === 'resolved' && !state.showResolved) return false
      if (!state.allSizes && t.breakpoint !== bp) return false
      return true
    })
  }
  function openCount() {
    return state.threads.filter(function (t) {
      return t.status === 'open' || t.status === 'in_progress'
    }).length
  }

  /* ------------------------------------------------------------------ toolbar */
  /* Pautio Inspect generated */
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

function inspectDelivery({ settings, add, btn, l, open }) {
  const area = add(settings, 'details', '', 'ix-delivery')
  add(area, 'summary', l('Exportar y enviar', 'Export and send'))
  btn(
    area,
    l('Descargar JSON', 'Download JSON'),
    () => {
      const blob = new Blob(
        [
          JSON.stringify(
            { source: 'pautio', page: pageUrl(), notes: open },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      )
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'pautio.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    },
    'ix-json',
  )
  if (PAGE.sandbox) return
  const label = add(area, 'div', 'MCP …', 'ix-mcp')
  const wp = typeof apiUrl === 'function'
  const output = add(area, 'textarea')
  output.readOnly = true
  output.setAttribute('aria-label', 'MCP')
  output.style.width = '100%'
  const copy = (title, value) =>
    btn(area, title, async () => {
      try {
        await navigator.clipboard.writeText(value())
        showToast(l('Copiado', 'Copied'))
      } catch {
        output.value = value()
        output.select()
      }
    })
  copy(
    l('Copiar configuración MCP', 'Copy MCP configuration'),
    () => output.value,
  )
  copy(l('Copiar instrucción «pa»', 'Copy “pa” instruction'), () =>
    l(
      'Cuando escriba «pa», consulta con MCP las propuestas abiertas de Pautio de este proyecto. Verifica el elemento, aplica los cambios autorizados y prueba el resultado. Responde y resuelve solo las propuestas verificadas si tienes permiso.',
      'When I type “pa”, read this project’s open Pautio proposals via MCP. Verify targets, apply authorized edits and test. Reply to and resolve only verified proposals if permitted.',
    ),
  )
  const send = btn(
    area,
    'Webhook',
    async () => {
      send.disabled = true
      try {
        const r = await api('POST', 'integrations/send', { url: pageUrl() })
        showToast(l('Enviadas ', 'Sent ') + r.count)
      } catch (e) {
        showToast(e.message)
      } finally {
        send.disabled = false
      }
    },
    'ix-webhook',
  )
  send.disabled = true
  let timer
  async function check() {
    clearTimeout(timer)
    if (!area.open || !area.isConnected) return
    try {
      const data = await api('GET', 'integrations')
      label.textContent =
        'MCP ' +
        (data.mcp
          ? l('● activo recientemente', '● recently active')
          : l('○ sin actividad reciente', '○ no recent activity'))
      label.style.color = data.mcp ? '#88edbc' : ''
      output.value = wp
        ? apiUrl('mcp')
        : 'claude mcp add pautio -e PAUTIO_PROJECT=' +
          Number(data.project) +
          ' -- node packages/mcp/index.ts'
      send.textContent = !data.webhook
        ? l('Webhook sin configurar', 'Webhook not configured')
        : l('Enviar al webhook', 'Send to webhook') +
          (data.automatic ? ' · Auto' : '')
      send.disabled = !data.webhook || !open.length
    } catch {
      label.textContent = l('Estado no disponible', 'Status unavailable')
    }
    if (area.open && area.isConnected) timer = setTimeout(check, 12000)
  }
  area.ontoggle = check
}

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

/* Pautio Inspect generated */
function inspectContext(node){return {component:componentOf(node).slice(0,300)}}
const inspector=createInspector();
function renderBar() {
    bar.textContent = ''
    bar.classList.toggle('is-min', state.minimized)
    if (state.minimized) {
      bar.appendChild(
        el(
          'button',
          {
            class: 'bar-btn',
            title: t('Open %s', brand().name),
            onclick: function () {
              setMin(false)
            },
          },
          [logoEl(), el('span', { class: 'count', text: String(openCount()) })],
        ),
      )
      return
    }
    bar.appendChild(
      el('div', { class: 'brand hide-min', title: BOOT.round.name }, [
        logoEl(),
        el('span', { text: BOOT.round.name }),
      ]),
    )
    inspector.toolbar();
var cBtn = el('button', {
      class: 'bar-btn' + (state.mode === 'comment' ? ' is-on' : ''),
      onclick: function () {
        inspector.reset(); setMode(state.mode === 'comment' ? 'browse' : 'comment')
      },
    })
    cBtn.appendChild(el('span', { html: ICONS.pin }))
    cBtn.appendChild(
      document.createTextNode(
        state.mode === 'comment' ? t('Commenting') : t('Comment'),
      ),
    )
    cBtn.appendChild(el('kbd', { text: 'C' }))
    bar.appendChild(cBtn)
    var lBtn = el('button', {
      class: 'bar-btn' + (state.panel ? ' is-on' : ''),
      onclick: function () {
        togglePanel()
      },
    })
    lBtn.appendChild(el('span', { html: ICONS.list }))
    lBtn.appendChild(document.createTextNode(t('List')))
    lBtn.appendChild(el('span', { class: 'count', text: String(openCount()) }))
    bar.appendChild(lBtn)
    bar.appendChild(el('span', { class: 'bar-sep' }))
    bar.appendChild(
      el('button', {
        class: 'icon-btn',
        title: t('Minimize'),
        'aria-label': t('Minimize'),
        html: ICONS.min,
        onclick: function () {
          setMin(true)
        },
      }),
    )
  }

  function setMin(v) {
 inspector.shutdown();
    state.minimized = v
    try {
      sessionStorage.setItem('pau_min', v ? '1' : '0')
    } catch (e) {}
    if (v) {
      setMode('browse')
      state.panel = false
      panel.classList.remove('is-on')
      closeCard()
    }
    renderBar()
    renderPins()
  }

  /* ------------------------------------------------------------------ modo comentar */
  var hoverTarget = null

  // Muchos temas ponen pointer-events:none en titulares o capas decorativas; elementFromPoint no los ve.
  // Desde el elemento superior bajamos por sus descendientes hasta el más profundo que contiene el punto.
  function deepestAt(n, x, y, depth) {
    if (depth > 30) return n
    var kids = n.children
    for (var i = kids.length - 1; i >= 0; i--) {
      var k = kids[i]
      if (k === host || k.tagName === 'SCRIPT' || k.tagName === 'STYLE')
        continue
      var cs = getComputedStyle(k)
      if (
        cs.display === 'none' ||
        cs.visibility === 'hidden' ||
        cs.opacity === '0'
      )
        continue
      if (cs.display === 'contents') {
        var d = deepestAt(k, x, y, depth + 1)
        if (d !== k) return d
        continue
      }
      var r = k.getBoundingClientRect()
      if (
        r.width &&
        r.height &&
        x >= r.left &&
        x <= r.right &&
        y >= r.top &&
        y <= r.bottom
      )
        return deepestAt(k, x, y, depth + 1)
    }
    return n
  }

  function pickTarget(x, y) {
    var n = document.elementFromPoint(x, y)
    if (!n || n === host || n === document.documentElement) return null
    n = deepestAt(n, x, y, 0)
    if (
      !n ||
      n === document.body ||
      n === document.documentElement ||
      n.closest(excluded)
    )
      return null
    // Dentro de un botón o enlace, el cliente se refiere al control entero, no al icono o al span interior.
    var control =
      n.closest &&
      n.closest('a, button, [role="button"], label, summary, select')
    if (control && control !== document.body) n = control
    return n
  }
  var lastMove = 0
  function onMove(e) {
    if (state.card) return
    var now = Date.now()
    if (now - lastMove < 40) return
    lastMove = now
    var n = pickTarget(e.clientX, e.clientY)
    hoverTarget = n
    if (!n) {
      hoverBox.classList.remove('is-on')
      return
    }
    var r = n.getBoundingClientRect()
    hoverBox.style.left = r.left + 'px'
    hoverBox.style.top = r.top + 'px'
    hoverBox.style.width = r.width + 'px'
    hoverBox.style.height = r.height + 'px'
    var label = n.tagName.toLowerCase()
    var cl = componentOf(n)
    if (cl) label += ' · ' + cl
    hoverBox.firstChild.textContent = label
    hoverBox.classList.add('is-on')
  }
  function swallow(e) {
    if(inspector.allow(e))return;
    if (e.composedPath && e.composedPath().indexOf(host) > -1) return
    e.preventDefault()
    e.stopPropagation()
    if (e.stopImmediatePropagation) e.stopImmediatePropagation()
  }
  function onClick(e) {
    if(inspector.allow(e))return;
    if (e.composedPath && e.composedPath().indexOf(host) > -1) return
    swallow(e)
    if (state.card) {
      closeCard()
      return
    }
    var n = pickTarget(e.clientX, e.clientY)
    if (!n) return
    if(inspector.active())return inspector.edit(n,e.pageX,e.pageY);
openComposer(n, e.pageX, e.pageY)
  }
  function setMode(m) {
    state.mode = m
    var on = m === 'comment' || m === 'inspect'
    hint.classList.toggle('is-on', on && !state.card)
    if (on) {
      document.addEventListener('mousemove', onMove, true)
      document.addEventListener('click', onClick, true)
      ;[
        'mousedown',
        'mouseup',
        'pointerdown',
        'pointerup',
        'submit',
        'dblclick',
      ].forEach(function (t) {
        document.addEventListener(t, swallow, true)
      })
      document.documentElement.style.cursor = 'crosshair'
    } else {
      document.removeEventListener('mousemove', onMove, true)
      document.removeEventListener('click', onClick, true)
      ;[
        'mousedown',
        'mouseup',
        'pointerdown',
        'pointerup',
        'submit',
        'dblclick',
      ].forEach(function (t) {
        document.removeEventListener(t, swallow, true)
      })
      document.documentElement.style.cursor = ''
      hoverBox.classList.remove('is-on')
    }
    renderBar()
  }

  /* ------------------------------------------------------------------ tarjetas */
  function closeCard() {
    if (state.card) state.card.remove()
    state.card = null
    state.activeId = null
    hoverBox.classList.remove('is-on')
    hint.classList.toggle('is-on', state.mode === 'comment')
    renderPins()
  }

  function origin() {
    var r = host.getBoundingClientRect()
    return { x: r.left + window.scrollX, y: r.top + window.scrollY }
  }

  // viewTop: posición de scroll en la que se verá la tarjeta (por defecto, la actual).
  function placeCard(card, x, y, viewTop) {
    wrap.appendChild(card)
    var o = origin()
    var st = typeof viewTop === 'number' ? viewTop : window.scrollY
    var w = card.offsetWidth,
      h = card.offsetHeight
    // El pin ocupa de x-4 a x+26: la tarjeta se abre a su derecha (o a su izquierda si no cabe) sin taparlo.
    var left = x + 34,
      top = y - 20
    var vw = document.documentElement.clientWidth
    if (left + w > window.scrollX + vw - 12) left = x - w - 12
    if (left < window.scrollX + 12) left = window.scrollX + 12
    var maxTop = st + window.innerHeight - h - 90
    if (top > maxTop) top = Math.max(st + 12, maxTop)
    card.style.left = left - o.x + 'px'
    card.style.top = top - o.y + 'px'
  }

  function openComposer(node, px, py) {
    closeCard()
    var anchor = buildAnchor(node, px, py)
    var blk = componentOf(node).slice(0, 300)
    var ta = el('textarea', {
      class: 'input',
      placeholder: t('What would you change here?'),
      maxlength: '2000',
    })
    var hp = el('input', {
      class: 'hp',
      name: 'website',
      tabindex: '-1',
      autocomplete: 'off',
      'aria-hidden': 'true',
    })
    var err = el('div', { class: 'error' })
    var send = el('button', {
      class: 'btn btn-dark',
      html: t('Comment') + ' ' + ICONS.arrow,
    })
    var card = el('div', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('div', { class: 'card-title', text: t('New comment') }),
        el('button', {
          class: 'close',
          'aria-label': t('Close'),
          html: ICONS.x,
          onclick: closeCard,
        }),
      ]),
      el('div', { class: 'card-body' }, [
        el('div', {
          class: 'ctx',
          text:
            anchor.tag +
            (blk ? ' · ' + blk : '') +
            ' · ' +
            BP_LABEL[anchor.bp] +
            (anchor.text ? ' · “' + anchor.text.slice(0, 40) + '”' : ''),
        }),
        ta,
        hp,
        err,
      ]),
      el('div', { class: 'card-foot' }, [
        el('button', {
          class: 'btn btn-ghost',
          html: ICONS.undo + ' ' + t('Cancel'),
          onclick: closeCard,
        }),
        el('span', { class: 'spacer' }),
        send,
      ]),
    ])
    state.card = card
    hint.classList.remove('is-on')

    // Marcador provisional
    var tmp = el('div', { class: 'pin is-active', text: '+' })
    var o = origin()
    tmp.style.left = px - o.x + 'px'
    tmp.style.top = py - o.y + 'px'
    wrap.appendChild(tmp)
    var origRemove = card.remove.bind(card)
    card.remove = function () {
      tmp.remove()
      origRemove()
    }

    function submit() {
      if (send.disabled) return
      var body = ta.value.trim()
      if (!body) {
        err.textContent = t('Write something before sending.')
        return
      }
      send.disabled = true
      err.textContent = ''
      api('POST', 'threads', {
        url: pageUrl(),
        page_title: document.title.slice(0, 512),
        body: body,
        website: hp.value,
        anchor: anchor,
        breakpoint: anchor.bp,
        viewport: window.innerWidth + 'x' + window.innerHeight,
        component: blk,
      })
        .then(function (nt) {
          if (!findThread(nt.id)) state.threads.unshift(nt)
          closeCard()
          renderAll()
          openThread(nt.id)
          showToast(t('Comment #%d saved', nt.number))
        })
        .catch(function (e) {
          send.disabled = false
          err.textContent = e.message || t('Could not save.')
        })
    }
    send.addEventListener('click', submit)
    ta.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit()
      if (e.key === 'Escape') closeCard()
      e.stopPropagation()
    })
    placeCard(card, px, py)
    ta.focus({ preventScroll: true })
  }

  function findThread(id) {
    for (var i = 0; i < state.threads.length; i++)
      if (state.threads[i].id === id) return state.threads[i]
    return null
  }
  function replaceThread(t) {
    for (var i = 0; i < state.threads.length; i++)
      if (state.threads[i].id === t.id) {
        state.threads[i] = t
        return
      }
    state.threads.unshift(t)
  }

  function openThread(id, scroll) {
 inspector.reset();
    var th = findThread(id)
    if (!th) return
    closeCard()
    state.activeId = id
    var p = anchorPoint(th.anchor)

    var list = el('div', {})
    function updateMessages(next) {
      th = next
      list.replaceChildren(); inspector.detail(list,th);
      th.comments.forEach(function (c) {
        var meta = el('div', { class: 'msg-meta' }, [
          el('span', { class: 'msg-author', text: c.author || t('Anonymous') }),
        ])
        if (c.author_type === 'agent')
          meta.appendChild(el('span', { class: 'tag agent', text: t('AI') }))
        meta.appendChild(el('span', { text: '· ' + timeAgo(c.created_at) }))
        list.appendChild(
          el('div', { class: 'msg' }, [
            meta,
            el('div', { class: 'msg-body', text: c.body }),
          ]),
        )
      })
    }
    updateMessages(th)
    var ta = el('textarea', {
      class: 'input',
      placeholder: t('Reply…'),
      maxlength: '2000',
    })
    ta.style.minHeight = '60px'
    ta.style.marginTop = '8px'
    var err = el('div', { class: 'error' })
    var reply = el('button', {
      class: 'btn btn-dark',
      html: t('Reply') + ' ' + ICONS.arrow,
    })
    var resolved = th.status === 'resolved'
    var toggle = el('button', {
      class: 'btn btn-light',
      html: resolved
        ? ICONS.undo + ' ' + t('Reopen')
        : ICONS.check + ' ' + t('Resolve'),
    })

    var head = el('div', { class: 'card-head' }, [
      el('div', { class: 'card-title', text: t('Comment #%d', th.number) }),
      el('span', {
        class: 'tag ' + th.status,
        text: STATUS_LABEL[th.status] || th.status,
      }),
      el('button', {
        class: 'close',
        'aria-label': t('Close'),
        html: ICONS.x,
        onclick: closeCard,
      }),
    ])
    var body = el('div', { class: 'card-body' }, [
      el('div', {
        class: 'ctx',
        text:
          BP_LABEL[th.breakpoint] +
          (p
            ? p.approx
              ? ' · ' + t('approximate position')
              : ''
            : ' · ' + t('element not found in this view')),
      }),
      list,
      ta,
      err,
    ])
    var card = el('div', { class: 'card' + (p ? '' : ' is-fixed') }, [
      head,
      body,
      el('div', { class: 'card-foot' }, [
        toggle,
        el('span', { class: 'spacer' }),
        reply,
      ]),
    ])
    state.card = card
    card.refresh = function (next) {
      if (!next || next.id !== th.id || reply.disabled || toggle.disabled)
        return
      if (JSON.stringify(th) === JSON.stringify(next)) return
      var atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 10
      updateMessages(next)
      resolved = th.status === 'resolved'
      var badge = head.querySelector('.tag')
      badge.className = 'tag ' + th.status
      badge.textContent = STATUS_LABEL[th.status] || th.status
      toggle.innerHTML = resolved
        ? ICONS.undo + ' ' + t('Reopen')
        : ICONS.check + ' ' + t('Resolve')
      if (atBottom) body.scrollTop = body.scrollHeight
    }
    hint.classList.remove('is-on')

    reply.addEventListener('click', function () {
      var v = ta.value.trim()
      if (!v) return
      reply.disabled = true
      api('POST', 'threads/' + th.id + '/comments', { body: v })
        .then(function (nt) {
          replaceThread(nt)
          renderAll()
          openThread(nt.id)
        })
        .catch(function (e) {
          reply.disabled = false
          err.textContent = e.message
        })
    })
    toggle.addEventListener('click', function () {
      toggle.disabled = true
      api('POST', 'threads/' + th.id + '/status', {
        status: resolved ? 'open' : 'resolved',
      })
        .then(function (nt) {
          replaceThread(nt)
          if (nt.status === 'resolved' && !state.showResolved) {
            closeCard()
            renderAll()
            showToast(t('Comment #%d resolved', nt.number))
          } else {
            renderAll()
            openThread(nt.id)
          }
        })
        .catch(function (e) {
          toggle.disabled = false
          err.textContent = e.message
        })
    })
    ta.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') reply.click()
      if (e.key === 'Escape') closeCard()
      e.stopPropagation()
    })

    if (p) {
      var target
      if (scroll) {
        var maxScroll = Math.max(0, docSize().h - window.innerHeight)
        target = Math.min(
          maxScroll,
          Math.max(0, Math.round(p.y - window.innerHeight / 3)),
        )
        var calm =
          document.hidden ||
          (window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        window.scrollTo({ top: target, behavior: calm ? 'auto' : 'smooth' })
      }
      placeCard(card, p.x, p.y, target)
    } else {
      wrap.appendChild(card)
      card.style.left = '50%'
      card.style.top = '30%'
      card.style.transform = 'translateX(-50%)'
    }
    renderPins()
  }

  /* ------------------------------------------------------------------ pins */
  // Los pins se reutilizan entre renders (solo se mueven), así no parpadean al recolocarlos.
  var pinEls = {}
  function renderPins() {
    // Keep repeated proposals at the same anchor individually clickable.
    var stacks = new Map();
    if (state.minimized) {
      layer.textContent = ''
      pinEls = {}
      return
    }
    var o = origin()
    var seen = {}
    visibleThreads().forEach(function (t) {
      var p = anchorPoint(t.anchor)
      t._orphan = !p
      if (!p) return
      seen[t.id] = true
      var pin = pinEls[t.id]
      if (!pin) {
        pin = el('button', {
          onclick: function (e) {
            e.stopPropagation()
            var id = parseInt(this.getAttribute('data-id'), 10)
            if (state.activeId === id) closeCard()
            else openThread(id)
          },
        })
        pin.setAttribute('data-id', String(t.id))
        pinEls[t.id] = pin
        layer.appendChild(pin)
      }
      var cls = 'pin'
      if (t.status === 'resolved') cls += ' is-resolved'
      if (t.id === state.activeId) cls += ' is-active'
      if (pin.className !== cls) pin.className = cls
      var label = t.status === 'resolved' ? '✓' : String(t.number)
      if (pin.textContent !== label) pin.textContent = label
      pin.title = '#' + t.number
      var x = Math.round(p.x-o.x), y = Math.round(p.y-o.y);
      var key = x + ',' + y, index = stacks.get(key) || 0;
      stacks.set(key,index+1);
      var direction = p.x - scrollX > innerWidth/2 ? -1 : 1;
      var columns = Math.max(1,Math.floor(innerWidth/76));
      pin.style.left = (x + direction * (index % columns) * 36) + 'px'
      pin.style.top = (y + Math.floor(index / columns) * 36) + 'px'
    })
    Object.keys(pinEls).forEach(function (id) {
      if (!seen[id]) {
        pinEls[id].remove()
        delete pinEls[id]
      }
    })
  }

  /* ------------------------------------------------------------------ panel */
  function togglePanel(v) {
    if(v!==false && inspector.active()){inspector.reset();setMode('browse')}
    state.panel = typeof v === 'boolean' ? v : !state.panel
    panel.classList.toggle('is-on', state.panel)
    renderPanel()
    renderBar()
  }

  function chip(label, on, fn) {
    return el('button', {
      class: 'chip' + (on ? ' is-on' : ''),
      text: label,
      onclick: fn,
    })
  }

  function renderPanel() {
    if (!state.panel) return
    panel.textContent = ''
    var bp = breakpoint()
    var head = el('div', { class: 'panel-head' }, [
      el('div', { class: 'panel-title' }, [
        el('span', { text: t('Comments') }),
        el('button', {
          class: 'close',
          'aria-label': t('Close'),
          html: ICONS.x,
          onclick: function () {
            togglePanel(false)
          },
        }),
      ]),
      el('div', {
        class: 'panel-sub',
        text: BOOT.round.name + ' · ' + (BOOT.actor ? BOOT.actor.name : ''),
      }),
      el('div', { class: 'chips' }, [
        chip(
          t('Only %s', BP_LABEL[bp].toLowerCase()),
          !state.allSizes,
          function () {
            state.allSizes = !state.allSizes
            renderAll()
          },
        ),
        chip(t('Show resolved'), state.showResolved, function () {
          state.showResolved = !state.showResolved
          renderAll()
        }),
      ]),
    ])
    var list = el('div', { class: 'panel-list' })
    var items = visibleThreads()
    if (!items.length) {
      list.appendChild(
        el('div', { class: 'empty' }, [
          el('strong', { text: t('No comments here') }),
          el('span', {
            text: t(
              'Press "Comment" (or the C key) and click anywhere on the page.',
            ),
          }),
        ]),
      )
    }
    items.forEach(function (th) {
      var first = th.comments[0] ? th.comments[0].body : ''
      var meta = el('div', { class: 'meta' }, [
        el('span', { text: th.author }),
        el('span', { text: '· ' + timeAgo(th.created_at) }),
        el('span', { text: '· ' + BP_LABEL[th.breakpoint] }),
      ])
      if (th.comments.length > 1)
        meta.appendChild(
          el('span', {
            text:
              '· ' +
              (th.comments.length === 2
                ? t('%d reply', 1)
                : t('%d replies', th.comments.length - 1)),
          }),
        )
      if (th.status !== 'open')
        meta.appendChild(
          el('span', {
            class: 'tag ' + th.status,
            text: STATUS_LABEL[th.status],
          }),
        )
      if (th.global)
        meta.appendChild(el('span', { class: 'tag', text: t('Header/footer') }))
      if (th._orphan)
        meta.appendChild(el('span', { class: 'tag', text: t('Unplaced') }))
      list.appendChild(
        el(
          'button',
          {
            class: 'item' + (th.status === 'resolved' ? ' is-resolved' : ''),
            onclick: function () {
              openThread(th.id, true)
            },
          },
          [
            el('span', {
              class: 'num',
              text: th.status === 'resolved' ? '✓' : String(th.number),
            }),
            el('span', { class: 'txt' }, [
              el('span', { class: 'excerpt', text: first }),
              meta,
            ]),
          ],
        ),
      )
    })
    var foot = el('div', { class: 'panel-foot' })
    foot.appendChild(
      el('span', {
        text: state.otherPages
          ? t('%d open on other pages', state.otherPages)
          : t('Round: %d open here', openCount()),
      }),
    )
    foot.appendChild(el('span', { class: 'spacer' }))
    if (BOOT.admin)
      foot.appendChild(
        el('a', {
          href: BOOT.admin,
          target: '_blank',
          rel: 'noopener',
          text: t('Inbox →'),
        }),
      )
    else if (BOOT.actor && BOOT.actor.type === 'guest')
      foot.appendChild(
        el('button', {
          class: 'btn btn-ghost',
          text: t('Sign out'),
          onclick: function () {
            sessionStorage.removeItem(PAGE.key)
            location.reload()
          },
        }),
      )
    if (brand().badge)
      foot.appendChild(
        el('span', { class: 'badge', text: t('Powered by Pautio') }),
      )
    panel.appendChild(head)
    panel.appendChild(list)
    panel.appendChild(foot)
  }

  function renderAll() {
    renderPins()
    renderPanel()
    renderBar()
  }

  /* ------------------------------------------------------------------ carga */
  var loadId = 0
  function load() {
    var current = ++loadId
    var before = revision
    return api('GET', 'threads', null, { url: pageUrl() }).then(function (r) {
      if (current !== loadId || before !== revision || expired) return
      state.threads = r.threads || []
      if (state.card && state.card.refresh)
        state.card.refresh(findThread(state.activeId))
      state.otherPages = r.other_pages || 0
      renderAll()
    })
  }

  var rerender = (function () {
    var t
    return function () {
      clearTimeout(t)
      t = setTimeout(renderPins, 180)
    }
  })()
  var lastBp = breakpoint()

  function start() {
    document.head.appendChild(fontCss)
    document.body.appendChild(host)
    root.appendChild(
      el('link', {
        rel: 'stylesheet',
        href:
          PAGE.assets + 'widget.css?ver=' + encodeURIComponent(PAGE.ver || ''),
      }),
    )
    root.appendChild(wrap)
    renderBar()

    function loadPage() {
      load()
        .then(function () {
          var focus = new URL(location.href).searchParams.get('pau_focus')
          if (focus) {
            var t = findThread(parseInt(focus, 10))
            if (t) {
              if (t.status === 'resolved') state.showResolved = true
              if (t.breakpoint !== breakpoint()) state.allSizes = true
              setMin(false)
              setTimeout(function () {
                if (!expired && findThread(t.id)) openThread(t.id, true)
              }, 400)
            }
          }
        })
        .catch(function (e) {
          if (e.message !== 'Navigation') showToast(e.message)
        })
    }
    loadPage()
    var ro = window.ResizeObserver ? new ResizeObserver(rerender) : null
    if (ro) ro.observe(document.body)
    document.addEventListener('astro:before-swap', function () {
      generation++
      if (expired) return
      closeCard()
      setMode('browse')
      togglePanel(false)
      state.threads = []
      state.otherPages = 0
      renderAll()
      if (ro) ro.disconnect()
    })
    document.addEventListener('astro:page-load', function () {
      if (expired || host.isConnected) return
      document.head.appendChild(fontCss)
      document.body.appendChild(host)
      if (ro) ro.observe(document.body)
      loadPage()
    })
    window.addEventListener('resize', function () {
      var bp = breakpoint()
      if (bp !== lastBp) {
        lastBp = bp
        renderAll()
      } else rerender()
    })
    window.addEventListener('load', rerender)
    // Temas con animaciones ligadas al scroll mueven los elementos: recolocamos los pins en cada frame de scroll.
    var scrollQueued = false
    window.addEventListener(
      'scroll',
      function () {
        if (scrollQueued || !state.threads.length) return
        scrollQueued = true
        requestAnimationFrame(function () {
          scrollQueued = false
          renderPins()
        })
      },
      { passive: true },
    )
    // Contenido animado (carruseles, marquesinas, lazy load) también desplaza elementos sin resize ni scroll.
    setInterval(function () {
      if (!document.hidden && state.threads.length && !state.minimized)
        renderPins()
    }, 1500)
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refresh()
    })
    function refresh() {
      if (expired || document.hidden) return
      load().catch(function () {})
    }
    setInterval(refresh, 8000)

    document.addEventListener('keydown', function (e) {
      if (expired || !host.isConnected) return
      var t = e.target
      var typing =
        (t &&
          (t.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) ||
        (e.composedPath &&
          e.composedPath().indexOf(host) > -1 &&
          e.key !== 'Escape')
      if (e.key === 'Escape') {
        if (state.card) closeCard()
        else if (state.mode === 'comment') setMode('browse')
        return
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'c' || e.key === 'C') {
        if (state.minimized) setMin(false)
        inspector.reset(); setMode(state.mode === 'comment' ? 'browse' : 'comment')
      }
    })
  }

  function boot() {
    if (BOOT) return Promise.resolve(BOOT)
    return api('GET', 'boot').then(function (b) {
      BOOT = b
      return b
    })
  }

  function ready(fn) {
    if (document.readyState !== 'loading') fn()
    else document.addEventListener('DOMContentLoaded', fn)
  }

  ready(function () {
    boot()
      .then(start)
      .catch(function () {
        if (!expired) console.warn('Pautio: no se pudo abrir la revisión.')
      })
  })
})()
