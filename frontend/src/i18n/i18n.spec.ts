import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { i18n, applyLocale, initI18n, primevueLocale } from './index'

describe('applyLocale', () => {
  beforeEach(async () => {
    localStorage.clear()
    await applyLocale('en')
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders French for keys present in fr and falls back to English otherwise', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    i18n.global.mergeLocaleMessage('en', { common: { englishOnlyProbe: 'English only' } })
    try {
      await applyLocale('fr')
      expect(i18n.global.t('common.save')).toBe('Enregistrer')
      expect(i18n.global.t('common.englishOnlyProbe')).toBe('English only')
      expect(document.documentElement.lang).toBe('fr')
      expect(primevueLocale.accept).toBe('Oui')
      expect(warn).toHaveBeenCalled()
    } finally {
      const en = i18n.global.getLocaleMessage('en') as { common: Record<string, string> }
      delete en.common.englishOnlyProbe
    }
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

  it('does not throw when localStorage.setItem throws', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded')
    })
    await expect(applyLocale('fr', { remember: true })).resolves.toBeUndefined()
    expect(i18n.global.locale.value).toBe('fr')
  })
})

describe('initI18n', () => {
  beforeEach(async () => {
    localStorage.clear()
    await applyLocale('en')
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
    vi.doUnmock('../locales/fr/common.json')
  })

  it('works when localStorage.getItem throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    await expect(initI18n()).resolves.toBeUndefined()
    expect(['en', 'fr']).toContain(i18n.global.locale.value)
  })

  it('resolves cached "DE" to a supported locale', async () => {
    localStorage.setItem('cm-locale', 'DE')
    await initI18n()
    expect(['en', 'fr']).toContain(i18n.global.locale.value)
  })

  it('resolves a garbage cached value to a supported locale', async () => {
    localStorage.setItem('cm-locale', '\u0000{garbage}')
    await initI18n()
    expect(['en', 'fr']).toContain(i18n.global.locale.value)
  })

  it('falls back to English when the French chunk fails, then retries later', async () => {
    vi.resetModules()
    vi.doMock('../locales/fr/common.json', () => {
      throw new Error('chunk load failed')
    })
    const mod = await import('./index')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    localStorage.setItem('cm-locale', 'fr')
    await expect(mod.initI18n()).resolves.toBeUndefined()
    expect(mod.i18n.global.locale.value).toBe('en')
    expect(document.documentElement.lang).toBe('en')

    // The rejection must not be cached: once the chunk is reachable, a retry loads French.
    vi.doUnmock('../locales/fr/common.json')
    await mod.applyLocale('fr')
    expect(mod.i18n.global.locale.value).toBe('fr')
    expect(mod.i18n.global.t('common.save')).toBe('Enregistrer')
  })
})
