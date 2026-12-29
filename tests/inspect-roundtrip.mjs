// Fixed demo fixtures only. Never write files selected from an MCP response.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import {
  mkdtempSync,
  cpSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import express from 'express'
import { Store } from '../packages/server/store.ts'
import { appFor } from '../packages/server/app.ts'
const base = 'http://127.0.0.1:14365'
const dir = mkdtempSync(join(tmpdir(), 'inspect-astro-'))
const dbFile = join(dir, 'test.sqlite'),
  db = new Store(dbFile)
const admin = appFor(db, base).listen(14365, '127.0.0.1')
const browser = await chromium.launch({ channel: 'chrome' })
const widths = [390, 767, 768, 1023, 1024, 1440]
const cases = [
  ['font-size', '94px'],
  ['margin-bottom', '40px'],
  ['letter-spacing', '-4px'],
  ['line-height', '104px'],
  ['padding-top', '16px'],
]
const build = () =>
  execFileSync(join(dir, 'node_modules/.bin/astro'), ['build'], {
    cwd: dir,
    env: { ...process.env, PAUTIO_ORIGIN: base },
    stdio: 'pipe',
  })
try {
  cpSync('example/astro.config.mjs', join(dir, 'astro.config.mjs'))
  writeFileSync(join(dir, 'package.json'), '{"type":"module","private":true}')
  execFileSync(
    'npm',
    [
      'install',
      '--no-audit',
      '--no-fund',
      '--prefer-offline',
      'astro@7.5.2',
      resolve(
        'pautio-astro-' +
          JSON.parse(readFileSync('packages/astro/package.json', 'utf8'))
            .version +
          '.tgz',
      ),
    ],
    { cwd: dir, stdio: 'pipe' },
  )
  for (let project = 1; project <= 2; project++) {
    const port = 14365 + project,
      site = 'http://127.0.0.1:' + port
    db.createProject('Inspect ' + project, site)
    db.enableInspect(project, true)
    cpSync('example/src', join(dir, 'src'), { recursive: true })
    const hero = join(dir, 'src/components/Hero.astro')
    if (project === 2)
      writeFileSync(
        hero,
        readFileSync(hero, 'utf8').replace(
          'Espacios para vivir.',
          'Estudio del norte.',
        ),
      )
    build()
    const server = express()
      .use(express.static(join(dir, 'dist')))
      .listen(port, '127.0.0.1')
    const client = new Client({ name: 'QA', version: '1' })
    const p = await browser.newPage({ viewport: { width: 1440, height: 940 } })
    p.setDefaultTimeout(6000)
    const title = p.locator('#titulo')
    const read = () =>
      title.evaluate(
        (n, props) => props.map((k) => getComputedStyle(n).getPropertyValue(k)),
        cases.map(([k]) => k),
      )
    const baseline = {}
    try {
      await p.goto(site)
      for (const width of widths) {
        await p.setViewportSize({ width, height: 940 })
        baseline[width] = await read()
      }
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: ['packages/mcp/index.ts'],
          env: { PAUTIO_PROJECT: String(project), PAUTIO_DB: dbFile },
        }),
      )
      const session = db.invite(project, 'Inspect', 15, true)
      await p.goto(site + '/#pautio=' + session.secret)
      const root = p.locator('#pau-root')
      const rules = []
      for (const [i, [property, after]] of cases.entries()) {
        await root.locator('[data-inspect=inspect]').click()
        await title.click()
        await root
          .locator('[aria-label="' + property + '"]')
          .fill(after.slice(0, -2))
        if (i === 0 && project === 1 && process.env.PAUTIO_CAPTURE)
          await p.screenshot({ path: process.env.PAUTIO_CAPTURE })
        await root.locator('.ix-save').click()
        await root.locator('.ix-detail').waitFor()
        const id = db.threads(project)[0].id
        const result = await client.callTool({
          name: 'hilo',
          arguments: { round: project, id },
        })
        const t = JSON.parse(result.content[0].text)
        assert.equal(t.component, 'src/components/Hero.astro')
        assert.equal(t.anchor.selector, '#titulo')
        assert.equal(t.breakpoint, 'desktop')
        assert.equal(t.design_change.scope, 'current_breakpoint')
        assert.deepEqual(t.design_change.changes, [
          { property, before: baseline[1440][i], after },
        ])
        rules.push(property + ':' + after)
        await p.keyboard.press('Escape')
        assert.deepEqual(await read(), baseline[1440])
      }
      writeFileSync(
        hero,
        readFileSync(hero, 'utf8') +
          '\n<style>@media(min-width:1024px){#titulo{' +
          rules.join(';') +
          '}}</style>',
      )
      build()
      const clean = await browser.newPage()
      await clean.goto(site)
      assert.equal(await clean.locator('#pau-root').count(), 0)
      for (const width of widths) {
        await clean.setViewportSize({ width, height: 940 })
        const actual = await clean.locator('#titulo').evaluate(
          (n, props) =>
            props.map((k) => getComputedStyle(n).getPropertyValue(k)),
          cases.map(([k]) => k),
        )
        assert.deepEqual(
          actual,
          width >= 1024 ? cases.map(([, v]) => v) : baseline[width],
        )
      }
      console.log(
        'PASS project',
        project,
        '5 proposals, MCP, clean build, 6 widths',
      )
      await clean.close()
    } finally {
      await client.close()
      server.close()
      await p.close()
    }
  }
} finally {
  await browser.close()
  admin.close()
  db.db.close()
  rmSync(dir, { recursive: true, force: true })
}
