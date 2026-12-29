import express, {
  type Request,
  type Response,
  type NextFunction,
} from 'express'
import { scryptSync, timingSafeEqual } from 'node:crypto'
import { resolve } from 'node:path'
import { z } from 'zod'
import {
  Store,
  hash,
  token,
  Failure,
  name,
  origin,
  message,
  status,
  path,
  team,
  type Guest,
} from './store.ts'

const id = z.coerce.number().int().positive()
const folder = import.meta.dirname
export function appFor(db: Store, base: string, demo = false) {
  const app = express()
  const sessions = new Map<string, number>()
  const hits = new Map<string, { count: number; until: number }>()
  function limit(key: string, max: number) {
    const now = Date.now()
    if (hits.size > 1000)
      for (const [k, v] of hits) if (v.until < now) hits.delete(k)
    const hit = hits.get(key)
    if (!hit || hit.until < now) hits.set(key, { count: 1, until: now + 60000 })
    else if (++hit.count > max)
      throw new Failure(429, 'Demasiados intentos. Espera un minuto.')
  }
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    })
    if (req.headers.host !== new URL(base).host) return res.sendStatus(403)
    next()
  })
  app.use(
    '/widget',
    (req, res, next) => {
      res.set('Access-Control-Allow-Origin', '*')
      next()
    },
    express.static(resolve(folder, '../widget'), { index: false }),
  )
  app.use(express.json({ limit: '64kb' }))
  const admin = express.Router()
  app.use('/admin', admin)
  function login() {
    return db.rows<{ salt: string; digest: string; username: string | null }>(
      'SELECT salt,digest,username FROM admin WHERE id=1',
    )[0]
  }
  function credential(req: Request) {
    return hash(req.get('Authorization')?.replace(/^Bearer /, '') || '')
  }
  admin.use((req, res, next) => {
    if (
      req.method !== 'GET' &&
      (req.get('origin') !== base || !req.is('application/json'))
    )
      throw new Failure(403, 'Origen no autorizado.')
    next()
  })
  admin.get('/info', (_, res) => {
    const record = login()
    res.json({
      demo,
      setup: !demo && !record,
      chooseUsername: !demo && record?.username === null,
    })
  })
  admin.post('/login', (req, res) => {
    limit('login', 10)
    if (!demo) {
      const { username, password, setup } = z
        .object({
          username: z.string().trim().min(1).max(64).toLowerCase(),
          password: z.string().min(12).max(200),
          setup: z.boolean(),
        })
        .parse(req.body)
      const record = login()
      const salt = record?.salt ?? token()
      const key = scryptSync(password, salt, 64)
      if (!record && setup)
        db.exec(
          'INSERT INTO admin(id,salt,digest,username) VALUES(1,?,?,?)',
          salt,
          key.toString('hex'),
          username,
        )
      else if (
        !record ||
        setup ||
        !timingSafeEqual(key, Buffer.from(record.digest, 'hex')) ||
        (record.username !== null && record.username !== username)
      )
        throw new Failure(401, 'No se ha podido iniciar sesión.')
      else if (record.username === null) {
        const updated = db.db
          .prepare(
            'UPDATE admin SET username=? WHERE id=1 AND username IS NULL',
          )
          .run(username)
        if (!updated.changes)
          throw new Failure(401, 'No se ha podido iniciar sesión.')
      }
    }
    const key = token()
    for (const [k, v] of sessions) if (v < Date.now()) sessions.delete(k)
    sessions.set(hash(key), Date.now() + 8 * 3600000)
    res.json({ key })
  })
  admin.use((req, res, next) => {
    if ((sessions.get(credential(req)) ?? 0) <= Date.now())
      throw new Failure(401, 'Vuelve a iniciar sesión.')
    next()
  })
  admin.post('/logout', (req, res) => {
    sessions.delete(credential(req))
    res.json({})
  })
  admin.get('/data', (req, res) => {
    const projects = db.projects()
    const project =
      projects.find((p) => p.id === Number(req.query.project)) ?? projects[0]
    const rounds = project ? db.rounds(project.id) : []
    const r = rounds.find((r) => r.id === Number(req.query.round)) ?? rounds[0]
    res.json({
      projects,
      project,
      rounds,
      round: r,
      threads: r ? db.threads(r.id) : [],
      guests: r ? db.guests(r.id) : [],
    })
  })
  admin.post('/projects', (req, res) => {
    const url = origin.parse(req.body.origin)
    if (url === base)
      throw new Failure(400, 'Usa el origen de la web que vas a revisar.')
    res.json({ id: db.createProject(name.parse(req.body.name), url) })
  })
  admin.post('/rounds', (req, res) =>
    res.json({
      id: db.newRound(id.parse(req.body.project), name.parse(req.body.name)),
    }),
  )
  admin.post('/close', (req, res) => {
    db.close(id.parse(req.body.round))
    res.json({})
  })
  admin.post('/invite', (req, res) => {
    const b = z
      .object({ round: id, name, days: z.number().int().min(1).max(90) })
      .parse(req.body)
    const link = db.invite(b.round, b.name, b.days * 1440)
    res.json({ url: link.origin + '/#pautio=' + link.secret })
  })
  admin.post('/inspect-setting', (req, res) => {
    db.enableInspect(
      id.parse(req.body.project),
      z.boolean().parse(req.body.enabled),
    )
    res.json({})
  })
  admin.post('/inspect', (req, res) => {
    const link = db.invite(
      id.parse(req.body.round),
      'Equipo · Inspect',
      15,
      true,
    )
    res.json({ url: link.origin + '/#pautio=' + link.secret })
  })
  admin.post('/view', (req, res) => {
    const round = id.parse(req.body.round)
    const t = db.thread(round, id.parse(req.body.id))
    const link = db.invite(round, 'Equipo · vista previa', 15, true)
    res.json({
      url:
        link.origin +
        path.parse(t.url) +
        (t.url.includes('?') ? '&pau_focus=' : '?pau_focus=') +
        t.id +
        '#pautio=' +
        link.secret,
    })
  })
  admin.post('/revoke', (req, res) => {
    db.revoke(id.parse(req.body.id))
    res.json({})
  })
  admin.post('/threads', (req, res) => {
    const data = z
      .union([z.object({ body: message }), z.object({ status })])
      .parse(req.body)
    res.json(
      db.update(id.parse(req.body.round), id.parse(req.body.id), data, team),
    )
  })
  const api = express.Router()
  app.use('/review', api)
  api.use((req, res, next) => {
    const from = req.get('Origin')
    if (!from || !db.projects().some((p) => p.origin === from))
      throw new Failure(403, 'Origen no autorizado.')
    res.vary('Origin')
    res.set({
      'Access-Control-Allow-Origin': from,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    })
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    const g = db.guest(
      (req.get('authorization') || '').replace(/^Bearer /, ''),
      from,
    )
    res.locals.g = g
    if (req.method === 'POST') limit('guest-' + g.id, 45)
    next()
  })
  const actor = (g: Guest) => ({
    canInspect: g.inspect === 1,
    type: 'guest' as const,
    name: g.name,
  })
  api.get('/boot', (_, res) => {
    const g = res.locals.g
    res.json({ round: db.active(g.round), actor: actor(g) })
  })
  api.get('/threads', (req, res) => {
    const { round } = res.locals.g
    const url = path.parse(req.query.url)
    const count = db.rows<{ n: number }>(
      "SELECT count(*) n FROM threads WHERE round=? AND url<>? AND status='open'",
      round,
      url,
    )[0].n
    res.json({
      threads: db
        .threads(round, url)
        .map((t) =>
          res.locals.g.inspect ? t : { ...t, design_change: undefined },
        ),
      other_pages: count,
    })
  })
  db.db.exec(
    'CREATE TABLE IF NOT EXISTS mcp_heartbeat (project INTEGER PRIMARY KEY, seen INTEGER NOT NULL)',
  )
  function webhookUrl() {
    try {
      const u = new URL(process.env.PAUTIO_WEBHOOK || '')
      if (
        u.username ||
        u.password ||
        !(
          u.protocol === 'https:' ||
          (u.protocol === 'http:' &&
            ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))
        )
      )
        return null
      return u
    } catch {
      return null
    }
  }
  const webhookAllowed = (project: number) =>
    !process.env.PAUTIO_WEBHOOK_PROJECT ||
    Number(process.env.PAUTIO_WEBHOOK_PROJECT) === project
  async function sendDesigns(
    round: number,
    page: string,
    single?: ReturnType<Store['add']>,
  ) {
    const url = webhookUrl()
    if (!url || !webhookAllowed(db.active(round).project))
      throw new Failure(503, 'Webhook no configurado')
    const notes = single
      ? [single]
      : db
          .threads(round, page)
          .filter((t) => t.status === 'open' && t.design_change)
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'pautio', page, notes }),
    })
    if (!response.ok) throw new Failure(502, 'Webhook no disponible')
    return notes.length
  }
  api.get('/integrations', (_req, res) => {
    const g = res.locals.g
    if (!g.inspect) throw new Failure(403, 'Inspect')
    const project = db.active(g.round).project
    const heartbeat = db.rows<{ seen: number }>(
      'SELECT seen FROM mcp_heartbeat WHERE project=?',
      project,
    )[0]
    res.json({
      mcp: !!heartbeat && heartbeat.seen > Date.now() - 30000,
      webhook: !!webhookUrl() && webhookAllowed(project),
      automatic:
        !!webhookUrl() &&
        webhookAllowed(project) &&
        process.env.PAUTIO_WEBHOOK_AUTO === '1',
      project,
    })
  })
  api.post('/integrations/send', async (req, res, next) => {
    try {
      const g = res.locals.g
      if (!g.inspect) throw new Failure(403, 'Inspect')
      const page = path.parse(req.body.url)
      res.json({ count: await sendDesigns(g.round, page) })
    } catch (e) {
      next(e)
    }
  })
  api.post('/threads', (req, res) => {
    const g = res.locals.g
    const thread = db.add(g.round, req.body, { ...actor(g), sessionId: g.id })
    res.json(thread)
    if (
      thread.design_change &&
      process.env.PAUTIO_WEBHOOK_AUTO === '1' &&
      webhookUrl() &&
      webhookAllowed(db.active(g.round).project)
    )
      void sendDesigns(g.round, thread.url, thread).catch(() => {})
  })
  for (const action of ['comments', 'status']) {
    api.post('/threads/:id/' + action, (req, res) => {
      const g = res.locals.g
      const data =
        action === 'comments'
          ? { body: message.parse(req.body.body) }
          : { status: status.parse(req.body.status) }
      res.json(db.update(g.round, id.parse(req.params.id), data, actor(g)))
    })
  }
  api.post('/guest/logout', (_, res) => res.json({}))
  app.use(express.static(resolve(folder, '../../panel/dist')))
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof Failure)
      return res.status(err.code).json({ message: err.message })
    if (err instanceof z.ZodError || err instanceof SyntaxError)
      return res.status(400).json({
        message: 'Revisa los datos. Usa textos válidos y un origen sin ruta.',
      })
    if ((err as { status: number }).status === 413)
      return res.status(413).json({ message: 'Petición demasiado grande.' })
    console.error(err instanceof Error ? err.name : 'Error interno')
    res.status(500).json({ message: 'No se pudo completar la operación.' })
  })
  return app
}
