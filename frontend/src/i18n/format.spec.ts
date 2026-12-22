import { describe, it, expect, beforeEach } from 'vitest'
import { createI18n } from 'vue-i18n'
import { applyLocale } from './index'
import { formatDate, formatNumber, formatRelative } from './format'

describe('locale-aware formatting', () => {
  beforeEach(async () => {
    await applyLocale('en')
  })

  it('formats dates in the active locale and follows a language switch', async () => {
    const d = new Date('2026-12-22T15:04:00Z')
    const en = formatDate(d, 'long')
    await applyLocale('fr')
    const fr = formatDate(d, 'long')
    expect(fr).not.toBe(en)
    expect(fr).toContain('décembre')
    expect(en).toContain('December')
  })

  it('formats numbers per locale', async () => {
    expect(formatNumber(1234.5)).toBe('1,234.5')
    await applyLocale('fr')
    expect(formatNumber(1234.5)).toBe('1 234,5')
  })

  it('accepts Intl options for dates and numbers', () => {
    expect(formatDate('2026-12-22T12:00:00Z', { month: 'short', day: 'numeric', timeZone: 'UTC' })).toBe('Dec 22')
    expect(formatNumber(5, { minimumFractionDigits: 2 })).toBe('5.00')
  })

  it('returns an empty string for null, undefined and invalid input', () => {
    expect(formatDate(null as any)).toBe('')
    expect(formatDate(undefined as any)).toBe('')
    expect(formatDate('not a date')).toBe('')
    expect(formatNumber(null as any)).toBe('')
    expect(formatNumber(NaN)).toBe('')
    expect(formatRelative(null as any)).toBe('')
    expect(formatRelative('nope')).toBe('')
  })

  it('formats relative time in the active locale', async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600_000)
    expect(formatRelative(twoHoursAgo)).toBe('2 hours ago')
    await applyLocale('fr')
    expect(formatRelative(twoHoursAgo)).toBe('il y a 2 heures')
  })
})

describe('plurals and literal interpolation', () => {
  const make = (locale: 'en' | 'fr') =>
    createI18n({
      legacy: false,
      locale,
      messages: {
        en: { tickets: 'no tickets | {n} ticket | {n} tickets', greet: 'Hello {name}' },
        fr: { tickets: 'aucun ticket | {n} ticket | {n} tickets', greet: 'Bonjour {name}' },
      },
    }).global

  it('picks English forms for 0, 1 and 2', () => {
    const { t } = make('en')
    expect(t('tickets', 0)).toBe('no tickets')
    expect(t('tickets', 1)).toBe('1 ticket')
    expect(t('tickets', 2)).toBe('2 tickets')
  })

  it('treats 0 and 1 as singular in French', () => {
    const { t } = make('fr')
    expect(t('tickets', 0)).toBe('aucun ticket')
    expect(t('tickets', 1)).toBe('1 ticket')
    expect(t('tickets', 2)).toBe('2 tickets')
  })

  it('renders user data containing {x}, | and % literally', () => {
    expect(make('en').t('greet', { name: '{x}|%s' })).toBe('Hello {x}|%s')
    expect(make('fr').t('greet', { name: '{x}|%s' })).toBe('Bonjour {x}|%s')
  })
})
