import { describe, it, expect } from 'vitest'
import { normalizeLocale, resolveLocale, toApiLanguage, SUPPORTED_LOCALES } from './locale'

describe('normalizeLocale', () => {
  it.each([['en', 'en'], ['fr', 'fr'], ['FR', 'fr'], ['fr-FR', 'fr'], ['fr-CA', 'fr'], ['EN', 'en']])(
    '%s -> %s', (input, expected) => expect(normalizeLocale(input)).toBe(expected))
  it.each(['DE', '', 42, null, undefined, {}])('%s -> null', (input) =>
    expect(normalizeLocale(input)).toBeNull())
})

describe('resolveLocale', () => {
  it('user beats cached beats browser', () => {
    expect(resolveLocale({ userLanguage: 'EN', cached: 'fr', browser: ['fr'] })).toBe('en')
    expect(resolveLocale({ userLanguage: null, cached: 'fr', browser: ['en'] })).toBe('fr')
    expect(resolveLocale({ cached: null, browser: ['de', 'fr-CA'] })).toBe('fr')
  })
  it('unsupported values fall through to the next source then en', () => {
    expect(resolveLocale({ userLanguage: 'DE', cached: '', browser: ['fr-CA'] })).toBe('fr')
    expect(resolveLocale({ userLanguage: 'DE', cached: '', browser: ['de'] })).toBe('en')
    expect(resolveLocale({})).toBe('en')
  })
})

describe('toApiLanguage', () => {
  it('maps to API codes', () => {
    expect(toApiLanguage('en')).toBe('EN')
    expect(toApiLanguage('fr')).toBe('FR')
    expect(SUPPORTED_LOCALES).toEqual(['en', 'fr'])
  })
})
