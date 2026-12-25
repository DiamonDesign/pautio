import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { Store } from '../packages/server/store.ts'
import { appFor } from '../packages/server/app.ts'
import { loader } from '@pautio/astro'
import express from 'express'

const base = 'http://127.0.0.1:14365',
  site = 'http://127.0.0.1:14366'
const db = new Store(':memory:')
db.createProject('Parity', site)
db.enableInspect(1, true)
const session = db.invite(1, 'QA', 15, true)
const app = appFor(db, base).listen(14365, '127.0.0.1')
const host = express()
  .get('/', (_, res) =>
    res.send(
      `<!doctype html><html><head><style>:root{--brand:#ef1971;--space-qa:24px;--font-size-qa:32px}@media(max-width:1150px){#sample{color:rgb(255, 0, 0)}}</style><script>${loader(base)}</script></head><body><div id="sticky" style="position:sticky;top:3px">Sticky</div><h1 id="sample" style="font-size:32px;margin-left:12px">Parity sample</h1></body></html>`,
    ),
  )
  .listen(14366, '127.0.0.1')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(12000)
  await page.addInitScript(() => {
    window.PautioInspect = {
      controls: [
        {
          name: 'QA controls',
          schema: { amount: 4 },
          onChange: (value) => {
            window.qaValue = value
          },
        },
      ],
      tabs: [
        {
          id: 'qa',
          label: 'QA tab',
          render: (el) => {
            el.textContent = 'QA tab content'
          },
        },
      ],
    }
  })
  await page.goto(site + '/#pautio=' + session.secret)
  const root = page.locator('#pau-root'),
    sample = page.locator('#sample')
  await root.locator('[data-inspect=inspect]').click()
  await sample.click()
  await root.locator('.ix-node-context summary').click()
  await root.locator('.ix-border-sides [aria-label="left"]').click()
  assert.ok(
    await root
      .locator('[aria-label="border-left-width"]')
      .evaluate((n) => n.matches(':focus')),
  )
  assert.equal(
    await root
      .locator('.ix-swatch')
      .first()
      .evaluate((n) => getComputedStyle(n).backgroundColor),
    'rgb(239, 25, 113)',
  )
  await root.locator('.ix-swatches-toggle').first().click()
  await root.locator('.ix-swatches-list .ix-swatch').first().waitFor()
  await page.keyboard.press('Shift+R')
  const sticky = page.locator('#sticky')
  assert.equal(await sticky.evaluate((n) => getComputedStyle(n).top), '19px')
  assert.equal(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).paddingLeft,
    ),
    '16px',
  )
  await page.keyboard.press('Shift+R')
  assert.equal(await sticky.evaluate((n) => n.style.top), '3px')
  const size = root.locator('[aria-label="font-size"]')
  await root.locator('[aria-label="Unit font-size"]').selectOption('rem')
  assert.equal(await size.inputValue(), '2', '32px must convert to 2rem')
  assert.equal(
    await sample.evaluate((n) => getComputedStyle(n).fontSize),
    '32px',
  )
  await root.locator('[data-dock]').click()
  assert.ok(
    await page.evaluate(
      () => parseFloat(document.documentElement.style.paddingRight) > 250,
    ),
  )
  assert.equal(
    await sample.evaluate((n) => getComputedStyle(n).color),
    'rgb(255, 0, 0)',
    'docking must activate narrow media query',
  )
  await root.locator('[data-dock]').click()
  assert.equal(
    await page.evaluate(() => document.documentElement.style.paddingRight),
    '',
  )
  assert.notEqual(
    await sample.evaluate((n) => getComputedStyle(n).color),
    'rgb(255, 0, 0)',
    'undocking must restore viewport',
  )
  await root.locator('[data-dock]').click()
  const edge = await root.locator('.ix-splitter').boundingBox()
  await page.mouse.move(edge.x + 4, edge.y + 40)
  await page.mouse.down()
  await page.mouse.move(edge.x - 46, edge.y + 40)
  await page.mouse.up()
  assert.ok((await root.locator('.ix-splitter').boundingBox()).x < edge.x - 30)
  await root.locator('[data-dock]').click()
  const tokens = await root
    .locator('[aria-label="Token margin-left"] option')
    .allTextContents()
  assert.ok(tokens.some((t) => t.includes('--space-qa')))
  assert.ok(
    !tokens.some((t) => t.includes('--font-size-qa')),
    'margin-left must only offer spacing tokens',
  )
  await root
    .locator('[aria-label="Token margin-left"]')
    .selectOption({ label: '--space-qa · 24px' })
  const saveResponse = () =>
    page.waitForResponse(
      (r) => /threads$/.test(r.url()) && r.request().method() === 'POST',
    )
  let response = saveResponse()
  await root.locator('.ix-save').click()
  let saved = await response
  assert.ok(saved.ok())
  const first = await saved.json()
  const request = saved.request().postDataJSON()
  assert.equal(
    request.design_change.changes.find((c) => c.property === 'margin-left')
      .after,
    'var(--space-qa)',
  )
  const draftId = request.design_change.draftId
  assert.ok(draftId)
  await root.locator('.ix-detail').waitFor()
  await page.reload()
  await root.locator('[data-inspect=inspect]').click()
  await sample.click()
  assert.equal(
    await sample.evaluate((n) => n.style.marginLeft),
    'var(--space-qa)',
  )
  await root.locator('[aria-label="margin-left"]').fill('30')
  response = saveResponse()
  await root.locator('.ix-save').click()
  saved = await response
  assert.ok(saved.ok())
  assert.equal((await saved.json()).id, first.id)
  assert.equal(saved.request().postDataJSON().design_change.draftId, draftId)
  await root.locator('.ix-detail').waitFor()
  await page.reload()
  await root.locator('[data-inspect=inspect]').click()
  await sample.click()
  await root.locator('[aria-label="margin-left"]').fill('40')
  await page.route(/threads$/, async (route) => {
    if (route.request().method() === 'POST')
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Conflicto de diseño' }),
      })
    else await route.continue()
  })
  await root.locator('.ix-save').click()
  await root.locator('.ix-warning').filter({ hasText: /.+/ }).waitFor()
  assert.equal(
    await sample.evaluate((n) => getComputedStyle(n).marginLeft),
    '40px',
  )
  await page.unroute(/threads$/)
  await page.keyboard.press('Escape')
  assert.equal(await sample.evaluate((n) => n.style.fontSize), '32px')
  await root.locator('[data-inspect=settings]').click()
  const settings = root.locator('.ix-settings')
  await settings.locator('[data-pref=layout]').selectOption('panel')
  await settings.locator('[data-pref=theme]').selectOption('dark')
  await settings.locator('[data-pref=fontSize]').selectOption('rem')
  assert.ok(await root.locator('.ix-layout-panel').count())
  assert.equal(await root.getAttribute('data-inspect-theme'), 'dark')
  await settings.locator('.ix-delivery summary').click()
  await settings
    .locator('.ix-mcp')
    .filter({ hasText: /activity|actividad/ })
    .waitFor()
  assert.match(
    await settings.locator('.ix-mcp').innerText(),
    /no recent|sin actividad/,
  )
  const downloadPromise = page.waitForEvent('download')
  await settings.locator('.ix-json').click()
  const download = await downloadPromise
  assert.equal(download.suggestedFilename(), 'pautio.json')
  const content = await download.createReadStream()
  let json = ''
  for await (const chunk of content) json += chunk
  assert.equal(JSON.parse(json).source, 'pautio')
  await settings.locator('button').first().click()
  await page.keyboard.press('Alt+i')
  assert.equal(
    await root.evaluate((n) => getComputedStyle(n).visibility),
    'hidden',
  )
  await page.keyboard.press('Alt+i')
  await root.locator('[data-inspect=inspect]').click()
  await sample.click()
  assert.equal(
    await root.locator('[aria-label="Unit font-size"]').inputValue(),
    'rem',
  )
  assert.equal(
    await root.locator('.ix-custom-tab').innerText(),
    'QA tab\nQA tab content',
  )
  await root.locator('.ix-custom-control [aria-label=amount]').fill('8')
  assert.equal(await page.evaluate(() => window.qaValue.amount), 8)
  const customSave = page.waitForResponse(
    (r) => /threads$/.test(r.url()) && r.request().method() === 'POST',
  )
  await root.locator('.ix-custom-control button').click()
  assert.ok((await customSave).ok())
  response = saveResponse()
  await root.locator('.ix-auto input').check()
  assert.ok((await response).ok())
  await root.locator('.ix-status').filter({ hasText: /#/ }).waitFor()
  await page.reload()
  await root.locator('.inspect').waitFor()
  assert.equal(
    await sample.evaluate((n) => getComputedStyle(n).marginLeft),
    '30px',
  )
  assert.ok(await root.locator('.ix-auto input').isChecked())
  await page.keyboard.press('Escape')
  await root.locator('[data-inspect=settings]').click()
  page.once('dialog', (dialog) => dialog.accept())
  const resolved = page.waitForResponse((r) => r.url().endsWith('/status'))
  await root.locator('.ix-resolve-designs').click()
  assert.ok((await resolved).ok())
  assert.equal(
    db.threads(1).filter((t) => t.design_change && t.status === 'open').length,
    0,
  )
  await root.locator('[data-inspect=inspect]').click()
  await sample.click()
  await root.locator('.inspect textarea').fill('Solo comentario')
  response = saveResponse()
  await root.locator('.ix-save').click()
  const comment = await (await response).json()
  assert.equal(comment.comments[0].body, 'Solo comentario')
  assert.ok(!comment.design_change)
  console.log('PASS preferences, export, MCP status and custom controls')
  console.log(
    'PASS unit conversion, dock media query, restore, token categories',
  )
} finally {
  await browser.close()
  app.close()
  host.close()
  db.db.close()
}
