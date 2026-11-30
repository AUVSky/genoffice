import { describe, expect, it } from 'vitest'
import {
  capStatPaths,
  matchesExtFamily,
  normalizeRecentQuery,
  STAT_PATHS_MAX,
} from '../src/main/recent-files'

describe('matchesExtFamily', () => {
  it('maps sidebar filter keys onto their extension families', () => {
    expect(matchesExtFamily('doc', 'docx')).toBe(true)
    expect(matchesExtFamily('docx', 'docx')).toBe(true)
    // legacy Word templates belong to the same family as .doc/.docx
    expect(matchesExtFamily('dot', 'docx')).toBe(true)
    expect(matchesExtFamily('ppt', 'pptx')).toBe(true)
    expect(matchesExtFamily('pptx', 'pptx')).toBe(true)
    expect(matchesExtFamily('markdown', 'md')).toBe(true)
    expect(matchesExtFamily('md', 'md')).toBe(true)
    expect(matchesExtFamily('json', 'md')).toBe(true)
    // .txt is its own Text type now, so the Markdown filter no longer pages it in
    expect(matchesExtFamily('txt', 'md')).toBe(false)
    expect(matchesExtFamily('txt', 'txt')).toBe(true)
    expect(matchesExtFamily('md', 'txt')).toBe(false)
    expect(matchesExtFamily('csv', 'xlsx')).toBe(true)
  })

  it('still matches exact extensions and rejects outsiders', () => {
    expect(matchesExtFamily('pdf', 'pdf')).toBe(true)
    expect(matchesExtFamily('xlsx', 'docx')).toBe(false)
    expect(matchesExtFamily('png', 'xlsx')).toBe(false)
    expect(matchesExtFamily('png', 'md')).toBe(false)
  })
})

/**
 * The three filter-family tables — the sidebar's EXT_FAMILY here, Home's
 * FILTER_FAMILY and the shell's SEARCH_EXT_FAMILY — are three copies of one
 * list. They drifted once already, and a filter that means different things in
 * two views of the same file list is its own bug, so the agreement is pinned
 * rather than left to review.
 */
describe('sidebar filter families agree with the other two', () => {
  const FAMILIES: ReadonlyArray<readonly [string, Record<string, readonly string[]>]> = [
    ['Home', { md: ['md', 'markdown', 'json'], txt: ['txt'] }],
    ['search', { md: ['md', 'markdown', 'json'], txt: ['txt'] }],
  ]

  it.each(FAMILIES)('matches the %s family for every text filter', (_name, family) => {
    for (const [filter, exts] of Object.entries(family)) {
      for (const ext of exts) expect(matchesExtFamily(ext, filter)).toBe(true)
    }
    // and neither filter leaks into the other
    expect(matchesExtFamily('txt', 'md')).toBe(false)
    expect(matchesExtFamily('md', 'txt')).toBe(false)
  })
})

describe('normalizeRecentQuery', () => {
  it('defaults offset/limit and normalizes the extension key', () => {
    expect(normalizeRecentQuery({ ext: '.XLSX ' })).toEqual({ offset: 0, limit: 50, ext: 'xlsx' })
    expect(normalizeRecentQuery({ offset: 3, limit: 500 })).toEqual({
      offset: 3,
      limit: 200,
    })
  })
})

describe('capStatPaths', () => {
  const paths = (n: number) => Array.from({ length: n }, (_, i) => `/f${i}.docx`)

  it('leaves a list at the cap untouched', () => {
    expect(capStatPaths(paths(0))).toEqual([])
    expect(capStatPaths(paths(STAT_PATHS_MAX - 1))).toHaveLength(STAT_PATHS_MAX - 1)
    expect(capStatPaths(paths(STAT_PATHS_MAX))).toHaveLength(STAT_PATHS_MAX)
  })

  it('truncates past the cap, keeping the first paths in order', () => {
    const capped = capStatPaths(paths(STAT_PATHS_MAX + 500))
    expect(capped).toHaveLength(STAT_PATHS_MAX)
    expect(capped[0]).toBe('/f0.docx')
    expect(capped.at(-1)).toBe(`/f${STAT_PATHS_MAX - 1}.docx`)
  })
})
