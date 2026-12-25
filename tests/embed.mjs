import assert from 'node:assert/strict'
import express from 'express'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = express()
const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
app.get('/embed.mjs', (_req, res) =>
  res.sendFile(resolve(root, 'packages/astro/embed.mjs')),
)
app.get('/', (_req, res) =>
  res.type('html').send(`<!doctype html><html><body>
<main class="hero"><h1 id="pick" style="font-size:30px">Prueba</h1></main>
<button id="outside" onclick="window.outsideClicks=(window.outsideClicks||0)+1">Exterior</button>
<aside id="demo" style="width:360px;height:700px"></aside>
<script type="module">import {mountInspect} from '/embed.mjs'; window.stopDemo=mountInspect('#demo',{scope:'.hero',select:'#pick',tools:['draw','rulers'],theme:'dark'});</script>
</body></html>`),
)
const server = await new Promise((resolveServer) => {
  const listener = app.listen(14391, '127.0.0.1', () => resolveServer(listener))
})
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(5000)
  await page.goto('http://127.0.0.1:14391/')
  const panel = page.locator('#demo .inspect')
  await panel.waitFor()
  const size = page.locator('#demo [aria-label="font-size"]')
  await size.fill('42')
  await size.press('Tab')
  await page.locator('#outside').click()
  assert.equal(await page.evaluate(() => window.outsideClicks), 1)
  const requests = []
  page.on('request', (request) => requests.push(request.url()))
  await page.locator('#demo .ix-save').click()
  await page.locator('#demo .ix-detail').waitFor()
  await page.waitForTimeout(300)
  assert.deepEqual(
    requests,
    [],
    'Saving locally must not make network requests',
  )
  await page.locator('#demo .ix-detail button').first().click()
  await panel.waitFor()
  assert.equal(await size.inputValue(), '42')
  assert.deepEqual(errors, [])
  await page.reload()
  await page.locator('#demo .inspect').waitFor()
  assert.equal(await page.locator('#demo .ix-detail').count(), 0)
  await page.evaluate(() => window.stopDemo())
  assert.equal(await page.locator('#demo .inspect').count(), 0)
  assert.equal(
    await page.locator('#pick').evaluate((el) => el.style.fontSize),
    '30px',
  )
} finally {
  await browser?.close()
  await new Promise((resolveClose, reject) =>
    server.close((error) => (error ? reject(error) : resolveClose())),
  )
}
