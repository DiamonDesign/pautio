import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scryptSync } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { appFor } from '../packages/server/app.ts'
import { Store, token } from '../packages/server/store.ts'

test('Password-only upgrades require the original password to choose a username', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pautio-account-'))
  const file = join(dir, 'upgrade.sqlite')
  const old = new DatabaseSync(file)
  const password = token(),
    salt = token()
  old.exec(
    'CREATE TABLE admin(id INTEGER PRIMARY KEY CHECK(id=1),salt TEXT,digest TEXT)',
  )
  old
    .prepare('INSERT INTO admin VALUES(1,?,?)')
    .run(salt, scryptSync(password, salt, 64).toString('hex'))
  old.close()
  const first = new Store(file)
  first.createProject('Before', 'https://example.org')
  const invite = first.invite(1, 'Guest', 30)
  first.db.close()
  const db = new Store(file)
  const base = 'http://127.0.0.1:14328'
  const server = appFor(db, base).listen(14328, '127.0.0.1')
  t.after(() => {
    server.close()
    db.db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await once(server, 'listening')
  const info = async () => (await fetch(base + '/admin/info')).json()
  const login = async (username: string, pass: string, setup = false) =>
    (
      await fetch(base + '/admin/login', {
        method: 'POST',
        headers: { Origin: base, 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: pass, setup }),
      })
    ).status
  assert.equal((await info()).chooseUsername, true)
  assert.equal(await login('new', token()), 401)
  assert.equal(await login('new', password, true), 401)
  assert.equal(await login('  ', password), 400)
  assert.equal((await info()).chooseUsername, true)
  assert.equal(await login('Studio', password), 200)
  assert.equal((await info()).chooseUsername, false)
  assert.equal(await login('different', password), 401)
  assert.equal(await login('studio', password), 200)
  assert.equal(db.guest(invite.secret, invite.origin).round, 1)
  assert.equal(db.projects()[0].name, 'Before')
})
