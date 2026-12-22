import { describe, it, expect, beforeEach } from 'vitest'
import { i18n, applyLocale, primevueLocale } from './index'

describe('applyLocale', () => {
  beforeEach(async () => {
    localStorage.clear()
    await applyLocale('en')
  })

  it('renders French for keys present in fr and falls back to English otherwise', async () => {
    await applyLocale('fr')
    expect(i18n.global.t('common.save')).toBe('Enregistrer')
    // Only in the English catalog
    expect(i18n.global.t('common.englishOnlyProbe')).toBe('English only')
    expect(document.documentElement.lang).toBe('fr')
    expect(primevueLocale.accept).toBe('Oui')
  })

  it('restores English and the PrimeVue English locale', async () => {
    await applyLocale('fr')
    await applyLocale('en')
    expect(i18n.global.t('common.save')).toBe('Save')
    expect(document.documentElement.lang).toBe('en')
    expect(primevueLocale.accept).toBe('Yes')
  })

  it('writes cm-locale only when remember is true', async () => {
    await applyLocale('fr')
    expect(localStorage.getItem('cm-locale')).toBeNull()
    await applyLocale('fr', { remember: true })
    expect(localStorage.getItem('cm-locale')).toBe('fr')
  })
})
