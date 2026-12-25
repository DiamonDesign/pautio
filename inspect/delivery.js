function inspectDelivery({ settings, add, btn, l, open }) {
  const area = add(settings, 'details', '', 'ix-delivery')
  add(area, 'summary', l('Exportar y enviar', 'Export and send'))
  btn(
    area,
    l('Descargar JSON', 'Download JSON'),
    () => {
      const blob = new Blob(
        [
          JSON.stringify(
            { source: 'pautio', page: pageUrl(), notes: open },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      )
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'pautio.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    },
    'ix-json',
  )
  if (PAGE.sandbox) return
  const label = add(area, 'div', 'MCP …', 'ix-mcp')
  const wp = typeof apiUrl === 'function'
  const output = add(area, 'textarea')
  output.readOnly = true
  output.setAttribute('aria-label', 'MCP')
  output.style.width = '100%'
  const copy = (title, value) =>
    btn(area, title, async () => {
      try {
        await navigator.clipboard.writeText(value())
        showToast(l('Copiado', 'Copied'))
      } catch {
        output.value = value()
        output.select()
      }
    })
  copy(
    l('Copiar configuración MCP', 'Copy MCP configuration'),
    () => output.value,
  )
  copy(l('Copiar instrucción «pa»', 'Copy “pa” instruction'), () =>
    l(
      'Cuando escriba «pa», consulta con MCP las propuestas abiertas de Pautio de este proyecto. Verifica el elemento, aplica los cambios autorizados y prueba el resultado. Responde y resuelve solo las propuestas verificadas si tienes permiso.',
      'When I type “pa”, read this project’s open Pautio proposals via MCP. Verify targets, apply authorized edits and test. Reply to and resolve only verified proposals if permitted.',
    ),
  )
  const send = btn(
    area,
    'Webhook',
    async () => {
      send.disabled = true
      try {
        const r = await api('POST', 'integrations/send', { url: pageUrl() })
        showToast(l('Enviadas ', 'Sent ') + r.count)
      } catch (e) {
        showToast(e.message)
      } finally {
        send.disabled = false
      }
    },
    'ix-webhook',
  )
  send.disabled = true
  let timer
  async function check() {
    clearTimeout(timer)
    if (!area.open || !area.isConnected) return
    try {
      const data = await api('GET', 'integrations')
      label.textContent =
        'MCP ' +
        (data.mcp
          ? l('● activo recientemente', '● recently active')
          : l('○ sin actividad reciente', '○ no recent activity'))
      label.style.color = data.mcp ? '#88edbc' : ''
      output.value = wp
        ? apiUrl('mcp')
        : 'claude mcp add pautio -e PAUTIO_PROJECT=' +
          Number(data.project) +
          ' -- node packages/mcp/index.ts'
      send.textContent = !data.webhook
        ? l('Webhook sin configurar', 'Webhook not configured')
        : l('Enviar al webhook', 'Send to webhook') +
          (data.automatic ? ' · Auto' : '')
      send.disabled = !data.webhook || !open.length
    } catch {
      label.textContent = l('Estado no disponible', 'Status unavailable')
    }
    if (area.open && area.isConnected) timer = setTimeout(check, 12000)
  }
  area.ontoggle = check
}
