# @pautio/astro · 0.7.1

Integración de Pautio para webs servidas desde la raíz de un origen. Requiere un servidor Pautio independiente. Cada origen se registra en el panel antes de generar la invitación.

```js
import { defineConfig } from 'astro/config'
import pautio from '@pautio/astro'

export default defineConfig({
  integrations: [
    pautio({ server: 'http://127.0.0.1:4320', lang: 'es', components: true })
  ]
})
```

La opción `components` añade rutas relativas a src en el HTML y está desactivada por defecto. Úsala en previsualizaciones. Se puede marcar un contenedor manualmente con `data-pau-component="Hero.astro"`. Evita incluir datos privados. Con `enabled: false` no se añade el cargador. El idioma admite es o en. En producción, usa HTTPS en ambos orígenes y comprueba la política CSP del sitio.

Probada con Astro 7.5.2 en modo estático y ClientRouter. No requiere adaptador SSR. Sin publicación en npm.

Cada instalación crea su propio usuario y contraseña. Los invitados acceden por enlace. `server` es la dirección de tu propio servidor Pautio, donde se guardan los comentarios. Crea el proyecto en el panel antes de invitar.

## Inspect

Los controles propios se registran en desarrollo. En React se usa el módulo opcional de React 18 o posterior.

```js
import { useControls } from '@pautio/astro/react'
function Card() {
  const { blur } = useControls('Tarjeta', {
    blur: { value: 4, min: 0, max: 24, step: 1, unit: 'px' },
  })
  return <article style={{ filter: 'blur(' + blur + 'px)' }}>Tarjeta</article>
}
```

En JavaScript se puede usar `registerControls(nombre, esquema, {ref, onChange})` de `@pautio/astro/controls`. Devuelve `values` y `dispose()`. En entornos sin `import.meta.env.DEV`, activa explícitamente el registro con `enabled: true` solo en desarrollo. El inspector completo requiere una sesión con permiso de diseño.

## Demo independiente

Para una página pública importa este módulo solo en el navegador. El contenedor debe tener altura y estar fuera del área editable. Las notas duran hasta recargar. El valor devuelto desmonta la demo y restaura la vista.

```js
import { mountInspect } from '@pautio/astro/embed'
const desmontar = mountInspect('#panel', {
  scope: '.portada', select: 'h1', theme: 'dark', tools: ['draw', 'rulers']
})
```
