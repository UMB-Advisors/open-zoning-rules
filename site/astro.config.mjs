import { defineConfig, passthroughImageService } from 'astro/config'

// Static build served by a Cloudflare Worker (site/docs/brief.md, hosting deviation).
export default defineConfig({
  site: 'https://zoning.umbadvisors.com',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'directory' },
  image: { service: passthroughImageService() },
})
