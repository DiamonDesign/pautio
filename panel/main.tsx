import { LanguageProvider, LanguagePicker, useLanguage } from './language.tsx'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  LogOut,
  UserPlus,
  Ellipsis,
  ArrowUpRight,
  Link2,
  Check,
  CodeXml,
  Monitor,
  Tablet,
  Smartphone,
  SendHorizontal,
  CircleCheck,
  ChevronDown,
  X,
  Copy,
  ArrowLeft,
  RotateCcw,
} from 'lucide-react'
import type { Project, Round, Guest, Thread } from '../packages/server/store.ts'
import './styles.css'

type Data = {
  projects: Project[]
  project?: Project
  rounds: Round[]
  round?: Round
  guests: Omit<Guest, 'project'>[]
  threads: Thread[]
}
type Modal =
  | 'Proyecto nuevo'
  | 'Invitar'
  | 'Enlaces'
  | 'Opciones'
  | 'Nueva ronda'
  | 'Cerrar ronda'
  | 'Integración'
  | 'Enlace de revisión'
type Auth = { demo: boolean; setup: boolean; chooseUsername?: boolean }
type Filter = 'Todos' | 'Abiertos' | 'Resueltos'
const device = {
  desktop: 'Escritorio',
  mobile: 'Móvil',
  tablet: 'Tablet',
} as const

async function request(path: string, body?: object) {
  const r = await fetch('/admin/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + (sessionStorage.pauAdmin || ''),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw Error('Comprueba tu conexión e inténtalo de nuevo.')
  })
  if (r.status === 401 && path !== 'login') {
    sessionStorage.removeItem('pauAdmin')
    location.reload()
  }
  const json = await r.json()
  if (!r.ok) throw Error(json.message)
  return json
}
function Brand() {
  return (
    <strong className="brand">
      Pautio<span>.</span>
    </strong>
  )
}
function Login({
  auth,
  login,
}: {
  auth: Auth
  login: (pw: string, username: string) => void
}) {
  const { tr, lang } = useLanguage()
  return (
    <form
      className="login"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        login(
          String(fields.get('pass') || ''),
          String(fields.get('username') || ''),
        )
      }}
    >
      <div className="line">
        <Brand />
        <LanguagePicker />
      </div>
      <h2>
        {auth.demo
          ? tr('Demo local')
          : auth.setup
            ? tr('Configura tu panel')
            : tr('Acceso al panel')}
      </h2>
      {auth.chooseUsername && (
        <p>
          {tr(
            'Elige un usuario e introduce tu contraseña actual. Solo tendrás que hacerlo una vez.',
          )}
        </p>
      )}
      {!auth.demo && (
        <label>
          {tr('Usuario')}
          <input
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
            maxLength={64}
          />
        </label>
      )}
      {auth.demo ? (
        <p>
          {tr(
            'Los proyectos de ejemplo se guardan en una base de datos independiente.',
          )}
        </p>
      ) : (
        <label>
          {auth.setup
            ? tr('Crea una contraseña de 12 caracteres o más')
            : tr('Contraseña')}
          <input
            type="password"
            autoComplete={auth.setup ? 'new-password' : 'current-password'}
            name="pass"
            required
            minLength={12}
            maxLength={200}
          />
        </label>
      )}
      <button className="primary">
        {auth.setup ? tr('Crear cuenta') : tr('Entrar')}
      </button>
    </form>
  )
}
function Device({ t }: { t: Thread }) {
  const { tr } = useLanguage()
  const Icon = { desktop: Monitor, mobile: Smartphone, tablet: Tablet }[
    t.breakpoint
  ]
  return <Icon aria-label={tr(device[t.breakpoint])} />
}
function Inbox({
  threads,
  current,
  pick,
  filter,
  onFilter,
}: {
  threads: Thread[]
  current?: Thread
  pick: (t: Thread) => void
  filter: Filter
  onFilter: (v: Filter) => void
}) {
  const { tr, when } = useLanguage()
  return (
    <section className="inbox">
      <h2>
        {tr('Comentarios')} <span className="count">{threads.length}</span>
      </h2>
      <nav>
        {(['Todos', 'Abiertos', 'Resueltos'] as const).map((f) => (
          <button
            key={f}
            aria-pressed={f === filter}
            onClick={() => onFilter(f)}
          >
            {tr(f)}
          </button>
        ))}
      </nav>
      <div className="list">
        {threads.map((t) => (
          <button
            className="row"
            key={t.id}
            aria-current={current?.id === t.id}
            onClick={() => pick(t)}
          >
            <b>#{t.number}</b>
            <span>
              <strong>
                {t.design_change ? '◈ ' : ''}
                {t.comments[0].body}
              </strong>
              <small>
                {t.author} · {t.page_title || t.url}
              </small>
            </span>
            <time>{when(t.created_at)}</time>
            {t.status === 'resolved' && (
              <CircleCheck className="done" aria-label={tr('Resuelto')} />
            )}
            <Device t={t} />
          </button>
        ))}
        {!threads.length && (
          <p className="empty">
            {filter === 'Todos'
              ? tr('Los comentarios de esta ronda aparecerán aquí.')
              : tr('No hay comentarios con este filtro.')}
          </p>
        )}
      </div>
    </section>
  )
}
function Detail({
  t,
  closed,
  save,
  view,
  back,
}: {
  t: Thread
  closed: boolean
  save: (a: object) => Promise<boolean>
  view: () => void
  back: () => void
}) {
  const { tr, when } = useLanguage()
  const [body, setBody] = useState('')
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [t.comments.length])
  const done = t.status === 'resolved'
  return (
    <section className="detail">
      <div className="line">
        <button className="back" onClick={back} aria-label={tr('Volver')}>
          <ArrowLeft />
        </button>
        <h2>#{t.number}</h2>
        {!closed && (
          <button className="push" onClick={view}>
            {tr('Ver en la web')} <ArrowUpRight />
          </button>
        )}
      </div>
      <div className="meta" title={t.viewport}>
        <Device t={t} />
        {tr(device[t.breakpoint])}
        <i />
        <CodeXml />
        <span title={t.component + ' · ' + t.anchor.selector}>
          {t.component.split('/').pop() || t.anchor.tag}
        </span>
      </div>
      <div className="conversation" ref={log}>
        {t.design_change && (
          <section className="design">
            <b>
              {tr('Diseño')} ·{' '}
              {t.design_change.scope === 'all'
                ? tr('Todos los tamaños')
                : tr(device[t.breakpoint])}
            </b>
            {t.design_change.changes.map((c) => (
              <div key={c.property}>
                {c.property} {c.before} → {c.after}
              </div>
            ))}
            {t.design_change.drawing && <p>✎ {t.design_change.drawing.tool}</p>}
            <button
              onClick={() =>
                navigator.clipboard.writeText(JSON.stringify(t, null, 2))
              }
            >
              <Copy />
              {tr('Copiar cambios')}
            </button>
          </section>
        )}
        {t.comments.map((c, i) => (
          <div className="entry" key={i}>
            <b className={'avatar ' + c.author_type}>
              {c.author.charAt(0).toUpperCase()}
            </b>
            <div>
              <b>{c.author_type === 'team' ? tr('Equipo') : c.author}</b>{' '}
              <time>· &nbsp;{when(c.created_at)}</time>
              <p>{c.body}</p>
            </div>
          </div>
        ))}
      </div>
      {closed ? (
        <p>{tr('Ronda cerrada · Solo lectura')}</p>
      ) : (
        <form
          className="composer"
          onSubmit={async (e) => {
            e.preventDefault()
            if (body.trim() && (await save({ body }))) setBody('')
          }}
        >
          <div>
            <textarea
              placeholder={tr('Escribe una respuesta…')}
              aria-label={tr('Escribe una respuesta')}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              maxLength={2000}
            />
            <button
              className="send"
              disabled={!body.trim()}
              aria-label={tr('Enviar respuesta')}
            >
              <SendHorizontal />
            </button>
          </div>
          <button
            type="button"
            onClick={() => save({ status: done ? 'open' : 'resolved' })}
          >
            {done ? (
              <>
                <RotateCcw />
                {tr('Reabrir')}
              </>
            ) : (
              <>
                <Check />
                {tr('Resolver')}
              </>
            )}
          </button>
        </form>
      )}
    </section>
  )
}
function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const { tr } = useLanguage()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="line">
        <h2>{title}</h2>
        <button
          className="push plain"
          onClick={close}
          aria-label={tr('Cerrar')}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
function CopyBox({ value }: { value: string }) {
  const { tr } = useLanguage()
  const [copied, set] = useState(false)
  return (
    <>
      <textarea
        aria-label={tr('Contenido para copiar')}
        readOnly
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <button
        className="primary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            set(true)
          } catch {
            alert(tr('Selecciona el texto y cópialo manualmente.'))
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? tr('Copiado') : tr('Copiar')}
      </button>
    </>
  )
}
function App() {
  const { tr, lang, errorText, roundName } = useLanguage()
  const [auth, setAuth] = useState<Auth>()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState(''),
    [modal, show] = useState<Modal>(),
    [url, setUrl] = useState('')
  const [filter, setFilter] = useState<Filter>('Todos'),
    [selected, select] = useState<number>()
  const [detail, setDetail] = useState(false)
  const version = useRef(0),
    working = useRef(false)
  const project = data?.project,
    round = data?.round
  const threads = (data?.threads || []).filter(
    (t) =>
      filter === 'Todos' ||
      t.status === (filter === 'Abiertos' ? 'open' : 'resolved'),
  )
  const current = threads.find((t) => t.id === selected) ?? threads[0]
  async function run(fn: () => Promise<void>) {
    if (working.current) return false
    working.current = true
    setError('')
    try {
      await fn()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      working.current = false
    }
  }
  async function refresh(p = project?.id, r = round?.id, keep?: number) {
    const n = ++version.current
    const response = await request(
      'data?project=' + (p || 0) + '&round=' + (r || 0),
    )
    if (n === version.current) {
      if (response.project && response.round) {
        sessionStorage.pauProject = String(response.project.id)
        sessionStorage.pauRound = String(response.round.id)
      }
      setData(response)
      if (keep) select((prev) => prev ?? keep)
    }
  }
  async function login(pw: string, a: Auth, username = '') {
    sessionStorage.pauAdmin = (
      await request('login', { username, password: pw, setup: a.setup })
    ).key
    sessionStorage.removeItem('pauSignedOut')
    await refresh()
  }
  useEffect(() => {
    run(async () => {
      const a = await request('info')
      setAuth(a)
      if (sessionStorage.pauAdmin)
        await refresh(
          Number(sessionStorage.pauProject),
          Number(sessionStorage.pauRound),
        )
      else if (a.demo && !sessionStorage.pauSignedOut) await login('', a)
    })
  }, [])
  useEffect(() => {
    if (!data) return
    const check = () => {
      if (!document.hidden && !working.current)
        refresh(project?.id, round?.id, current?.id).catch((e) =>
          setError(e.message),
        )
    }
    const i = setInterval(check, 8000)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(i)
      window.removeEventListener('focus', check)
    }
  }, [project?.id, round?.id, current?.id, !!data])
  function reset() {
    select(undefined)
    setDetail(false)
    setFilter('Todos')
    show(undefined)
    setError('')
    setUrl('')
  }
  function change(p: number, r = 0) {
    reset()
    run(() => refresh(p, r))
  }
  const alertBox = error && (
    <button role="alert" className="alert" onClick={() => setError('')}>
      {errorText(error)}
      <X />
    </button>
  )
  if (!data)
    return (
      <>
        {auth && (
          <Login
            auth={auth}
            login={(pw, user) => run(() => login(pw, auth, user))}
          />
        )}
        {alertBox}
      </>
    )
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const b = Object.fromEntries(new FormData(e.currentTarget))
    run(async () => {
      if (modal === 'Proyecto nuevo') {
        const { id } = await request('projects', b)
        reset()
        await refresh(id, 0)
        show('Integración')
      }
      if (modal === 'Invitar') {
        const link = await request('invite', {
          ...b,
          days: Number(b.days),
          round: round?.id,
        })
        setUrl(link.url)
        show('Enlace de revisión')
        await refresh()
      }
      if (modal === 'Nueva ronda') {
        await request('rounds', { project: project?.id, ...b })
        reset()
        await refresh(project?.id, 0)
      }
      if (modal === 'Cerrar ronda') {
        await request('close', { round: round?.id })
        reset()
        await refresh()
      }
    })
  }
  return (
    <div className="shell">
      <aside>
        <Brand />
        <LanguagePicker />
        <div className="line">
          <h3>{tr('Proyectos')}</h3>
          <button
            className="push add"
            aria-label={tr('Proyecto nuevo')}
            onClick={() => show('Proyecto nuevo')}
          >
            <Plus />
          </button>
        </div>
        <div className="projects">
          {data.projects.map((p) => (
            <button
              key={p.id}
              aria-current={p.id === project?.id}
              onClick={() => change(p.id)}
            >
              <b>
                {p.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((s) => s[0])
                  .join('')
                  .toUpperCase()}
              </b>
              <span>{p.name}</span>
            </button>
          ))}
        </div>
        <button
          className="logout"
          aria-label={tr('Cerrar sesión')}
          onClick={() =>
            run(async () => {
              await request('logout', {})
              sessionStorage.removeItem('pauAdmin')
              sessionStorage.pauSignedOut = '1'
              location.reload()
            })
          }
        >
          <LogOut />
          {tr('Cerrar sesión')}
        </button>
      </aside>
      <main>
        {project && round ? (
          <>
            <header>
              <div>
                <h1>{project.name}</h1>
                <a href={project.origin} target="_blank" rel="noreferrer">
                  {new URL(project.origin).host} <ArrowUpRight />
                </a>
              </div>
              {!!project.inspect_enabled && !round.closed && (
                <button
                  className="plain push"
                  onClick={async () => {
                    const tab = window.open('about:blank', '_blank')
                    if (tab) tab.opener = null
                    try {
                      const link = await request('inspect', {
                        round: round.id,
                      })
                      if (tab) tab.location.replace(link.url)
                      else location.assign(link.url)
                    } catch (e) {
                      tab?.close()
                      alert(String(e))
                    }
                  }}
                >
                  Inspect
                </button>
              )}
              {!round.closed && (
                <button
                  className={
                    project.inspect_enabled ? 'primary' : 'primary push'
                  }
                  onClick={() => show('Invitar')}
                >
                  <UserPlus />
                  {tr('Invitar')}
                </button>
              )}
              <button
                className={'plain ' + (round.closed ? 'push' : '')}
                aria-label={tr('Opciones')}
                onClick={() => show('Opciones')}
              >
                <Ellipsis />
              </button>
            </header>
            <div className="round line">
              <div className="select">
                <select
                  aria-label={tr('Ronda')}
                  value={round.id}
                  onChange={(e) => change(project.id, +e.target.value)}
                >
                  {data.rounds.map((r) => (
                    <option key={r.id} value={r.id}>
                      {roundName(r.name)}
                      {r.closed ? ' · ' + tr('Cerrada') : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </div>
              <button className="push" onClick={() => show('Enlaces')}>
                <Link2 />
                {tr('Enlaces')}
              </button>
            </div>
            <div
              className={'workspace ' + (detail && current ? 'reading' : '')}
            >
              <Inbox
                threads={threads}
                current={current}
                pick={(t) => {
                  select(t.id)
                  setDetail(true)
                }}
                filter={filter}
                onFilter={(v) => {
                  select(undefined)
                  setFilter(v)
                }}
              />
              {current ? (
                <Detail
                  key={current.id}
                  t={current}
                  closed={!!round.closed}
                  back={() => setDetail(false)}
                  save={(a) =>
                    run(async () => {
                      await request('threads', {
                        round: round.id,
                        id: current.id,
                        ...a,
                      })
                      select(current.id)
                      await refresh()
                    })
                  }
                  view={() =>
                    run(async () => {
                      const tab = window.open('about:blank', '_blank')
                      if (tab) tab.opener = null
                      try {
                        const link = await request('view', {
                          round: round.id,
                          id: current.id,
                        })
                        if (tab) tab.location.replace(link.url)
                        else {
                          setUrl(link.url)
                          show('Enlace de revisión')
                        }
                      } catch (e) {
                        tab?.close()
                        throw e
                      }
                    })
                  }
                />
              ) : (
                <div className="empty side">
                  {!round.closed && !data.threads.length && (
                    <button onClick={() => show('Invitar')}>
                      <UserPlus />
                      {tr('Invitar a la primera revisión')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="empty first">
            <h1>{tr('Tu primer proyecto')}</h1>
            <p>
              {tr('Añade una web para empezar la primera ronda de revisión.')}
            </p>
            <button className="primary" onClick={() => show('Proyecto nuevo')}>
              <Plus />
              {tr('Proyecto nuevo')}
            </button>
          </div>
        )}
      </main>
      {!modal && alertBox}
      {modal && (
        <Dialog
          title={tr(modal)}
          close={() => {
            show(undefined)
            setError('')
            setUrl('')
          }}
        >
          {modal === 'Opciones' && (
            <>
              {project && (
                <button
                  onClick={async () => {
                    try {
                      await request('inspect-setting', {
                        project: project.id,
                        enabled: !project.inspect_enabled,
                      })
                      reset()
                      await refresh()
                    } catch (e) {
                      alert(String(e))
                    }
                  }}
                >
                  {project.inspect_enabled
                    ? tr('Desactivar Inspect')
                    : tr('Activar Inspect')}
                </button>
              )}
              <button onClick={() => show('Integración')}>
                <CodeXml />
                {tr('Integración')}
              </button>
              {!round?.closed && (
                <button onClick={() => show('Cerrar ronda')}>
                  {tr('Cerrar ronda')}
                </button>
              )}
              {!data.rounds.some((r) => !r.closed) && (
                <button onClick={() => show('Nueva ronda')}>
                  <Plus />
                  {tr('Nueva ronda')}
                </button>
              )}
            </>
          )}
          {modal === 'Integración' && (
            <>
              <p>
                {tr('Proyecto')} #{project?.id} · {project?.origin}
              </p>
              <p>
                {tr(
                  'Instala el TGZ y añade la integración a astro.config.mjs.',
                )}
              </p>
              <CopyBox
                value={
                  "import pautio from '@pautio/astro'\n\n// integrations\npautio({ server: '" +
                  location.origin +
                  "', lang: '" +
                  lang +
                  "' })"
                }
              />
              {location.hostname === '127.0.0.1' && (
                <p>
                  {tr(
                    'Servidor local. Los enlaces solo funcionan en este equipo.',
                  )}
                </p>
              )}
            </>
          )}
          {modal === 'Enlace de revisión' && (
            <>
              <p>
                {tr(
                  'Copia el enlace antes de cerrar. Quien lo tenga podrá leer y comentar en esta ronda.',
                )}
              </p>
              <CopyBox value={url} />
              <a href={url} target="_blank" rel="noreferrer">
                {tr('Abrir revisión')} <ArrowUpRight />
              </a>
            </>
          )}
          {modal === 'Enlaces' && (
            <>
              {!data.guests.length && (
                <p>{tr('Todavía no hay invitaciones en esta ronda.')}</p>
              )}
              {data.guests.map((g) => (
                <div key={g.id} className="line guest">
                  <div>
                    {g.name === 'Equipo · vista previa'
                      ? tr('Equipo · vista previa')
                      : g.name}
                    <small>
                      {g.revoked
                        ? tr('Revocado')
                        : round?.closed || g.expires < Date.now()
                          ? tr('Inactivo')
                          : tr('Hasta') +
                            ' ' +
                            new Date(g.expires).toLocaleString(lang)}
                    </small>
                  </div>
                  {!g.revoked && !round?.closed && g.expires > Date.now() && (
                    <button
                      className="push"
                      onClick={() =>
                        run(async () => {
                          await request('revoke', { id: g.id })
                          await refresh()
                        })
                      }
                    >
                      {tr('Revocar')}
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
          {[
            'Proyecto nuevo',
            'Invitar',
            'Nueva ronda',
            'Cerrar ronda',
          ].includes(modal) && (
            <form onSubmit={submit}>
              {modal !== 'Cerrar ronda' && (
                <label>
                  {modal === 'Invitar'
                    ? tr('Nombre del invitado')
                    : tr('Nombre')}
                  <input
                    autoFocus
                    required
                    name="name"
                    maxLength={64}
                    defaultValue={
                      modal === 'Nueva ronda'
                        ? tr('Ronda') + ' ' + (data.rounds.length + 1)
                        : ''
                    }
                  />
                </label>
              )}
              {modal === 'Proyecto nuevo' && (
                <label>
                  {tr('Origen de la web')}
                  <input
                    type="url"
                    required
                    name="origin"
                    placeholder={
                      lang === 'es'
                        ? 'https://ejemplo.com'
                        : 'https://example.com'
                    }
                  />
                </label>
              )}
              {modal === 'Invitar' && (
                <label>
                  {tr('Validez en días')}
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    name="days"
                    defaultValue={14}
                  />
                </label>
              )}
              {modal === 'Cerrar ronda' && (
                <p>
                  {lang === 'en' ? (
                    <>
                      All links for {roundName(round!.name)} will stop working.
                      Comments will remain read-only. This cannot be undone.
                    </>
                  ) : (
                    <>
                      Todos los enlaces de {round?.name} dejarán de funcionar.
                      Los comentarios se conservarán en modo de solo lectura. El
                      cierre es definitivo.
                    </>
                  )}
                </p>
              )}
              <button className="primary">
                {modal === 'Invitar'
                  ? tr('Generar enlace')
                  : modal === 'Cerrar ronda'
                    ? tr('Cerrar ronda')
                    : tr('Crear')}
              </button>
            </form>
          )}
          {alertBox}
        </Dialog>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>,
)
