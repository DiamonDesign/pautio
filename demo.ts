import express from 'express'
import { appFor } from './packages/server/app.ts'
import { Store, databasePath } from './packages/server/store.ts'
import { readFileSync } from 'node:fs'

const inspectDemo = process.argv.includes('--inspect')
const store = new Store(inspectDemo ? ':memory:' : databasePath(true))
if (store.projects().length === 0) {
  const project = store.createProject(
    'Estudio Norte',
    inspectDemo ? 'http://127.0.0.1:4421' : 'http://127.0.0.1:4321',
  )
  store.createProject(
    'Casa Lur',
    inspectDemo ? 'http://127.0.0.1:4422' : 'http://127.0.0.1:4322',
  )
  const round = store.rounds(project)[0].id
  const items = [
    ['Ane', 'Me gusta el nuevo color.', 'marca', 'b', 'Estudio Norte', 120],
    [
      'Iker',
      'Cambiemos el texto del enlace.',
      'enlace',
      'a',
      'Volver a inicio ↗',
      36,
    ],
    [
      'Ane',
      '¿Podemos hacer el título más corto?',
      'titulo',
      'h1',
      'Espacios para vivir.',
      12,
    ],
  ] as const
  for (const [name, body, selector, tag, text, minutes] of items) {
    const studio = selector === 'enlace'
    const thread = store.add(
      round,
      {
        url: studio ? '/estudio/' : '/',
        page_title: studio ? 'Estudio' : 'Inicio',
        body,
        component:
          selector === 'marca'
            ? 'src/pages/[...page].astro'
            : 'src/components/Hero.astro',
        anchor: {
          selector: '#' + selector,
          xpath: '',
          tag,
          text,
          rx: 0.6,
          ry: 0.35,
        },
        breakpoint: 'desktop',
        viewport: '1440x900',
      },
      { type: 'guest', name },
      new Date(Date.now() - minutes * 60000).toISOString(),
    )
    if (selector === 'marca')
      store.update(
        round,
        thread.id,
        { status: 'resolved' },
        { type: 'team', name: 'Equipo' },
      )
  }
}
if (inspectDemo)
  for (const project of store.projects()) store.enableInspect(project.id, true)
const ports = inspectDemo ? [4421, 4422] : [4321, 4322]
const panelPort = inspectDemo ? 4419 : 4319
const base = 'http://127.0.0.1:' + panelPort
for (const port of ports) {
  const app = express()
  if (inspectDemo) {
    app.get('/probar/', (_, res) =>
      res.type('html').send(readFileSync('docs/demo-inspect.html', 'utf8')),
    )
    app.get('/probar/embed.mjs', (_, res) =>
      res
        .type('text/javascript')
        .send(readFileSync('packages/astro/embed.mjs', 'utf8')),
    )
  }
  app.get(['/', '/estudio/'], (req, res) => {
    let html = readFileSync(
      'example/dist' + req.path + 'index.html',
      'utf8',
    ).replaceAll('http://127.0.0.1:4319', base)
    if (port === ports[1])
      html = html
        .replaceAll('Estudio Norte', 'Casa Lur')
        .replaceAll('Espacios para vivir.', 'Una casa junto al mar.')
        .replaceAll('Arquitectura · Bilbao', 'Interiorismo · Getaria')
        .replaceAll('#e6e5dc', '#f4dac9')
    res.type('html').send(html)
  })
  app.use(express.static('example/dist'))
  app.listen(port, '127.0.0.1')
}
appFor(store, base, true).listen(panelPort, '127.0.0.1', () =>
  console.log('Pautio · DEMO LOCAL · ' + base),
)
