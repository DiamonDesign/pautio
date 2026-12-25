import { defineConfig } from 'astro/config'
import pautio from '@pautio/astro'
export default defineConfig({
  integrations: [
    pautio({
      server: process.env.PAUTIO_ORIGIN || 'http://127.0.0.1:4319',
      components: true,
    }),
  ],
})
