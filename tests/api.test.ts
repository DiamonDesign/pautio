import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Store, token, origin, path, input } from '../packages/server/store.ts'
import { appFor } from '../packages/server/app.ts'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { annotate } from '@pautio/astro'
const a = 'https://a.example',
  b = 'https://b.example'
const item = {
  body: 'Texto',
  url: '/',
  page_title: 'Inicio',
  component: 'src/components/Hero.astro',
  breakpoint: 'desktop',
  viewport: '1280x720',
  anchor: {
    tag: 'h1',
    text: 'Hola',
    rx: 0.1,
    ry: 0.7,
    xpath: '',
    selector: '#titulo',
  },
}
const actor = { type: 'guest' as const, name: 'Ane' }
function seed(db: Store) {
  db.createProject('A', a)
  db.createProject('B', b)
  db.add(1, item, actor)
  db.add(2, item, actor)
}
test('API privada, origen y separación por proyecto y ronda', async (t) => {
  const db = new Store(':memory:')
  seed(db)
  const base = 'http://127.0.0.1:14325'
  const server = appFor(db, base).listen(14325, '127.0.0.1')
  t.after(() => {
    server.close()
    db.db.close()
  })
  const call = (url: string, from: string, key: string, body?: object) =>
    fetch(base + url, {
      method: body ? 'POST' : 'GET',
      headers: {
        Origin: from,
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  const g = db.invite(1, 'Ane', 10)
  assert.equal((await call('/admin/data', base, g.secret)).status, 401)
  const username = 'studio',
    password = token()
  assert.equal(
    (await call('/admin/login', a, '', { username, setup: true, password }))
      .status,
    403,
  )
  const signed = await call('/admin/login', base, '', {
    username,
    setup: true,
    password,
  })
  assert.equal(signed.status, 200)
  const { key } = await signed.json()
  assert.equal(
    (
      await call('/admin/login', base, '', {
        username,
        setup: false,
        password: token(),
      })
    ).status,
    401,
  )
  assert.equal(
    (
      await call('/admin/login', base, '', {
        username,
        setup: true,
        password: token(),
      })
    ).status,
    401,
  )
  assert.equal((await call('/admin/data', base, key)).status, 200)
  const detail = db.add(1, { ...item, url: '/?ficha=2&lang=es' }, actor)
  const view = await call('/admin/view', base, key, { round: 1, id: detail.id })
  assert.equal(view.status, 200)
  const link = new URL((await view.json()).url)
  assert.equal(link.origin, a)
  assert.equal(link.search, '?ficha=2&lang=es&pau_focus=' + detail.id)
  assert.match(link.hash, /^#pautio=[A-Za-z0-9_-]{43}$/)
  await call('/admin/logout', base, key, {})
  assert.equal((await call('/admin/data', base, key)).status, 401)
  assert.equal((await call('/review/boot', a, token())).status, 401)
  assert.equal((await call('/review/boot', b, g.secret)).status, 401)
  assert.equal(
    (await call('/review/boot', 'https://other.example', g.secret)).status,
    403,
  )
  const r = await call('/review/threads?url=/', a, g.secret)
  assert.equal(r.headers.get('access-control-allow-origin'), a)
  assert.equal((await r.json()).threads.length, 1)
  for (const action of ['comments', 'status']) {
    assert.equal(
      (
        await call('/review/threads/2/' + action, a, g.secret, {
          body: 'test',
          status: 'resolved',
        })
      ).status,
      404,
    )
  }
  assert.equal(
    (
      await call('/review/threads/1/comments', a, g.secret, {
        body: 'También',
        author: 'Admin',
      })
    ).status,
    200,
  )
  assert.equal(db.thread(1, 1).comments[1].author, 'Ane')
  assert.equal(
    (
      await call('/review/threads/1/status', a, g.secret, {
        status: 'resolved',
      })
    ).status,
    200,
  )
  assert.equal(db.thread(1, 1).status, 'resolved')
  assert.equal(db.thread(2, 2).status, 'open')
  db.revoke(g.id)
  assert.equal((await call('/review/boot', a, g.secret)).status, 401)
  const expired = db.invite(1, 'Ane', -1)
  assert.equal((await call('/review/boot', a, expired.secret)).status, 401)
  const next = db.invite(1, 'Ane', 10)
  assert.throws(() => db.newRound(1, 'No'))
  db.close(1)
  db.newRound(1, 'Siguiente')
  assert.equal(
    (await call('/review/threads', a, next.secret, item)).status,
    401,
  )
  assert.throws(() => db.update(1, 1, { body: 'No' }, actor))
  assert.equal(db.thread(1, 1).comments.length, 2)
})
test('Evita destinos externos y descarta campos ajenos al formulario', () => {
  for (const bad of [
    '//[',
    '//example.org',
    '/a/..//external',
    '/\\example.org',
    'https://example.org',
    '/perfil?clave=algo',
    '/?token=secreto',
    '/?ficha=2&pau_focus=3',
    '/?ficha=2#texto',
    '/?ficha=2&email=test',
  ])
    assert.equal(path.safeParse(bad).success, false)
  for (const bad of [
    'no es una url',
    'javascript:alert(1)',
    'http://example.org',
    'https://example.org/path',
    'https://user:pw@example.org',
  ])
    assert.equal(origin.safeParse(bad).success, false)
  assert.deepEqual(
    input.parse({ ...item, env: {}, html: 'html', status: 'resolved' }),
    item,
  )
})
test('Marcado Astro con caracteres multibyte y opciones manuales', async () => {
  const code =
    '---\n// título á 🪴\n---\n<h1>Hola</h1><p data-pau-component="MiTexto">Hola</p>'
  const marked = await annotate(code, 'src/components/Hero.astro')
  assert.equal(
    marked,
    code.replace('<h1>', '<h1 data-pau-component="src/components/Hero.astro">'),
  )
})
test('Persistencia y comunicación MCP por stdio con cliente SDK', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pau-db-'))
  const file = join(dir, 'test.sqlite')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = new Store(file)
  seed(db)
  db.enableInspect(1, true)
  const proposal = db.add(
    1,
    {
      ...item,
      design_change: {
        version: 1,
        scope: 'all',
        changes: [{ property: 'font-size', before: '24px', after: '36px' }],
      },
    },
    { ...actor, canInspect: true },
  )
  db.db.close()
  for (const write of [false, true]) {
    const client = new Client({ name: 'prueba', version: '1' })
    try {
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: ['packages/mcp/index.ts'],
          env: {
            PAUTIO_PROJECT: '1',
            PAUTIO_WRITE: write ? '1' : '0',
            PAUTIO_DB: file,
          },
        }),
      )
      const names = (await client.listTools()).tools.map((t) => t.name)
      assert.equal(names.length, write ? 5 : 3)
      const call = (name: string, args: Record<string, unknown>) =>
        client.callTool({ name, arguments: args })
      assert.equal(
        JSON.stringify(await call('rondas', {})).includes('project'),
        true,
      )
      assert.equal((await call('comentarios', { round: 2 })).isError, true)
      assert.equal((await call('hilo', { round: 1, id: 2 })).isError, true)
      assert.match(
        JSON.stringify(await call('comentarios', { round: 1 })),
        /Hero.astro/,
      )
      assert.match(
        JSON.stringify(await call('comentarios', { round: 1 })),
        /36px/,
      )
      assert.match(
        JSON.stringify(await call('hilo', { round: 1, id: proposal.id })),
        /36px/,
      )
      if (write) {
        assert.equal(
          (await call('estado', { round: 2, id: 2, status: 'resolved' }))
            .isError,
          true,
        )
        await call('responder', {
          round: 1,
          id: 1,
          body: 'Respuesta de prueba',
        })
        await call('estado', { round: 1, id: 1, status: 'resolved' })
      }
    } finally {
      await client.close()
    }
  }
  const reopened = new Store(file)
  assert.equal(reopened.thread(1, 1).status, 'resolved')
  assert.equal(reopened.thread(1, 1).comments[1].author_type, 'agent')
  assert.equal(reopened.thread(2, 2).status, 'open')
  reopened.db.close()
})

test('Inspect: habilitación, validación, reintentos, revocación y migración repetible', () => {
  const db = new Store(':memory:')
  seed(db)
  db.migrateDesign()
  const invite = () => db.invite(1, 'Equipo · vista previa', 15, true)
  assert.equal(db.guest(invite().secret, a).inspect, 0)
  db.enableInspect(1, true)
  const link = invite()
  assert.equal(db.guest(link.secret, a).inspect, 1)
  assert.equal(
    db.guest(db.invite(1, 'Equipo · vista previa', 15).secret, a).inspect,
    0,
  )
  const change = { property: 'font-size', before: '18px', after: '24px' }
  const payload = {
    ...item,
    request_id: crypto.randomUUID(),
    design_change: { version: 1, scope: 'all', changes: [change] },
  }
  const editor = { ...actor, canInspect: true }
  assert.throws(() => db.add(1, payload, actor))
  for (const changes of [
    [],
    [change, change],
    [{ ...change, property: 'position' }],
    [{ ...change, after: 'url(a)' }],
    [{ ...change, after: '-10px' }],
  ]) {
    assert.throws(() =>
      db.add(
        1,
        { ...payload, design_change: { ...payload.design_change, changes } },
        editor,
      ),
    )
  }
  const saved = db.add(1, payload, editor)
  assert.equal(db.add(1, payload, editor).id, saved.id)
  assert.equal(db.threads(1).length, 2)
  assert.equal(
    db.update(1, saved.id, { body: 'OK' }, actor).design_change,
    undefined,
  )
  db.enableInspect(1, false)
  assert.throws(() => db.guest(link.secret, a))
  assert.throws(() => db.add(1, payload, editor))
  assert.deepEqual(db.thread(1, saved.id).design_change, payload.design_change)
  db.db.close()
})

test('Inspect mantiene el hilo por sesión y rechaza modificar una propuesta resuelta', () => {
  const db = new Store(':memory:')
  seed(db)
  db.enableInspect(1, true)
  const author = { ...actor, canInspect: true, sessionId: 1 }
  const payload = {
    ...item,
    design_change: {
      version: 1,
      draftId: crypto.randomUUID(),
      scope: 'all',
      changes: [{ property: 'font-size', before: '16px', after: '2rem' }],
    },
  }
  const first = db.add(1, payload, author)
  db.update(1, first.id, { body: 'Respuesta' }, actor)
  payload.design_change.changes[0].after = '1.5em'
  const changed = db.add(1, { ...payload, body: 'Nueva nota' }, author)
  assert.equal(changed.id, first.id)
  assert.equal(changed.comments[0].body, 'Nueva nota')
  assert.equal(changed.comments[1].body, 'Respuesta')
  assert.equal(changed.design_change?.changes[0].after, '1.5em')
  assert.notEqual(db.add(1, payload, { ...author, sessionId: 2 }).id, first.id)
  db.update(1, first.id, { status: 'resolved' }, actor)
  assert.throws(() => db.add(1, payload, author))
  db.db.close()
})
