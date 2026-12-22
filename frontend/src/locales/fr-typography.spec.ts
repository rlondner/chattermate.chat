import { describe, it, expect } from 'vitest'
import { flattenKeys } from './parity'
import { findTypographyIssues, fixTypography } from './frTypography'

// Rule and exclusions are documented in ./frTypography.ts.
const fr = import.meta.glob('./fr/*.json', { eager: true, import: 'default' }) as Record<string, unknown>

describe('findTypographyIssues (detector)', () => {
  it('flags a regular space before : ? ! ; and inside guillemets', () => {
    expect(findTypographyIssues('Total :')).toHaveLength(1)
    expect(findTypographyIssues('Vraiment ?')).toHaveLength(1)
    expect(findTypographyIssues('Bravo !')).toHaveLength(1)
    expect(findTypographyIssues('a ; b')).toHaveLength(1)
    expect(findTypographyIssues('« titre »')).toHaveLength(2)
  })

  it('accepts no-break spaces and fixes bad ones', () => {
    expect(findTypographyIssues('Total :')).toEqual([])
    expect(findTypographyIssues('« titre »')).toEqual([])
    expect(fixTypography('Total : « x »')).toBe('Total : « x »')
  })

  it('does not flag times, ratios, URLs, entities or placeholders', () => {
    expect(findTypographyIssues('à 12:30')).toEqual([])
    expect(findTypographyIssues('ratio 1 : 2')).toEqual([])
    expect(findTypographyIssues('https://x')).toEqual([])
    expect(findTypographyIssues('close &times;')).toEqual([])
    expect(findTypographyIssues('{a ? b : c} et {{ x : y }}')).toEqual([])
    expect(findTypographyIssues('@:common.save')).toEqual([])
  })
})

describe('real fr locale files', () => {
  for (const [path, data] of Object.entries(fr)) {
    const file = path.split('/').pop()!
    it(`${file}: no regular space before : ? ! ; or inside « »`, () => {
      const offenders = Object.entries(flattenKeys(data))
        .filter(([, value]) => findTypographyIssues(value).length > 0)
        .map(([key, value]) => `${file} ${key}: ${JSON.stringify(value)}`)
      expect(offenders).toEqual([])
    })
  }
})
