import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:14339/'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
async function open() {
  const p = await browser.newPage()
  p.setDefaultTimeout(7500)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (r) =>
    r.request().url().startsWith(base) ? r.continue() : r.abort(),
  )
  await p.goto(
    base + '?pau=' + readFileSync(process.env.QA + '/test-guest', 'utf8'),
  )
  const root = p.locator('#pau-root')
  await root.locator('.bar').waitFor()
  await p.evaluate(() =>
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<article id="qa" style="padding:80px">Ficha <span data-pau-ignore>EXCLUIDO</span><textarea>OCULTO</textarea></article>',
    ),
  )
  return { p, root }
}
try {
  const { p, root } = await open()
  await p.keyboard.press('c')
  await p.locator('#qa span').click()
  assert.equal(await root.locator('.card').count(), 0)
  const posted = p.waitForRequest(
    (r) => r.method() === 'POST' && r.url().includes('threads'),
  )
  await p.locator('#qa').click({ position: { x: 10, y: 15 } })
  await root.locator('textarea').fill('Revisar ficha')
  await root.locator('.card .btn-dark').click()
  const content = (await posted).postDataJSON()
  assert.equal(content.anchor.text, 'Ficha')
  assert.equal(content.url, '/')
  assert.ok(!JSON.stringify(content).match(/EXCLUIDO|OCULTO/))
  await root.getByText('Revisar ficha').waitFor()
  const second = await open()
  await second.root.locator('.pin').first().click()
  await second.root.getByText('Revisar ficha').waitFor()
  await root.locator('textarea').fill('Mi borrador')
  await second.root.locator('textarea').fill('Respuesta externa')
  await second.root.locator('.card .btn-dark').click()
  await root.getByText('Respuesta externa').waitFor({ timeout: 17000 })
  assert.equal(await root.locator('textarea').inputValue(), 'Mi borrador')
  await root.locator('.card .btn-light').click()
  await root.locator('.card').waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log(
    'OK WordPress, dos sesiones, exclusión de texto y HTML, respuesta sincronizada, borrador y resolución',
  )
} finally {
  await browser.close()
}
