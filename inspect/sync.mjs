import { readFileSync, writeFileSync } from 'node:fs'
for (const ext of ['js', 'css']) {
  const marker = '/* Pautio Inspect generated */'
  const code = (
    ext === 'js'
      ? [
          'canvas',
          'typography',
          'preferences',
          'delivery',
          'controls',
          'engine',
        ]
      : ['engine', 'fields', 'canvas', 'shell', 'preferences', 'controls']
  )
    .map((name) =>
      readFileSync(new URL(name + '.' + ext, import.meta.url), 'utf8'),
    )
    .join('\n')
  for (const path of [
    '../packages/widget/',
    '../wordpress/pautio/assets/',
  ]) {
    const file = new URL(path + 'widget.' + ext, import.meta.url)
    const old = readFileSync(file, 'utf8')
    const parts = old.split(marker)
    if (parts.length !== 3) throw Error('Missing markers')
    parts[1] = '\n' + code + '\n'
    if (process.argv.includes('--check')) {
      if (old !== parts.join(marker)) throw Error('Run node inspect/sync.mjs')
    } else writeFileSync(file, parts.join(marker))
  }
}
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8')
const css =
  ['engine', 'fields', 'canvas', 'shell', 'controls']
    .map((k) => read(k + '.css'))
    .join('\n') +
  `
:host{display:flex;flex-direction:column;height:100%;font:13px system-ui}
*{box-sizing:border-box}
.bar{display:flex;gap:4px;padding:4px}
.bar button{background:#282638;color:white;cursor:pointer;border:none;padding:7px;border-radius:6px}
.inspect,.inspect.ix-left{position:relative;inset:auto;width:100%;max-height:100%;flex:1;box-shadow:none}
[hidden]{display:none!important}
.notes{overflow:auto}
.past :is(.inspect-guide,.inspect-ruler,.inspect-corner){display:none}
`
const embed = read('embed.source')
  .replace('/*CSS*/', () => JSON.stringify(css) + ';')
  .replace('/*CORE*/', () =>
    ['canvas', 'typography', 'engine'].map((k) => read(k + '.js')).join('\n'),
  )
const file = new URL('../packages/astro/embed.mjs', import.meta.url)
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8') !== embed) throw Error('Rebuild embed')
} else writeFileSync(file, embed)
