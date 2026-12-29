import React, { useContext, useState, useLayoutEffect } from 'react'
const english = {
  'Proyecto nuevo': 'New project',
  Invitar: 'Invite',
  Enlaces: 'Links',
  Opciones: 'Options',
  'Nueva ronda': 'New round',
  'Cerrar ronda': 'Close round',
  Integración: 'Integration',
  'Enlace de revisión': 'Review link',
  Todos: 'All',
  Abiertos: 'Open',
  Resueltos: 'Resolved',
  Escritorio: 'Desktop',
  Móvil: 'Mobile',
  Tablet: 'Tablet',
  'Demo local': 'Local demo',
  'Configura tu panel': 'Set up your dashboard',
  'Acceso al panel': 'Sign in to your dashboard',
  'Los proyectos de ejemplo se guardan en una base de datos independiente.':
    'Sample projects are stored in a separate database.',
  'Crea una contraseña de 12 caracteres o más':
    'Create a password with at least 12 characters',
  Contraseña: 'Password',
  Usuario: 'Username',
  'Elige un usuario e introduce tu contraseña actual. Solo tendrás que hacerlo una vez.':
    'Choose a username and enter your existing password. You only need to do this once.',
  'Crear cuenta': 'Create account',
  Entrar: 'Sign in',
  Comentarios: 'Comments',
  Resuelto: 'Resolved',
  'Los comentarios de esta ronda aparecerán aquí.':
    'Comments on this round will appear here.',
  'No hay comentarios con este filtro.': 'No comments match this filter.',
  Volver: 'Back',
  Diseño: 'Design',
  'Todos los tamaños': 'All sizes',
  'Copiar cambios': 'Copy changes',
  'Activar Inspect': 'Enable Inspect',
  'Desactivar Inspect': 'Disable Inspect',
  'Ver en la web': 'View on site',
  'Ronda cerrada · Solo lectura': 'Round closed · Read only',
  'Escribe una respuesta…': 'Write a reply…',
  'Escribe una respuesta': 'Write a reply',
  'Enviar respuesta': 'Send reply',
  Reabrir: 'Reopen',
  Resolver: 'Resolve',
  Cerrar: 'Close',
  'Contenido para copiar': 'Text to copy',
  'Selecciona el texto y cópialo manualmente.':
    'Select the text and copy it manually.',
  Copiado: 'Copied',
  Copiar: 'Copy',
  Proyectos: 'Projects',
  'Cerrar sesión': 'Sign out',
  Ronda: 'Round',
  Cerrada: 'Closed',
  'Invitar a la primera revisión': 'Invite your first reviewer',
  'Tu primer proyecto': 'Your first project',
  'Añade una web para empezar la primera ronda de revisión.':
    'Add a website to start the first review round.',
  Proyecto: 'Project',
  'Instala el TGZ y añade la integración a astro.config.mjs.':
    'Install the TGZ and add the integration to astro.config.mjs.',
  'Servidor local. Los enlaces solo funcionan en este equipo.':
    'Local server. Links only work on this computer.',
  'Copia el enlace antes de cerrar. Quien lo tenga podrá leer y comentar en esta ronda.':
    'Copy the link before closing. Anyone with the link can read and comment on this round.',
  'Abrir revisión': 'Open review',
  'Todavía no hay invitaciones en esta ronda.':
    'No invitations yet for this round.',
  Revocado: 'Revoked',
  Inactivo: 'Inactive',
  Hasta: 'Expires',
  Revocar: 'Revoke',
  'Nombre del invitado': 'Guest name',
  Nombre: 'Name',
  'Origen de la web': 'Site origin',
  'Validez en días': 'Valid for (days)',
  'Generar enlace': 'Create link',
  Crear: 'Create',
  Equipo: 'Team',
  'Equipo · vista previa': 'Team · preview',
  'Acceso no autorizado.': 'Access denied. Check your password.',
  'Ruta desconocida.': 'Unknown route.',
  'Se esperaba JSON.': 'Expected JSON.',
  'Petición vacía.': 'Empty request.',
  'Petición demasiado grande.': 'Request too large.',
  'Inténtalo más tarde.': 'Try again later.',
  'Demasiadas peticiones. Espera un minuto.':
    'Too many requests. Wait a minute.',
  'Origen no autorizado.': 'Origin not allowed.',
  'Revisa los datos de la solicitud.': 'Check the details you entered.',
  'Error interno de Pautio.': 'Internal Pautio error.',
  'Usa el origen de la web que vas a revisar.':
    'Enter the origin of the site you want to review.',
  'Usa el origen HTTPS publicado.': 'Enter the published HTTPS origin.',
  'Ya hay un proyecto para ese origen.':
    'A project already exists for that origin.',
  'Proyecto desconocido.': 'Unknown project.',
  'Cierra la ronda activa antes de abrir otra.':
    'Close the current round before opening another.',
  'Ronda cerrada o inexistente.': 'This round is closed or does not exist.',
  'Comentario desconocido.': 'Comment not found.',
  'Demasiados intentos. Espera un minuto.': 'Too many attempts. Wait a minute.',
  'No se ha podido iniciar sesión.': 'Could not sign in.',
  'Vuelve a iniciar sesión.': 'Sign in again.',
  'Revisa los datos. Usa textos válidos y un origen sin ruta.':
    'Check the text and enter an origin without a path.',
  'No se pudo completar la operación.': 'Could not complete the request.',
  'Comprueba tu conexión e inténtalo de nuevo.':
    'Check your connection and try again.',
} as const
type Language = 'es' | 'en'
const preference = 'pautio_lang'
function initial(): Language {
  try {
    const saved = localStorage.getItem(preference)
    if (saved === 'es' || saved === 'en') return saved
  } catch {}
  return /^en(-|$)/i.test(navigator.language) ? 'en' : 'es'
}
const LanguageContext = React.createContext<{
  lang: Language
  change: (l: Language) => void
}>({ lang: 'es', change: () => {} })
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState(initial)
  useLayoutEffect(() => {
    document.documentElement.lang = lang
    document.title = lang === 'en' ? 'Pautio · Reviews' : 'Pautio · Revisiones'
  }, [lang])
  const change = (l: Language) => {
    setLang(l)
    try {
      localStorage.setItem(preference, l)
    } catch {}
  }
  return (
    <LanguageContext.Provider value={{ lang, change }}>
      {children}
    </LanguageContext.Provider>
  )
}
export function LanguagePicker() {
  const { lang, change } = useContext(LanguageContext)
  return (
    <select
      className="language"
      aria-label={lang === 'en' ? 'Language' : 'Idioma'}
      value={lang}
      onChange={(e) => change(e.target.value as Language)}
    >
      <option value="es" lang="es">
        ES
      </option>
      <option value="en" lang="en">
        EN
      </option>
    </select>
  )
}
export function useLanguage() {
  const { lang } = useContext(LanguageContext)
  const tr = (key: keyof typeof english) => (lang === 'en' ? english[key] : key)
  function errorText(message: string) {
    if (Object.hasOwn(english, message))
      return tr(message as keyof typeof english)
    return tr('No se pudo completar la operación.')
  }
  function when(iso: string) {
    const min = Math.floor((Date.now() - Date.parse(iso)) / 60000)
    if (min < 1) return lang === 'es' ? 'ahora' : 'now'
    const [count, unit] =
      min < 60
        ? [min, 'min']
        : min < 1440
          ? [Math.floor(min / 60), 'h']
          : [Math.floor(min / 1440), 'd']
    return lang === 'es'
      ? 'hace ' + count + ' ' + unit
      : count + ' ' + unit + ' ago'
  }
  const roundName = (name: string) =>
    lang === 'en' && name === 'Ronda 1' ? 'Round 1' : name
  return { lang, tr, when, errorText, roundName }
}
