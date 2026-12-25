import type { AstroIntegration } from 'astro'
export default function pautio(options?: {
  server?: string
  lang?: 'es' | 'en'
  components?: boolean
  enabled?: boolean
}): AstroIntegration
export function loader(server: string, lang?: 'es' | 'en'): string
export function annotate(source: string, file: string): Promise<string>
