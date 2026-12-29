import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { ReviewStore, schema } from './core.ts'
export * from './core.ts'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
export function databasePath(demo = false) {
  return resolve(
    import.meta.dirname,
    '../../.local',
    demo ? 'demo.sqlite' : 'pautio.sqlite',
  )
}
export class Store extends ReviewStore {
  db: DatabaseSync
  constructor(file: string) {
    super()
    if (file !== ':memory:')
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(file)
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      ${schema}
      CREATE TABLE IF NOT EXISTS admin(id INTEGER PRIMARY KEY CHECK(id=1),salt TEXT,digest TEXT);`)
    // Password-only installations choose a name after proving the existing password.
    if (
      !this.rows<{ name: string }>('PRAGMA table_info(admin)').some(
        (c) => c.name === 'username',
      )
    )
      this.db.exec('ALTER TABLE admin ADD COLUMN username TEXT')
    this.migrateDesign()
  }
  rows<T>(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).all(...args) as T[]
  }
  exec(sql: string, ...args: SQLInputValue[]) {
    return Number(this.db.prepare(sql).run(...args).lastInsertRowid)
  }
  transaction<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const r = fn()
      this.db.exec('COMMIT')
      return r
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
}
