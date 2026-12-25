import { appFor } from './app.ts'
import { databasePath, Store, origin } from './store.ts'
const port = Number(process.env.PORT ?? 4320)
const base = origin.parse(
  process.env.PAUTIO_ORIGIN ?? 'http://127.0.0.1:' + port,
)
const store = new Store(databasePath())
if (base.startsWith('https:') && !store.rows('SELECT id FROM admin').length)
  throw Error('Crea la contraseña en local antes de exponer el panel.')
appFor(store, base).listen(port, '127.0.0.1', () =>
  console.log('Pautio · ' + base),
)
