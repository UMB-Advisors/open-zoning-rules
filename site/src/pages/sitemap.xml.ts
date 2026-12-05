// /sitemap.xml: built at build time from the pinned release (src/lanes/c/machine.ts).
import type { APIRoute } from 'astro'
import { sitemapXml } from '../lanes/c/machine'

export const GET: APIRoute = () => new Response(sitemapXml(), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
