export function mountInspect(target,options={}){
  const find=v=>typeof v==='string'?document.querySelector(v):v
  const mount=find(target),scope=find(options.scope)
  if(!(mount instanceof HTMLElement)||!(scope instanceof Element)||scope.contains(mount)||mount.contains(scope))throw Error('Use separate mount and scope elements')
  if(document.querySelector('#pau-root'))return ()=>{}
  const host=document.createElement('div')
  mount.append(host)
  const root=host.attachShadow({mode:'open'}), PAGE={sandbox:true,theme:options.theme,scope,tools:['draw','rulers'].filter(k=>options.tools?.includes(k))}
  const BOOT={actor:{canInspect:true},round:{id:'demo'}},D={},t=s=>s
  const state={threads:[]},controller=new AbortController(),signal=controller.signal
  function part(tag,cls){const n=document.createElement(tag);n.className=cls;root.append(n);return n}
  part('style','').textContent=".inspect,\n.ix-detail {\n  font:\n    13px/1.45 'Pau Ubuntu',\n    system-ui,\n    sans-serif;\n  color: #201f2b;\n  background: white;\n  padding: 14px;\n  border: 1px solid #d5d4de;\n  border-radius: 16px;\n  pointer-events: auto;\n}\n.inspect {\n  position: fixed;\n  z-index: 2147483645;\n  right: 14px;\n  top: 14px;\n  width: min(340px, 94vw);\n  max-height: calc(100dvh - 100px);\n  overflow: auto;\n  overscroll-behavior: contain;\n  box-shadow: 0 12px 44px #201f2b30;\n}\n.inspect.ix-left {\n  left: 14px;\n  right: auto;\n}\n.ix-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 4px;\n  padding: 3px 0;\n}\n.ix-row span {\n  flex: 1;\n}\n.ix-row.ix-changed {\n  color: #6034b6;\n  background: #f2efff;\n}\n.inspect :is(input, textarea, select, button),\n.ix-detail button {\n  font: inherit;\n  background: #f1f2f6;\n  border: 1px solid transparent;\n  color: inherit;\n  padding: 5px;\n  border-radius: 7px;\n  min-height: 28px;\n  max-width: 100%;\n}\n.inspect :is(input, select, textarea):focus,\n.inspect button:hover,\n.ix-detail button:hover {\n  border-color: #8467ff;\n}\n.inspect input {\n  width: 74px;\n}\n.ix-row select {\n  width: 95px;\n}\n.inspect textarea {\n  display: block;\n  width: 100%;\n  margin: 8px 0;\n}\n.inspect button.ix-save {\n  width: 100%;\n  color: white;\n  background: #211e30;\n  font-weight: 600;\n  padding: 10px;\n}\n.inspect button:disabled {\n  opacity: 0.45;\n}\n.ix-mark {\n  position: fixed;\n  z-index: 2147483643;\n  pointer-events: none;\n  outline: 2px solid #8050ff;\n  outline-offset: 1px;\n}\n.ix-warning {\n  color: #b43032;\n}\n.ix-detail {\n  margin: 8px 0;\n  overflow-wrap: anywhere;\n}\n.ix-detail button {\n  margin: 6px 6px 0 0;\n}\n.bar:has([data-inspect]) {\n  max-width: 96vw;\n  overflow: auto;\n}\n.ix-group {\n  font-weight: 600;\n  letter-spacing: 0.06em;\n  text-transform: uppercase;\n  font-size: 10px;\n  color: #68677a;\n  margin-top: 8px;\n  padding: 4px 0;\n  border-top: 1px solid #eeedf4;\n}\n.inspect .ix-row {\n  padding: 2px 0;\n}\n.inspect .ix-row > span {\n  font-size: 12px;\n}\n.inspect .ix-row input[type='number'] {\n  font-variant-numeric: tabular-nums;\n  text-align: right;\n}\n.inspect button:focus-visible {\n  outline: 2px solid #6742d2;\n}\n.inspect > .ix-row:first-child {\n  position: sticky;\n  top: -14px;\n  background: white;\n  padding: 6px 0;\n  z-index: 1;\n}\n.inspect textarea {\n  min-height: 48px;\n}\n\n.ix-section {\n  border-top: 1px solid #e8e8ed;\n  padding: 8px 0;\n}\n.ix-section summary {\n  cursor: pointer;\n  font-weight: 650;\n  font-size: 12px;\n  letter-spacing: 0.02em;\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.ix-section summary:before {\n  content: '▸';\n  color: #81818d;\n}\n.ix-section[open] summary:before {\n  content: '▾';\n}\n.ix-section-reset {\n  margin-left: auto;\n  border: 0;\n  background: transparent;\n  color: #777;\n  cursor: pointer;\n}\n.ix-section-content {\n  display: grid;\n  gap: 5px;\n  padding: 8px 0;\n}\n.ix-field {\n  display: grid !important;\n  grid-template-columns: minmax(90px, 1fr) minmax(55px, 1fr) minmax(45px, 0.8fr);\n  align-items: center;\n  gap: 5px;\n}\n.ix-field span {\n  font-size: 11px;\n  color: #686875;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.ix-field input,\n.ix-field select {\n  min-width: 0;\n  border: 1px solid #e7e7ec;\n  border-radius: 6px;\n  background: #f8f8fa;\n  padding: 5px;\n  font-size: 11px;\n}\n.ix-field input:focus,\n.ix-field select:focus {\n  outline: 2px solid #8a79ff;\n}\n.ix-field.ix-changed input {\n  border-color: #806cff;\n  background: #f3f0ff;\n}\n.ix-box-model {\n  padding: 10px;\n  border: 1px solid #eadfcf;\n  border-radius: 8px;\n  background: #fcf8f1;\n}\n.ix-field {\n  grid-template-columns: minmax(75px, 1fr) minmax(48px, 1fr) auto minmax(\n      45px,\n      0.8fr\n    );\n}\n.ix-provenance {\n  grid-column: 2/-1;\n  color: #8a8298;\n  font-size: 10px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.ix-unit {\n  max-width: 54px;\n}\n.ix-model-margin,\n.ix-model-padding {\n  position: relative;\n  text-align: center;\n  border: 1px solid #e8c99f;\n  background: #fbefdf;\n  padding: 18px 30px;\n  border-radius: 5px;\n  font-size: 9px;\n  color: #97734b;\n}\n.ix-model-padding {\n  background: #e8f4e3;\n  border-color: #b9d8ae;\n  color: #66845c;\n}\n.ix-model-content {\n  background: #e4ecfc;\n  border: 1px solid #bfd0f2;\n  padding: 10px;\n  color: #536b99;\n}\n.ix-model-value {\n  position: absolute;\n  background: transparent;\n  border: 0;\n  color: inherit;\n  font-size: 10px;\n  cursor: pointer;\n}\n.ix-model-value.ix-top {\n  top: 0;\n  left: 45%;\n}\n.ix-model-value.ix-bottom {\n  bottom: 0;\n  left: 45%;\n}\n.ix-model-value.ix-left {\n  left: 0;\n  top: 45%;\n}\n.ix-model-value.ix-right {\n  right: 0;\n  top: 45%;\n}\n.ix-align-grid {\n  display: grid;\n  grid-template-columns: repeat(3, 24px);\n  gap: 2px;\n}\n.ix-align-grid button {\n  border: 1px solid #e2e2ea;\n  background: #fafafa;\n  border-radius: 4px;\n  cursor: pointer;\n}\n.ix-swatches {\n  grid-column: 2/-1;\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n}\n.ix-swatch {\n  width: 17px;\n  height: 17px;\n  border: 1px solid #ccc;\n  border-radius: 4px;\n  cursor: pointer;\n}\n.ix-node-context {\n  padding: 6px;\n  overflow-wrap: anywhere;\n  font-size: 11px;\n}\n.ix-node-context summary {\n  cursor: pointer;\n}\n.ix-border-sides {\n  display: flex;\n  gap: 4px;\n  padding: 4px;\n}\n.ix-border-sides button[aria-pressed='true'] {\n  outline: 2px solid currentColor;\n}\n.ix-swatches-toggle {\n  grid-column: 2/-1;\n  justify-self: start;\n}\n.inspect .ix-swatch {\n  background: var(--ix-swatch-color);\n  font-size: 0;\n}\n.ix-swatches-list {\n  flex-direction: column;\n}\n.ix-swatches-list .ix-swatch {\n  width: auto;\n  height: auto;\n  min-height: 24px;\n  padding: 4px 8px 4px 30px;\n  text-align: left;\n  font-size: 11px;\n  background: linear-gradient(\n    90deg,\n    var(--ix-swatch-color) 22px,\n    transparent 22px\n  );\n}\n.inspect .ix-provenance[data-kind='declared'] {\n  color: #206247;\n}\n.inspect .ix-provenance[data-kind='match'] {\n  color: #5245a8;\n}\n.inspect .ix-provenance[data-kind='rogue'] {\n  color: #855a2e;\n}\n.inspect.ix-dark .ix-provenance[data-kind='declared'] {\n  color: #9ae2bf;\n}\n.inspect.ix-dark .ix-provenance[data-kind='match'] {\n  color: #c8b9ff;\n}\n.inspect.ix-dark .ix-provenance[data-kind='rogue'] {\n  color: #f0c897;\n}\n\n.inspect-canvas {\n  position: fixed;\n  inset: 0;\n  pointer-events: none;\n  z-index: 2147483644;\n}\n.inspect-ruler {\n  position: fixed;\n  pointer-events: auto;\n  background-color: #20232a;\n  background-image: repeating-linear-gradient(\n    90deg,\n    #a4a8b2 0 1px,\n    transparent 1px 10px\n  );\n  opacity: 0.9;\n}\n.inspect-ruler-x {\n  top: 0;\n  left: 16px;\n  right: 0;\n  height: 16px;\n}\n.inspect-ruler-y {\n  top: 16px;\n  left: 0;\n  bottom: 0;\n  width: 16px;\n  background-image: repeating-linear-gradient(\n    0deg,\n    #a4a8b2 0 1px,\n    transparent 1px 10px\n  );\n}\n.inspect-guide {\n  position: fixed;\n  pointer-events: auto;\n  background: #00c8ff;\n}\n.inspect-guide-x {\n  top: 0;\n  bottom: 0;\n  width: 2px;\n  cursor: ew-resize;\n}\n.inspect-guide-y {\n  left: 0;\n  right: 0;\n  height: 2px;\n  cursor: ns-resize;\n}\n.inspect-canvas-handle {\n  position: fixed;\n  pointer-events: auto;\n  transform: translate(-50%, -50%);\n  border: 1px solid white;\n  border-radius: 4px;\n  background: #6658ed;\n  color: white;\n  font: 11px sans-serif;\n  min-width: 20px;\n  height: 20px;\n  cursor: ew-resize;\n}\n.inspect-docked {\n  position: fixed !important;\n  right: 0 !important;\n  top: 0 !important;\n  bottom: 0 !important;\n  max-height: 100vh !important;\n  resize: horizontal;\n  overflow: auto;\n}\n@media (max-width: 600px) {\n  .inspect-docked {\n    top: auto !important;\n    left: 0 !important;\n    width: 100% !important;\n    max-height: 55vh !important;\n    resize: vertical;\n  }\n}\n.inspect-canvas-band {\n  position: fixed;\n  pointer-events: auto;\n  opacity: 0.35;\n}\n.inspect-margin-band {\n  background: #f5a244;\n}\n.inspect-padding-band {\n  background: #63c98a;\n}\n.inspect-canvas-band:hover {\n  opacity: 0.7;\n}\n.inspect-ruler-label {\n  position: absolute;\n  color: white;\n  font: 9px sans-serif;\n  pointer-events: none;\n}\n.inspect-docked {\n  direction: rtl;\n}\n.inspect-docked > * {\n  direction: ltr;\n}\n.ix-splitter {\n  position: fixed;\n  top: 0;\n  bottom: 0;\n  width: 10px;\n  pointer-events: auto;\n  cursor: ew-resize;\n  touch-action: none;\n  z-index: 2147483647;\n}\n.ix-splitter:hover,\n.ix-splitter:focus-visible {\n  background: #7854f280;\n}\n.ix-splitter[hidden] {\n  display: none;\n}\n@media (min-width: 601px) {\n  .inspect.inspect-docked {\n    resize: none;\n    max-width: 72vw;\n  }\n}\n\n.inspect {\n  width: min(390px, 95vw);\n  padding: 12px 16px;\n  scroll-padding: 54px 0;\n}\n.inspect .ix-row select {\n  max-width: 100%;\n  width: 100%;\n  min-width: 0;\n}\n.inspect .ix-row input {\n  width: 100%;\n  min-width: 0;\n}\n.ix-field > span {\n  overflow-wrap: anywhere;\n}\n.inspect .ix-auto {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin: 9px 0;\n}\n.inspect .ix-auto input {\n  width: 16px;\n  min-height: 16px;\n  accent-color: #6246db;\n}\n.inspect .ix-status {\n  display: block;\n  color: #218657;\n}\n.inspect.ix-dark,\n.bar.ix-dark,\n.inspect.ix-dark > .ix-row:first-child {\n  color: #f3f1ff;\n  background: #201e29;\n  color-scheme: dark;\n}\n.inspect.ix-dark :is(input, textarea, select, button):not(.ix-swatch),\n.inspect.ix-dark .ix-field.ix-changed,\n.inspect.ix-dark .ix-align-grid {\n  background: #393648;\n  color: #fff;\n}\n.ix-dark .ix-field > span,\n.ix-dark .ix-provenance {\n  color: #ccc8df;\n}\n.ix-dark .ix-section {\n  border-color: #464159;\n}\n.ix-dark .ix-model-margin {\n  color: #17131e;\n}\n.ix-dark .ix-save,\n.ix-dark .bar-btn.is-on {\n  color: #1b1721 !important;\n  background: #ffda69 !important;\n}\n.inspect-docked {\n  left: auto !important;\n}\n.inspect .ix-section summary {\n  padding: 3px 0;\n}\n.inspect .ix-row > button {\n  min-width: 26px;\n}\n.bar:has([data-inspect]) {\n  scrollbar-width: thin;\n}\n.inspect {\n  z-index: 2147483646;\n}\n.inspect-ruler {\n  z-index: 5;\n}\n.inspect-guide {\n  z-index: 4;\n}\n.inspect-canvas-handle {\n  z-index: 2;\n  display: grid;\n  place-items: center;\n}\n.inspect .ix-field {\n  grid-template-columns: minmax(97px, 1.3fr) minmax(52px, 1fr) 54px minmax(\n      62px,\n      1fr\n    );\n}\n.inspect .ix-preset {\n  grid-column: 3/5;\n}\n.inspect .ix-field:has(input[type='text']) input {\n  grid-column: 2/3;\n}\n.inspect .ix-field:has(input[type='color']) .ix-token {\n  grid-column: 3/5;\n}\n.inspect .ix-swatch {\n  min-height: 17px;\n}\n.inspect .ix-model-value {\n  padding: 1px;\n  min-height: 16px;\n  background: transparent;\n}\n.inspect .ix-align-grid {\n  width: 88px;\n  padding: 4px;\n  margin: auto;\n  background: #edeef5;\n  border-radius: 8px;\n}\n.inspect .ix-align-grid button:hover {\n  background: #ffda69;\n}\n.inspect-corner {\n  position: fixed;\n  left: 0;\n  top: 0;\n  width: 16px;\n  height: 16px;\n  background: #7766ff;\n  pointer-events: auto;\n  z-index: 6;\n}\n.ix-settings {\n  position: fixed;\n  bottom: 84px;\n  right: 18px;\n  width: min(290px, 90vw);\n  border-radius: 16px;\n  background: #201e29;\n  color: #fff;\n  box-shadow: 0 10px 40px #1113;\n  padding: 18px;\n  font: 14px/1.5 system-ui;\n  pointer-events: auto;\n  z-index: 2147483647;\n}\n.ix-settings button:first-of-type {\n  float: right;\n}\n.ix-settings button:not(:first-of-type) {\n  display: block;\n  width: 100%;\n  text-align: left;\n  padding: 9px 0;\n  border-top: 1px solid #ffffff24;\n}\n.ix-settings button:hover {\n  color: #ffda69;\n}\n.ix-settings button:disabled {\n  opacity: 0.5;\n}\n.inspect .ix-quick {\n  margin-left: auto;\n  background: #ffda69;\n  color: #171421;\n  font-weight: 600;\n}\n.inspect > .ix-row:first-child {\n  cursor: grab;\n}\n\n.ix-custom-control,\n.ix-custom-tab {\n  padding: 10px;\n  border-top: 1px solid #ddd;\n}\n.ix-custom-control h4,\n.ix-custom-tab h4 {\n  margin: 0 0 8px;\n}\n.ix-custom-group {\n  border: 1px solid #ddd;\n  padding: 6px;\n  margin: 6px 0;\n}\n.ix-custom-field {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  justify-content: space-between;\n  margin: 4px 0;\n}\n.ix-custom-field input,\n.ix-custom-field select {\n  min-width: 0;\n  max-width: 60%;\n}\n.ix-tab-navigation {\n  display: flex;\n  gap: 4px;\n  flex-wrap: wrap;\n}\n.ix-tab-navigation button[aria-pressed='true'] {\n  background: #ffda69;\n  color: #171421;\n}\n.ix-custom-tab[hidden] {\n  display: none;\n}\n\n:host{display:flex;flex-direction:column;height:100%;font:13px system-ui}\n*{box-sizing:border-box}\n.bar{display:flex;gap:4px;padding:4px}\n.bar button{background:#282638;color:white;cursor:pointer;border:none;padding:7px;border-radius:6px}\n.inspect,.inspect.ix-left{position:relative;inset:auto;width:100%;max-height:100%;flex:1;box-shadow:none}\n[hidden]{display:none!important}\n.notes{overflow:auto}\n.past :is(.inspect-guide,.inspect-ruler,.inspect-corner){display:none}\n"; 
  const bar=part('nav','bar'),hint=part('small','hint'),layer=part('div','notes')
  const pageUrl=()=>location.pathname,breakpoint=()=>innerWidth<720?'mobile':'desktop'
  const elText=n=>n.textContent.trim().slice(0,120),inspectContext=()=>({})
  function buildAnchor(n){
    const path=[]
    for(let el=n;el&&el.parentElement;el=el.parentElement)path.unshift(':nth-child('+([...el.parentElement.children].indexOf(el)+1)+')')
    return {selector:'html>'+path.join('>'),text:elText(n),tag:n.localName,bp:breakpoint()}
  }
  function showToast(message){hint.textContent=message}
  function replaceThread(th){state.threads=[th,...state.threads.filter(t=>t.id!==th.id)]}
  async function api(method,path,body){
    if(method!=='POST'||path!=='threads')throw Error('Local demo')
    const previous=body.design_change&&state.threads.find(t=>t.design_change?.draftId===body.design_change.draftId)
    const id=previous?.id||state.threads.length+1
    return {...structuredClone(body),id,number:id,status:'open',comments:[{body:body.body}]}
  }
  function renderAll(){
    layer.replaceChildren()
    for(const th of state.threads){const note=document.createElement('article');note.textContent=th.comments[0].body;layer.append(note);inspector.detail(note,th)}
  }
  const closeCard=()=>{},togglePanel=()=>{},openThread=()=>{},setMode=()=>{}
  function renderBar(){bar.replaceChildren();inspector.toolbar()}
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

  const inspector=createInspector()
  renderBar()
  function pick(n,x,y){
    if(!scope.contains(n))return
    if(!inspector.active()||root.querySelector('.inspect:not([hidden])'))inspector.reset()
    inspector.edit(n,x,y)
  }
  scope.addEventListener('click',e=>{
    if(e.altKey)return
    e.preventDefault();e.stopPropagation()
    pick(e.target,e.pageX,e.pageY)
  },{capture:true,signal})
  document.addEventListener('keydown',e=>{
    if(!e.shiftKey||e.altKey||e.metaKey||e.ctrlKey||e.repeat||e.composedPath()[0].closest?.('input,textarea,select,[contenteditable]'))return
    const tool=({KeyP:'draw',KeyR:'rulers'})[e.code]
    if(tool&&PAGE.tools.includes(tool))bar.querySelector('[data-inspect="'+tool+'"]')?.click()
  },{signal})
  const initial=options.select?scope.querySelector(options.select):scope
  if(initial)pick(initial,0,0)
  const until=find(options.rulersUntil)
  function scroll(){root.querySelector('.inspect-canvas')?.classList.toggle('past',until?until.getBoundingClientRect().top<0:scope.getBoundingClientRect().bottom<0)}
  window.addEventListener('scroll',scroll,{signal});scroll()
  function stop(){
    if(signal.aborted)return
    controller.abort();observer.disconnect();inspector.destroy();host.remove()
  }
  const observer=new MutationObserver(()=>{if(!host.isConnected||document.querySelector('#pau-root'))stop()})
  observer.observe(document.documentElement,{childList:true,subtree:true})
  return stop
}
