// Vitest runs through Astro's Vite config, so tests can render .astro components (tests/components.test.ts).
import { getViteConfig } from 'astro/config'

export default getViteConfig({ test: { include: ['tests/**/*.test.ts'] } })
