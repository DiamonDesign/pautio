import { parse } from '@astrojs/compiler'
import { relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

// Only this small bootstrap runs on ordinary visits. The reviewer token never goes into a query string.
function bootstrap(server, lang) {
  const key = 'pautio:' + server
  const signature = /^#pautio=([A-Za-z0-9_-]{43})$/
  // Pasting an invitation into an already open tab may only fire hashchange.
  if (!window.__pauListening) {
    window.__pauListening = true
    const reopen = () => {
      if (signature.test(location.hash)) location.reload()
    }
    window.addEventListener('hashchange', reopen)
    document.addEventListener('astro:page-load', reopen)
  }
  const match = signature.exec(location.hash)
  if (match)
    history.replaceState(history.state, '', location.pathname + location.search)
  try {
    if (match) sessionStorage.setItem(key, match[1])
    if (!sessionStorage.getItem(key)) return
  } catch {
    return
  }
  if (window.__pauLoading) {
    if (match) location.reload()
    return
  }
  window.__pauLoading = true
  const assets = server + '/widget/'
  window.PAU_PAGE = { assets, rest: server + '/review/', key, ver: '0.7.0' }
  function script(file, after) {
    const el = document.createElement('script')
    el.src = assets + file
    el.crossOrigin = 'anonymous'
    if (after) el.onload = after
    document.head.appendChild(el)
  }
  const show = () => script('widget.js')
  if (lang === 'es') script('es.js', show)
  else show()
}
export function loader(server, lang = 'es') {
  const url = new URL(server)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.origin !== server.replace(/\/$/, '') ||
    !['es', 'en'].includes(lang)
  )
    throw Error('Pautio: revisa server o lang.')
  return (
    '(' +
    bootstrap.toString() +
    ')(' +
    JSON.stringify(url.origin) +
    ',' +
    JSON.stringify(lang) +
    ');'
  )
}

// Annotate the first HTML elements under each component, respecting manual overrides and slots.
export async function annotate(source, file) {
  const { ast } = await parse(source)
  const bytes = Buffer.from(source)
  const edits = []
  function visit(node) {
    if (
      node.type === 'element' &&
      ![
        'html',
        'head',
        'body',
        'slot',
        'script',
        'style',
        'title',
        'meta',
        'link',
        'base',
      ].includes(node.name)
    ) {
      if (node.attributes?.some((a) => a.name === 'data-pau-component')) return
      const i = node.position?.start?.offset
      const tag = '<' + node.name
      if (i !== undefined && bytes.toString('utf8', i, i + tag.length) === tag)
        edits.push(i + tag.length)
      return
    }
    if (node.name !== 'head') node.children?.forEach(visit)
  }
  visit(ast)
  const label = file.replace(/[^\w./[\]-]/g, '_')
  let result = bytes
  for (const i of edits.sort((a, b) => b - a)) {
    result = Buffer.concat([
      result.subarray(0, i),
      Buffer.from(' data-pau-component="' + label + '"'),
      result.subarray(i),
    ])
  }
  return result.toString()
}
/** @returns {import('astro').AstroIntegration} */
export default function pautio({
  server = 'http://127.0.0.1:4320',
  lang = 'es',
  components = false,
  enabled = true,
} = {}) {
  return {
    name: '@pautio/astro',
    hooks: {
      'astro:config:setup'({ injectScript, updateConfig, config, logger }) {
        if (!enabled) return
        // The hosted service still activates domains with the older package.
        if (new URL(server).origin === 'https://app.pautio.com')
          logger.warn(
            'app.pautio.com solo admite dominios ya activados con @pautio/astro 0.6.0 o anterior. Para proyectos nuevos usa tu propio servidor Pautio.',
          )
        injectScript('head-inline', loader(server, lang))
        if (!components) return
        const src = fileURLToPath(config.srcDir)
        updateConfig({
          vite: {
            plugins: [
              {
                name: 'pautio:component',
                enforce: 'pre',
                transform: {
                  order: 'pre',
                  async handler(code, id) {
                    if (!id.endsWith('.astro') || id.includes('?')) return
                    const file = relative(src, id).replaceAll('\\', '/')
                    if (file.startsWith('..') || isAbsolute(file)) return
                    return {
                      code: await annotate(code, 'src/' + file),
                      map: null,
                    }
                  },
                },
              },
            ],
          },
        })
      },
    },
  }
}
