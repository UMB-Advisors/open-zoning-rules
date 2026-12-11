// Every internal link on the site comes from here (build plan v0.4.1 section 1). No helper returns a
// trailing slash, except `home()`. State codes are lowercase in URLs.
import { RELEASE_VERSION, SITE } from './config'

export interface CellRef { jurisdiction_id: string; districtSlug: string; use_class: string }

export const href = {
  home: () => '/',
  /** The place x use index on the home page. */
  pick: () => '/#pick',
  jurisdiction: (jid: string) => `/j/${jid}`,
  jurisdictionUse: (jid: string, use: string) => `/j/${jid}/${use}`,
  district: (jid: string, slug: string) => `/j/${jid}/d/${slug}`,
  /** A cell's citable URL: its district page, anchored by use class. */
  cell: (c: CellRef) => `/j/${c.jurisdiction_id}/d/${c.districtSlug}#${c.use_class}`,
  use: (use: string) => `/use/${use}`,
  state: (st: string) => `/state/${st.toLowerCase()}`,
  source: (id: string) => `/source/${encodeURIComponent(id)}`,
  releases: () => '/releases',
  release: (version: string = RELEASE_VERSION) => `/releases/${version}`,
  about: () => '/about',
  method: () => '/method',
  corrections: () => '/corrections',
  ai: () => '/ai',
  llms: () => '/llms.txt',
  llmsFull: () => '/llms-full.txt',
  sitemap: () => '/sitemap.xml',
  robots: () => '/robots.txt',
  /** A release file as served by the copy step (scripts/copy-release.mjs). */
  download: (path: string, version: string = RELEASE_VERSION) => `/downloads/v${version}/${path}`,
  /** An absolute URL on the production origin, for canonical links, the sitemap and JSON-LD. */
  absolute: (path: string) => new URL(path, SITE).href,
}
