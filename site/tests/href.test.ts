import { describe, expect, it } from 'vitest'
import { href } from '../src/lib/href'

describe('href', () => {
  it('builds every route with no trailing slash', () => {
    const all = [
      href.home(), href.pick(), href.jurisdiction('us-51107'), href.jurisdictionUse('us-51107', 'battery_storage'),
      href.district('us-51107', 'nb-con-rec'), href.use('datacenter'), href.state('VA'), href.source('us-12069-ord'),
      href.releases(), href.release('0.1.0'), href.about(), href.method(), href.corrections(), href.ai(),
      href.llms(), href.llmsFull(), href.sitemap(), href.robots(), href.download('cells.json'),
    ]
    expect(all).toEqual([
      '/', '/#pick', '/j/us-51107', '/j/us-51107/battery_storage',
      '/j/us-51107/d/nb-con-rec', '/use/datacenter', '/state/va', '/source/us-12069-ord',
      '/releases', '/releases/0.1.0', '/about', '/method', '/corrections', '/ai',
      '/llms.txt', '/llms-full.txt', '/sitemap.xml', '/robots.txt', '/downloads/v0.1.0/cells.json',
    ])
    for (const x of all) if (x !== '/') expect(x.endsWith('/')).toBe(false)
  })
  it('lowercases state codes', () => {
    expect(href.state('FL')).toBe('/state/fl')
  })
  it('links a cell to its district page anchor', () => {
    expect(href.cell({ jurisdiction_id: 'us-51107', districtSlug: 'r1', use_class: 'battery_storage' })).toBe('/j/us-51107/d/r1#battery_storage')
  })
  it('makes absolute URLs on the site origin', () => {
    expect(href.absolute('/j/us-51107')).toBe('https://zoning.umbadvisors.com/j/us-51107')
    expect(href.absolute('/')).toBe('https://zoning.umbadvisors.com/')
  })
})
