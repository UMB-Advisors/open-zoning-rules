import { defineConfig, passthroughImageService } from 'astro/config'
import { SITE } from './src/lib/config.ts'

// Static build served by a Cloudflare Worker (site/docs/brief.md, hosting deviation).
export default defineConfig({
  site: SITE,
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'directory' },
  image: { service: passthroughImageService() },
})
