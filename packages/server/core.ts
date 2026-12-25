import { randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'

export class Failure extends Error {
  constructor(publicCode: number, message: string) {
    super(message)
    this.code = publicCode
  }
  code: number
}
export const token = () => randomBytes(32).toString('base64url')
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const name = z.string().trim().min(1).max(64)
export const message = z.string().trim().min(1).max(2000)
export const status = z.enum(['open', 'resolved'])
export const path = z
  .string()
  .max(1500)
  .regex(/^\/(?!\/)[^#\\\x00-\x20]*$/)
  .refine((p) => {
    const base = 'https://example.org'
    if (!URL.canParse(p, base)) return false
    const u = new URL(p, base)
    for (const [k, v] of u.searchParams) {
      if (
        !/^(ficha|id|p|page|paged|post|product|producto|item|category|categoria|cat|tag|lang|locale|filter|sort|order|tab|view|variant|slug)$/.test(
          k,
        ) ||
        !/^[a-zA-Z0-9._~-]{1,100}$/.test(v)
      )
        return false
    }
    u.searchParams.sort()
    return u.origin === base && u.pathname + u.search === p
  })
import { design } from './design.ts'
export const input = z.object({
  request_id: z.string().uuid().optional(),
  design_change: design.optional(),
  url: path,
  page_title: z.string().max(512),
  body: message,
  website: z.literal('').optional(),
  breakpoint: z.enum(['desktop', 'tablet', 'mobile']),
  viewport: z.string().regex(/^\d{1,6}x\d{1,6}$/),
  component: z.string().max(300).default(''),
  anchor: z.object({
    selector: z.string().max(1000),
    xpath: z
      .string()
      .regex(/^(\/[a-zA-Z0-9_-]+\[\d+\])*$/)
      .max(1000),
    tag: z.string().regex(/^[\w-]{1,60}$/),
    text: z.string().max(500),
    rx: z.number().min(0).max(1),
    ry: z.number().min(0).max(1),
  }),
})
export const origin = z
  .string()
  .max(400)
  .url()
  .refine((v) => {
    if (!URL.canParse(v)) return false
    const u = new URL(v)
    return (
      (u.protocol === 'https:' ||
        (u.protocol === 'http:' &&
          ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname))) &&
      (v === u.origin || v === u.origin + '/')
    )
  }, 'Usa el origen de la web, sin rutas ni parámetros.')
  .transform((s) => new URL(s).origin)
export type Project = {
  inspect_enabled: number
  id: number
  name: string
  origin: string
}
export type Round = {
  id: number
  name: string
  project: number
  closed: number | null
}
export type Guest = {
  inspect: number
  id: number
  name: string
  round: number
  expires: number
  revoked: number
  project: number
}
export type Comment = {
  author: string
  author_type: string
  body: string
  created_at: string
}
export type Thread = Omit<
  z.infer<typeof input>,
  'body' | 'website' | 'request_id'
> & {
  id: number
  round: number
  number: number
  status: z.infer<typeof status>
  author: string
  created_at: string
  comments: Comment[]
}
export type Actor = {
  sessionId?: number
  canInspect?: boolean
  name: string
  type: 'guest' | 'team' | 'agent'
}
export const team: Actor = { name: 'Equipo', type: 'team' }

export type Bind = number | string | null
export const schema = `CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY,name TEXT NOT NULL,origin TEXT UNIQUE NOT NULL);
      CREATE TABLE IF NOT EXISTS rounds(id INTEGER PRIMARY KEY,project INTEGER REFERENCES projects,name TEXT NOT NULL,closed INTEGER);
      CREATE UNIQUE INDEX IF NOT EXISTS one_active ON rounds(project) WHERE closed IS NULL;
      CREATE TABLE IF NOT EXISTS guests(id INTEGER PRIMARY KEY,round INTEGER REFERENCES rounds,name TEXT NOT NULL,digest TEXT UNIQUE,expires INTEGER,revoked INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS threads(id INTEGER PRIMARY KEY,round INTEGER REFERENCES rounds,number INTEGER,url TEXT,page_title TEXT,breakpoint TEXT,viewport TEXT,component TEXT,anchor TEXT,author TEXT,created_at TEXT,status TEXT DEFAULT 'open', UNIQUE(round,number));
      CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,thread INTEGER REFERENCES threads,author TEXT,author_type TEXT,body TEXT,created_at TEXT);
      CREATE INDEX IF NOT EXISTS by_thread ON comments(thread);`
export abstract class ReviewStore {
  abstract rows<T>(sql: string, ...args: Bind[]): T[]
  abstract exec(sql: string, ...args: Bind[]): number
  abstract transaction<T>(fn: () => T): T
  migrateDesign() {
    for (const [table, column, definition] of [
      ['guests', 'inspect', 'INTEGER NOT NULL DEFAULT 0'],
      ['threads', 'design_change', 'TEXT'],
      ['threads', 'design_key', 'TEXT'],
      ['projects', 'inspect_enabled', 'INTEGER NOT NULL DEFAULT 0'],
    ]) {
      if (
        !this.rows<{ name: string }>('PRAGMA table_info(' + table + ')').some(
          (r) => r.name === column,
        )
      )
        this.exec(
          'ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + definition,
        )
    }
    this.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS by_design_key ON threads(design_key)',
    )
  }
  enableInspect(project: number, enabled: boolean) {
    this.transaction(() => {
      this.exec(
        'UPDATE projects SET inspect_enabled=? WHERE id=?',
        Number(enabled),
        project,
      )
      if (!enabled)
        this.exec(
          'UPDATE guests SET revoked=1 WHERE inspect=1 AND round IN (SELECT id FROM rounds WHERE project=?)',
          project,
        )
    })
  }
  projects() {
    return this.rows<Project>('SELECT * FROM projects ORDER BY id')
  }
  createProject(label: string, url: string) {
    return this.transaction(() => {
      if (this.projects().some((p) => p.origin === url))
        throw new Failure(409, 'Ya hay un proyecto para ese origen.')
      const id = this.exec(
        'INSERT INTO projects(name,origin) VALUES(?,?)',
        label,
        url,
      )
      this.newRound(id, 'Ronda 1')
      return id
    })
  }
  rounds(project: number) {
    return this.rows<Round>(
      'SELECT * FROM rounds WHERE project=? ORDER BY id DESC',
      project,
    )
  }
  newRound(project: number, label: string) {
    if (!this.projects().some((p) => p.id === project))
      throw new Failure(404, 'Proyecto desconocido.')
    if (this.rounds(project).some((r) => !r.closed))
      throw new Failure(409, 'Cierra la ronda activa antes de abrir otra.')
    return this.exec(
      'INSERT INTO rounds(project,name) VALUES(?,?)',
      project,
      label,
    )
  }
  active(round: number) {
    const row = this.rows<Round>(
      'SELECT * FROM rounds WHERE id=? AND closed IS NULL',
      round,
    )[0]
    if (!row) throw new Failure(409, 'Ronda cerrada o inexistente.')
    return row
  }
  close(round: number) {
    this.active(round)
    this.exec('UPDATE rounds SET closed=? WHERE id=?', Date.now(), round)
  }
  guests(round: number) {
    return this.rows<Omit<Guest, 'project'>>(
      'SELECT id,name,round,expires,revoked FROM guests WHERE round=? ORDER BY id DESC',
      round,
    )
  }
  invite(round: number, label: string, minutes: number, inspect = false) {
    const r = this.active(round)
    const secret = token()
    const id = this.exec(
      'INSERT INTO guests(round,name,digest,expires,inspect) VALUES(?,?,?,?,?)',
      round,
      label,
      hash(secret),
      Date.now() + minutes * 60000,
      Number(
        inspect &&
          this.projects().some((p) => p.id === r.project && p.inspect_enabled),
      ),
    )
    return {
      id,
      secret,
      origin: this.projects().find((p) => p.id === r.project)!.origin,
    }
  }
  revoke(id: number) {
    this.exec('UPDATE guests SET revoked=1 WHERE id=?', id)
  }
  guest(secret: string, origin: string) {
    const g = this.rows<Guest>(
      `SELECT g.inspect,g.id,g.round,g.name,g.expires,g.revoked,r.project FROM guests g JOIN rounds r ON r.id=g.round JOIN projects p ON r.project=p.id
      WHERE g.digest=? AND p.origin=? AND g.revoked=0 AND g.expires>? AND r.closed IS NULL`,
      hash(secret),
      origin,
      Date.now(),
    )[0]
    if (!g) throw new Failure(401, 'El enlace ha caducado o ya no está activo.')
    return g
  }
  threads(round: number, url?: string, id?: number) {
    const where =
      'round=?' + (url ? ' AND url=?' : '') + (id ? ' AND id=?' : '')
    const args = [round, ...(url ? [url] : []), ...(id ? [id] : [])]
    const data = this.rows<
      Omit<Thread, 'anchor' | 'comments' | 'design_change'> & {
        anchor: string
        design_change: string | null
      }
    >(
      'SELECT id,round,number,url,page_title,breakpoint,viewport,component,anchor,author,created_at,status,design_change FROM threads WHERE ' +
        where +
        ' ORDER BY number DESC',
      ...args,
    )
    const groups = new Map<number, Comment[]>()
    for (const { thread, ...c } of this.rows<Comment & { thread: number }>(
      `SELECT thread,author,author_type,body,created_at FROM comments WHERE thread IN (SELECT id FROM threads WHERE ${where}) ORDER BY id`,
      ...args,
    )) {
      if (!groups.has(thread)) groups.set(thread, [])
      groups.get(thread)!.push(c)
    }
    return data.map((t) => ({
      ...t,
      design_change: t.design_change
        ? design.parse(JSON.parse(t.design_change))
        : undefined,
      anchor: JSON.parse(t.anchor) as Thread['anchor'],
      comments: groups.get(t.id) ?? [],
    }))
  }
  thread(round: number, id: number) {
    const t = this.threads(round, undefined, id)[0]
    if (!t) throw new Failure(404, 'Comentario desconocido.')
    return t
  }
  add(
    round: number,
    raw: unknown,
    actor: Actor,
    when = new Date().toISOString(),
  ) {
    const data = input.parse(raw)
    if (data.design_change && !actor.canInspect)
      throw new Failure(403, 'Inspect')
    return this.transaction(() => {
      const active = this.active(round)
      if (
        data.design_change &&
        !this.projects().some(
          (p) => p.id === active.project && p.inspect_enabled,
        )
      )
        throw new Failure(403, 'Inspect')
      const draft = data.design_change?.draftId
      if (draft && !actor.sessionId) throw new Failure(403, 'Inspect')
      const key = draft
        ? hash(
            JSON.stringify([
              'draft',
              round,
              actor.sessionId,
              data.url,
              data.breakpoint,
              data.anchor.selector,
              draft,
            ]),
          )
        : data.design_change && data.request_id
          ? hash(JSON.stringify([round, actor.name, data]))
          : null
      if (key) {
        const prior = this.rows<{ id: number }>(
          'SELECT id FROM threads WHERE design_key=?',
          key,
        )[0]
        if (prior && draft) {
          const thread = this.thread(round, prior.id)
          if (
            thread.status !== 'open' ||
            thread.anchor.text !== data.anchor.text ||
            thread.component !== data.component
          )
            throw new Failure(409, 'Conflicto de diseño')
          this.exec(
            'UPDATE threads SET design_change=?,viewport=? WHERE id=?',
            JSON.stringify(data.design_change),
            data.viewport,
            prior.id,
          )
          this.exec(
            'UPDATE comments SET body=? WHERE id=(SELECT min(id) FROM comments WHERE thread=?)',
            data.body,
            prior.id,
          )
        }
        if (prior) return this.thread(round, prior.id)
      }
      const id = this.exec(
        `INSERT INTO threads(round,number,url,page_title,breakpoint,viewport,component,anchor,author,created_at,design_change,design_key)
      SELECT ?,coalesce(max(number),0)+1,?,?,?,?,?,?,?,?,?,? FROM threads WHERE round=?`,
        round,
        data.url,
        data.page_title,
        data.breakpoint,
        data.viewport,
        data.component,
        JSON.stringify(data.anchor),
        actor.name,
        when,
        data.design_change ? JSON.stringify(data.design_change) : null,
        key,
        round,
      )
      this.comment(id, data.body, actor, when)
      return this.thread(round, id)
    })
  }
  private comment(id: number, body: string, actor: Actor, when: string) {
    this.exec(
      'INSERT INTO comments(thread,author,author_type,body,created_at) VALUES(?,?,?,?,?)',
      id,
      actor.name,
      actor.type,
      message.parse(body),
      when,
    )
  }
  update(
    round: number,
    id: number,
    action: { body: string } | { status: 'open' | 'resolved' },
    actor: Actor,
  ) {
    return this.transaction(() => {
      this.active(round)
      this.thread(round, id)
      if ('body' in action)
        this.comment(id, action.body, actor, new Date().toISOString())
      else
        this.exec(
          'UPDATE threads SET status=? WHERE id=? AND round=?',
          status.parse(action.status),
          id,
          round,
        )
      const result = this.thread(round, id)
      if (actor.type === 'guest' && !actor.canInspect)
        delete result.design_change
      return result
    })
  }
}
