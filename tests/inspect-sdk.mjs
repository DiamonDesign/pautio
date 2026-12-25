import { chromium } from 'playwright'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const dev of [true, false]) {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const result = await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {useControls} from '@pautio/astro/react'
      import {registerControls} from '@pautio/astro/controls'
      function App(){
        const values=useControls('Glow',{amount:{value:12,min:0,max:50},active:true,point:{x:1}})
        React.useEffect(()=>{window.ready=true},[])
        return React.createElement('main',null,String(values.amount))
      }
      window.app=createRoot(document.body.appendChild(document.createElement('div')))
      window.app.render(React.createElement(App))
      window.plain=registerControls('Plain',{size:6})
    `,
      },
      bundle: true,
      format: 'iife',
      define: {
        'import.meta.env.DEV': String(dev),
        'process.env.NODE_ENV': JSON.stringify(
          dev ? 'development' : 'production',
        ),
      },
      write: false,
    })
    await page.addScriptTag({ content: result.outputFiles[0].text })
    await page.waitForFunction(() => window.ready)
    assert.equal(await page.locator('main').innerText(), '12')
    assert.equal(
      await page.evaluate(() => window.PautioInspect?.controls.length ?? 0),
      dev ? 2 : 0,
    )
    if (dev) {
      await page.evaluate(() =>
        window.PautioInspect.controls
          .find((c) => c.name === 'Glow')
          .onChange({ amount: 17 }),
      )
      await page.waitForFunction(
        () => document.querySelector('main').textContent === '17',
      )
    }
    await page.evaluate(() => {
      window.app.unmount()
      window.plain.dispose()
    })
    assert.equal(
      await page.evaluate(() => window.PautioInspect?.controls.length ?? 0),
      0,
    )
    await page.close()
    console.log('PASS React and JS', dev ? 'development' : 'production')
  }
} finally {
  await browser.close()
}
