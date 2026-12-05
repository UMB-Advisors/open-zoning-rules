// /llms.txt: built at build time from the pinned release (src/lanes/c/machine.ts).
import type { APIRoute } from 'astro'
import { llmsTxt } from '../lanes/c/machine'

export const GET: APIRoute = () => new Response(llmsTxt(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
