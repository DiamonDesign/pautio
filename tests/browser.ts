import { chromium, type Page } from 'playwright'
import { strict as assert } from 'node:assert'
import { readFileSync, existsSync } from 'node:fs'
import { appFor } from '../packages/server/app.ts'
import { Store, token } from '../packages/server/store.ts'
import express from 'express'
import { loader } from '@pautio/astro'
const admin = 'http://127.0.0.1:14319',
  site = 'http://127.0.0.1:14321'
const store = new Store(':memory:')
const html = (file: string) =>
  readFileSync(file, 'utf8').replaceAll('http://127.0.0.1:4319', admin)
const server = appFor(store, admin).listen(14319, '127.0.0.1')
const host = express()
host.get(['/', '/estudio/'], (req, res) =>
  res.type('html').send(html('example/dist' + req.path + 'index.html')),
)
host.use(express.static('example/dist'))
const fixtures = existsSync('.local/qa/dist/index.html')
if (fixtures) {
  host.get('/portfolio/', (_, res) =>
    res.type('html').send(html('.local/qa/dist/index.html')),
  )
  host.get('/pautio/', (_, res) =>
    res
      .type('html')
      .send(
        html('.local/qa/dist/pautio.html').replace(
          '<head>',
          '<head><script>' + loader(admin) + '</script>',
        ),
      ),
  )
  host.use('/pautio', express.static('.local/qa/dist'))
}
const web = host.listen(14321, '127.0.0.1')
const browser = await chromium.launch({
  channel: process.env.PAUTIO_CHROME || 'chrome',
})
const errors: string[] = []
const page = await browser.newPage({ locale: 'es-ES' })
const guest = await browser.newPage()
for (const p of [page, guest]) {
  p.setDefaultTimeout(4500)
  p.on('pageerror', (err) => errors.push(err.message))
  await p.route('**/*', (route) =>
    [admin, site].includes(new URL(route.request().url()).origin)
      ? route.continue()
      : route.abort(),
  )
}
const btn = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true })
const click = (s: string) => btn(page, s).click()
const root = guest.locator('#pau-root')
async function pin(target: string, body: string) {
  await root.locator('.bar').waitFor()
  await guest.keyboard.press('c')
  await guest.locator(target).first().click()
  await root.getByPlaceholder('¿Qué cambiarías aquí?').fill(body)
  await root.getByRole('button', { name: 'Comentar', exact: true }).click()
  await root
    .locator('.msg-body')
    .getByText(body, { exact: true })
    .or(root.locator('.msg-body').filter({ hasText: body }))
    .first()
    .waitFor()
  if (process.env.PAUTIO_CAPTURE === '1' && target === '#titulo') {
    await guest.evaluate(() => document.fonts.ready)
    await guest.screenshot({ path: 'docs/widget.png' })
  }
  await guest.keyboard.press('Escape')
  await guest.keyboard.press('Escape')
}
try {
  let calls = 0
  guest.on('request', (req) => {
    if (req.url().startsWith(admin)) calls++
  })
  await guest.goto(site)
  assert.equal(calls, 0)
  await page.goto(admin)
  const password = token()
  await page.locator('[name=username]').fill('studio')
  await page.locator('[name=pass]').fill(password)
  await click('Crear cuenta')
  await click('Cerrar sesión')
  await page.locator('[name=username]').fill('studio')
  await page.locator('[name=pass]').fill(password)
  await click('Entrar')
  await page.locator('.first button').click()
  await page.getByLabel('Nombre').fill('Piloto')
  await page.getByLabel('Origen de la web').fill(site)
  await click('Crear')
  await page.getByRole('dialog', { name: 'Integración' }).waitFor()
  await click('Cerrar')
  await click('Invitar')
  await page.getByLabel('Nombre del invitado').fill('Invitado')
  await click('Generar enlace')
  const url = await page.getByLabel('Contenido para copiar').inputValue()
  await click('Cerrar')
  await guest.goto(url)
  await pin('#titulo', 'Acortar titular')
  assert.equal(new URL(guest.url()).hash, '')
  assert.equal(store.thread(1, 1).component, 'src/components/Hero.astro')
  await guest.reload()
  await root.locator('.pin').waitFor()
  await guest.locator('#enlace').click()
  await guest.waitForURL(site + '/estudio/')
  await root.locator('.bar').waitFor()
  assert.equal(await root.locator('.pin').count(), 0)
  await guest.goBack()
  await root.locator('.pin').waitFor()
  assert.equal(await root.count(), 1)
  console.log(
    'OK invitación, pin, componente, persistencia, navegación y retorno',
  )
  await page.reload()
  await page.getByText('Hero.astro').waitFor()
  await page.getByLabel('Escribe una respuesta').fill('Listo')
  await click('Enviar respuesta')
  await page.getByText('Listo').waitFor()
  await click('Resolver')
  await btn(page, 'Reabrir').waitFor()
  const opened = page.waitForEvent('popup')
  await click('Ver en la web')
  const tab = await opened
  await tab
    .locator('#pau-root .msg-body')
    .filter({ hasText: 'Listo' })
    .waitFor({ timeout: 5000 })
  await tab.close()
  await click('Reabrir')
  await btn(page, 'Resolver').waitFor()
  console.log('OK respuesta, resolución, enlace directo y reapertura')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.row').first().click()
  await btn(page, 'Volver').click()
  await guest.setViewportSize({ width: 390, height: 844 })
  await guest.goto(site + '/estudio/')
  await pin('#enlace', 'Revisión móvil')
  assert.equal(store.thread(1, 2).breakpoint, 'mobile')
  for (const p of [page, guest])
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
  console.log('OK móvil')
  if (fixtures) {
    await guest.setViewportSize({ width: 1280, height: 840 })
    await guest.goto(site + '/portfolio/')
    await pin('h1 .fu-wm-c', 'Prueba de letras')
    assert.equal(
      store.thread(1, 3).component,
      'src/components/fu/Wordmark.astro',
    )
    await guest.goto(site + '/pautio/')
    await pin('h1', 'Prueba de portada')
    assert.equal(store.thread(1, 4).url, '/pautio/')
    console.log(
      'OK componentes Nav y Wordmark compilados, pin en Wordmark y en la portada HTML de Pautio',
    )
  }
  await click('Enlaces')
  await page
    .locator('.guest')
    .filter({ hasText: 'Invitado' })
    .getByRole('button')
    .click()
  await page.getByText('Revocado').waitFor()
  await click('Cerrar')
  await guest.reload()
  await guest.getByRole('alert').waitFor()
  assert.equal(await root.count(), 0)
  await click('Opciones')
  await click('Cerrar ronda')
  await click('Cerrar ronda')
  await page.getByText('Ronda 1 · Cerrada').waitFor({ state: 'attached' })
  await click('Opciones')
  await click('Nueva ronda')
  await click('Crear')
  await page.getByText('Ronda 2').waitFor({ state: 'attached' })
  assert.equal(store.rounds(1).length, 2)
  console.log('OK revocación, cierre y nueva ronda')
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(
    errors,
    await guest.locator('#pau-root .error').allTextContents(),
    await page.getByRole('alert').allTextContents(),
  )
  throw e
} finally {
  await browser.close()
  web.close()
  server.close()
  store.db.close()
}
