import assert from 'node:assert/strict'
import { appFor } from '../packages/server/app.ts'
import { Store, team } from '../packages/server/store.ts'
import { chromium } from 'playwright'
import express from 'express'
import { loader } from '../packages/astro/index.mjs'
let base = 'http://127.0.0.1:14349',
  site = 'http://127.0.0.1:14350'
const store = new Store(':memory:'),
  project = store.createProject('Pruebas', site)
const test = store.invite(1, 'QA', 60),
  app = appFor(store, base).listen(14349, '127.0.0.1')
const siteapp = express()
siteapp.get('/', (req, res) =>
  res
    .type('html')
    .send(
      '<html><head><title>Ficha</title><script>' +
        loader(base) +
        '</script></head><body><main><article style="padding:80px;background:#eee" id="ficha">Prueba <span data-pau-ignore>MARCADOR-QA</span><textarea>PRIVADO</textarea><span hidden>OCULTO</span></article></main></body></html>',
    ),
)
const s = siteapp.listen(14350, '127.0.0.1')
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage()
const root = p.locator('#pau-root')
p.setDefaultTimeout(5000)
try {
  await p.goto(site + '/?utm_source=abc&token=no&ficha=1#pautio=' + test.secret)
  await root.locator('.bar').waitFor()
  await p.keyboard.press('c')
  await p.locator('article span[data-pau-ignore]').click()
  assert.equal(await root.locator('.card').count(), 0)
  await p.locator('article').click({ position: { x: 12, y: 12 } })
  await root.locator('textarea').fill('Primera ficha')
  await root.getByRole('button', { name: 'Comentar', exact: true }).click()
  await root.locator('.msg-body').waitFor()
  const thread = store.thread(1, 1)
  assert.equal(thread.anchor.text, 'Prueba')
  assert.equal(thread.url, '/?ficha=1')
  const input = root.locator('textarea')
  await input.fill('Mi borrador')
  await input.evaluate((el) => el.setSelectionRange(2, 5))
  store.update(1, 1, { body: 'Respuesta posterior' }, team)
  store.update(1, 1, { status: 'resolved' }, team)
  await root.getByText('Respuesta posterior').waitFor({ timeout: 14500 })
  assert.equal(await input.inputValue(), 'Mi borrador')
  assert.deepEqual(
    await input.evaluate((el) => [
      el.matches(':focus'),
      el.selectionStart,
      el.selectionEnd,
    ]),
    [true, 2, 5],
  )
  await root.getByRole('button', { name: 'Reabrir' }).click()
  await root.getByRole('button', { name: 'Resolver' }).waitFor()
  const loaded = p.waitForResponse((r) => r.url().includes('/review/threads?'))
  await p.goto(site + '/?ficha=2')
  await loaded
  await root.locator('.bar').waitFor()
  assert.equal(await root.locator('.pin').count(), 0)
  await p.goto(site + '/?ficha=1&pau_focus=1')
  await root.getByText('Respuesta posterior').waitFor()
  assert.equal(await root.locator('.msg-body').count(), 2)
  console.log(
    'OK exclusión anidada, fichas, estado, respuesta en directo, borrador, selección y enlace directo',
  )
} finally {
  await b.close()
  app.close()
  s.close()
  store.db.close()
}
