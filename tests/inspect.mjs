import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { Store } from '../packages/server/store.ts'
import { appFor } from '../packages/server/app.ts'
import { loader } from '@pautio/astro'
import express from 'express'
const base = 'http://127.0.0.1:14355',
  site = 'http://127.0.0.1:14356',
  wp = 'http://127.0.0.1:14339'
const db = new Store(':memory:')
db.createProject('Inspect', site)
db.enableInspect(1, true)
const session = db.invite(1, 'QA', 15, true)
const app = appFor(db, base).listen(14355, '127.0.0.1')
const host = express()
  .get('/', (_, res) =>
    res.send(
      '<!doctype html><html><head><script>' +
        loader(base) +
        '</script></head><body><h1 data-pau-component="src/Hero.astro">Hello</h1></body></html>',
    ),
  )
  .listen(14356, '127.0.0.1')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const isWP of process.env.QA ? [false, true] : [false]) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 940 } })
    p.setDefaultTimeout(12000)
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    if (isWP) {
      await p.route('**/*', (r) =>
        r.request().url().startsWith(wp) ? r.continue() : r.abort(),
      )
      await p.goto(
        wp + '/wp-login.php?redirect_to=' + encodeURIComponent(wp + '/'),
      )
      const login = await p.request.post(wp + '/wp-login.php', {
        form: {
          log: 'qa',
          pwd: readFileSync(process.env.QA + '/pass', 'utf8').trim(),
          redirect_to: wp + '/',
        },
      })
      assert.equal(login.url(), wp + '/')
      await p.goto(wp + '/')
    } else await p.goto(site + '/#pautio=' + session.secret)
    const root = p.locator('#pau-root'),
      inspect = root.locator('[data-inspect=inspect]')
    await inspect.waitFor()
    await p.evaluate(() =>
      document.body.insertAdjacentHTML(
        'afterbegin',
        '<main style="position:relative;padding:50px;--qa-space:38px"><h2 id="sample" style="font-size:30px;margin-bottom:12px;width:420px;color:#262141">Texto de prueba</h2><p id="other">Segundo elemento</p></main>',
      ),
    )
    const sample = p.locator('#sample'),
      size = root.locator('[aria-label="font-size"]')
    const value = () => sample.evaluate((n) => getComputedStyle(n).fontSize)
    await root.locator('[data-inspect=measure]').click()
    await sample.click()
    await p.locator('#other').click()
    await root.locator('.inspect pre').waitFor()
    await p.keyboard.press('Escape')
    for (const w of [390, 768, 1440]) {
      await p.setViewportSize({ width: w, height: 940 })
      await inspect.click()
      await sample.click({ position: { x: 14, y: 12 } })
      await size.fill('42')
      assert.equal(await value(), '42px')
      await p.keyboard.press('Escape')
      assert.equal(await value(), '30px')
    }
    await inspect.click()
    await sample.click()
    await root
      .locator('[aria-label="Token font-size"]')
      .selectOption({ label: '--qa-space · 38px' })
    assert.equal(await value(), '38px')
    await root.getByText('↶', { exact: true }).click()
    assert.equal(await value(), '30px')
    await root.getByText('↷', { exact: true }).click()
    await root.locator('[aria-label="margin-bottom"]').fill('22')
    await root.locator('[title=arrow]').click()
    const r = await sample.boundingBox()
    await p.mouse.move(r.x + 5, r.y + 4)
    await p.mouse.down()
    await p.mouse.move(r.x + 120, r.y + 25)
    await p.mouse.up()
    if (process.env.QA)
      await p.screenshot({
        path: process.env.QA + (isWP ? '/wp.png' : '/astro.png'),
      })
    // Drop a successful POST response. Retrying must reuse the same thread.
    let prior
    const matcher = /threads$/
    await p.route(matcher, async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      const response = await route.fetch()
      prior = (await response.json()).id
      await route.abort()
    })
    await root.locator('.ix-save').click()
    await root.locator('.ix-warning').filter({ hasText: /.+/ }).waitFor()
    await p.unroute(matcher)
    assert.ok(prior)
    assert.equal(await value(), '38px')
    const retry = p.waitForResponse(
      (r) => matcher.test(r.url()) && r.request().method() === 'POST',
    )
    await root.locator('.ix-save').click()
    assert.equal((await (await retry).json()).id, prior)
    await root
      .locator('.ix-detail')
      .waitFor()
      .catch(async (e) => {
        console.log(await root.locator('.ix-warning').allTextContents())
        throw e
      })
    assert.equal(await value(), '30px')
    assert.match(
      await root.locator('.ix-detail').innerText(),
      /var[(]--qa-space[)]/,
    )
    assert.match(await root.locator('.ix-detail').innerText(), /arrow/)
    await root.locator('.ix-detail button').first().click()
    assert.equal(await value(), '38px')
    await p.keyboard.press('Escape')
    assert.equal(await value(), '30px')
    await p.evaluate(() =>
      document.body.insertAdjacentHTML(
        'afterbegin',
        '<section id="ix-test" style="--blue:#5544ff;--pad:18px;padding:var(--pad);margin:55px;width:460px;background-color:#ddd"><span>Alpha</span><span>Beta</span></section>',
      ),
    )
    await p.keyboard.press('Shift+V')
    const demo = p.locator('#ix-test')
    await demo.click({ position: { x: 125, y: 20 } })
    const field = (k) => root.locator('[aria-label="' + k + '"]')
    await field('Choose display').selectOption('flex')
    await field('gap').fill('24')
    await field('Choose font-weight').selectOption('700')
    await field('border-radius').fill('12')
    await field('Unit font-size').selectOption('rem')
    await field('font-size').fill('2')
    assert.equal(
      await demo.evaluate((n) => getComputedStyle(n).display),
      'flex',
    )
    await root.locator('.ix-align-grid button').nth(4).click()
    await root.locator('[data-dock]').click()
    assert.ok(
      await p.evaluate(
        () => parseFloat(document.documentElement.style.paddingRight) > 250,
      ),
    )
    await root.locator('[data-dock]').click()
    assert.equal(
      await p.evaluate(() => document.documentElement.style.paddingRight),
      '',
    )
    const gapHandle = await root
      .locator('.inspect-canvas-band[title="gap"]')
      .first()
      .boundingBox()
    assert.ok(gapHandle)
    await p.keyboard.down('Control')
    await p.mouse.move(
      gapHandle.x + gapHandle.width / 2,
      gapHandle.y + gapHandle.height / 2,
    )
    await p.mouse.down()
    await p.mouse.move(
      gapHandle.x + gapHandle.width / 2 + 12,
      gapHandle.y + gapHandle.height / 2,
    )
    await p.mouse.up()
    await p.keyboard.up('Control')
    assert.equal(await demo.evaluate((n) => getComputedStyle(n).gap), '36px')
    await p.keyboard.press('Shift+R')
    await root.locator('.inspect-ruler-x').waitFor()
    await p.mouse.move(160, 6)
    await p.mouse.down()
    await p.mouse.move(280, 160)
    await p.mouse.up()
    await root.locator('.inspect-guide').first().waitFor()
    await p.keyboard.press('Shift+R')
    await p.keyboard.press('Shift+T')
    await root.locator('.inspect.ix-dark').waitFor()
    await p.keyboard.press('Shift+T')
    const band = await root
      .locator('.inspect-canvas-band[title="margin-right"]')
      .boundingBox()
    await p.mouse.move(band.x + 4, band.y + 10)
    await p.mouse.down()
    await p.mouse.move(band.x + 24, band.y + 10)
    await p.mouse.up()
    assert.equal(
      await demo.evaluate((n) => getComputedStyle(n).marginRight),
      '75px',
    )
    await root.locator('[title=pen]').click()
    const pos = await demo.boundingBox()
    for (const delta of [15, 30, 34]) {
      await p.mouse.move(pos.x + 80, pos.y + delta)
      await p.mouse.down()
      await p.mouse.move(pos.x + 200, pos.y + delta, { steps: 5 })
      await p.mouse.up()
    }
    await p.keyboard.press('Control+z')
    const waitSave = () =>
      p
        .waitForResponse(
          (r) => r.request().method() === 'POST' && /threads$/.test(r.url()),
        )
        .then((r) => r.json())
    const one = waitSave()
    await root.locator('.ix-auto input').check()
    const first = await Promise.race([
      one,
      root
        .locator('.ix-warning')
        .filter({ hasText: /.+/ })
        .waitFor()
        .then(async () => {
          throw Error(await root.locator('.ix-warning').innerText())
        }),
    ])
    assert.ok(first.design_change, JSON.stringify(first).slice(0, 200))
    assert.equal(first.design_change.drawing.strokes.length, 1)
    const two = waitSave()
    await field('gap').fill('32')
    const second = await two
    assert.equal(first.id, second.id)
    assert.equal(
      second.design_change.changes.find((c) => c.property === 'gap').after,
      '32px',
    )
    await p.keyboard.press('Escape')
    assert.equal(
      await demo.evaluate((n) => getComputedStyle(n).display),
      'block',
    )
    console.log(
      'PASS',
      isWP ? 'WP' : 'Astro',
      'autosave, multiple strokes, flex, units, bands, guides, dock, theme',
    )
    if (isWP) {
      const id = readFileSync(process.env.QA + '/page-id', 'utf8').trim()
      await p.goto(wp + '/?page_id=' + id)
      await inspect.click()
      await p.locator('#qa-block').click()
      await root.locator('[aria-label="padding-left"]').fill('28')
      await root.locator('.ix-save').click()
      await root.locator('.ix-detail').waitFor()
      await p.reload()
      await root.locator('.pin').first().click()
      await root.locator('.ix-detail button').first().click()
      assert.equal(
        await p
          .locator('#qa-block')
          .evaluate((n) => getComputedStyle(n).paddingLeft),
        '28px',
      )
      console.log('PASS WP native block after reload')
    }
    assert.deepEqual(errors, [])
    if (!isWP) assert.equal(db.thread(1, 1).design_change.changes.length, 2)
    console.log(
      'PASS',
      isWP ? 'WP' : 'Astro',
      'measure, 3 widths, rollback, tokens, undo/redo, drawing, persistence, replay',
    )
    await p.close()
  }
} finally {
  await browser.close()
  app.close()
  host.close()
  db.db.close()
}
