import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../packages/server/store.ts'
import { appFor } from '../packages/server/app.ts'
test('webhook sends page designs', async (t) => {
  const received: any[] = []
  const receiver = express()
    .use(express.json())
    .post('/', (req, res) => {
      received.push(req.body)
      res.sendStatus(204)
    })
    .listen(14376, '127.0.0.1')
  const old = process.env.PAUTIO_WEBHOOK
  process.env.PAUTIO_WEBHOOK = 'http://127.0.0.1:14376/'
  const dir = mkdtempSync(join(tmpdir(), 'pautio-integration-'))
  const file = join(dir, 'test.sqlite')
  const db = new Store(file)
  db.createProject('Test', 'https://example.test')
  db.enableInspect(1, true)
  const guest = db.invite(1, 'QA', 10, true)
  const server = appFor(db, 'http://127.0.0.1:14375').listen(14375, '127.0.0.1')
  t.after(() => {
    server.close()
    receiver.close()
    db.db.close()
    rmSync(dir, { recursive: true, force: true })
    delete process.env.PAUTIO_WEBHOOK_AUTO
    delete process.env.PAUTIO_WEBHOOK_PROJECT
    if (old === undefined) delete process.env.PAUTIO_WEBHOOK
    else process.env.PAUTIO_WEBHOOK = old
  })
  const item = {
    body: 'Note',
    page_title: 'Page',
    breakpoint: 'desktop',
    viewport: '1280x720',
    anchor: {
      tag: 'h1',
      text: 'Hi',
      rx: 0.1,
      ry: 0.7,
      xpath: '',
      selector: '#title',
    },
    design_change: {
      version: 1,
      scope: 'all',
      changes: [{ property: 'font-size', before: '16px', after: '20px' }],
    },
  }
  const actor = { type: 'guest' as const, name: 'QA', canInspect: true }
  db.add(1, { ...item, url: '/' }, actor)
  db.add(1, { ...item, url: '/other' }, actor)
  const headers = {
    Origin: 'https://example.test',
    Authorization: 'Bearer ' + guest.secret,
    'Content-Type': 'application/json',
  }
  const info = await fetch('http://127.0.0.1:14375/review/integrations', {
    headers,
  })
  assert.deepEqual(await info.json(), {
    mcp: false,
    webhook: true,
    automatic: false,
    project: 1,
  })
  const result = await fetch(
    'http://127.0.0.1:14375/review/integrations/send',
    { method: 'POST', headers, body: JSON.stringify({ url: '/' }) },
  )
  assert.deepEqual(await result.json(), { count: 1 })
  assert.equal(received[0].source, 'pautio')
  assert.equal(received[0].notes.length, 1)
  process.env.PAUTIO_WEBHOOK_AUTO = '1'
  process.env.PAUTIO_WEBHOOK_PROJECT = '1'
  const delivered = new Promise<any>((resolve) => {
    const poll = setInterval(() => {
      if (received.length > 1) {
        clearInterval(poll)
        resolve(received[1])
      }
    }, 20)
    setTimeout(() => {
      clearInterval(poll)
      resolve(null)
    }, 2000).unref()
  })
  const saved = await fetch('http://127.0.0.1:14375/review/threads', {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...item, url: '/' }),
  })
  assert.equal(saved.status, 200)
  const auto = await delivered
  assert.ok(auto)
  assert.equal(auto.page, '/')
  assert.equal(auto.notes.length, 1)
  assert.equal(auto.notes[0].id, (await saved.json()).id)
  process.env.PAUTIO_WEBHOOK_PROJECT = '2'
  const blockedInfo = await fetch(
    'http://127.0.0.1:14375/review/integrations',
    { headers },
  )
  assert.equal((await blockedInfo.json()).webhook, false)
  const blocked = await fetch(
    'http://127.0.0.1:14375/review/integrations/send',
    { method: 'POST', headers, body: JSON.stringify({ url: '/' }) },
  )
  assert.equal(blocked.status, 503)
  const client = new Client({ name: 'integration-test', version: '1' })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ['packages/mcp/index.ts'],
        env: { PAUTIO_PROJECT: '1', PAUTIO_DB: file },
      }),
    )
    await client.listTools()
    let state: any
    for (let i = 0; i < 50; i++) {
      state = await (
        await fetch('http://127.0.0.1:14375/review/integrations', { headers })
      ).json()
      if (state.mcp) break
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.equal(state.mcp, true)
  } finally {
    await client.close()
  }
})
