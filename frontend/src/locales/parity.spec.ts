import { describe, it, expect } from 'vitest'
import { compareLocales, flattenKeys, placeholders } from './parity'

const en = import.meta.glob('./en/*.json', { eager: true, import: 'default' }) as Record<string, unknown>
const fr = import.meta.glob('./fr/*.json', { eager: true, import: 'default' }) as Record<string, unknown>

describe('compareLocales (detector)', () => {
  it('reports no problems for matching catalogs', () => {
    expect(compareLocales({ a: 'Hi {name}', b: { c: 'x' } }, { a: 'Salut {name}', b: { c: 'y' } })).toEqual([])
  })

  it('detects missing keys, extra keys and placeholder mismatches', () => {
    const problems = compareLocales(
      { a: 'Hi {name}', only: 'en' },
      { a: 'Salut {nom}', extra: 'fr' },
    )
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('missing in fr: only'),
        expect.stringContaining('missing in en: extra'),
        expect.stringContaining('placeholder mismatch for a'),
      ]),
    )
  })

  it('flattens nested keys and extracts placeholders', () => {
    expect(flattenKeys({ a: { b: 'x {n}' } })).toEqual({ 'a.b': 'x {n}' })
    expect(placeholders('{n} of {total} {n}')).toEqual(['n', 'total'])
  })
})

describe('real locale files', () => {
  const names = (m: Record<string, unknown>) => Object.keys(m).map((p) => p.split('/').pop()!).sort()

  it('has the same files in en and fr', () => {
    expect(names(fr)).toEqual(names(en))
  })

  for (const path of Object.keys(en)) {
    const file = path.split('/').pop()!
    it(`${file}: identical keys and placeholders`, () => {
      const frEntry = fr[`./fr/${file}`]
      expect(frEntry, `fr/${file} exists`).toBeDefined()
      expect(compareLocales(en[path] as object, frEntry as object)).toEqual([])
    })
  }
})
