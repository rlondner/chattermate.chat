import { createI18n } from 'vue-i18n'
import { reactive } from 'vue'
import en from '@/locales/en/common.json'
import { normalizeLocale, resolveLocale, type Locale } from './locale'
import { primevueEn, primevueFr } from './primevue-fr'

export const LOCALE_STORAGE_KEY = 'cm-locale'

const verbose = import.meta.env.DEV || import.meta.env.MODE === 'test'

// English is eager (source of truth and fallback); French loads on demand.
export const i18n = createI18n<[{ common: typeof en }], Locale, false>({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  missingWarn: verbose,
  fallbackWarn: verbose,
  messages: { en: { common: en }, fr: { common: {} as typeof en } },
})

/** Reactive PrimeVue locale; hand it to PrimeVue's config when that is installed. */
export const primevueLocale = reactive({ ...primevueEn })

const frLoaders = import.meta.glob('../locales/fr/*.json', { import: 'default' }) as Record<
  string,
  () => Promise<Record<string, unknown>>
>

let frLoaded: Promise<void> | null = null
function loadFrench(): Promise<void> {
  if (!frLoaded) {
    frLoaded = Promise.all(
      Object.entries(frLoaders).map(async ([path, load]) => {
        const name = path.split('/').pop()!.replace('.json', '')
        i18n.global.mergeLocaleMessage('fr', { [name]: await load() })
      }),
    )
      .then(() => undefined)
      .catch((err) => {
        frLoaded = null // allow a later retry
        throw err
      })
  }
  return frLoaded
}

/** Applies a locale. French load failures reject (callers decide); storage failures never throw. */
export async function applyLocale(locale: Locale, opts: { remember?: boolean } = {}): Promise<void> {
  if (locale === 'fr') await loadFrench()
  i18n.global.locale.value = locale
  document.documentElement.lang = locale
  Object.assign(primevueLocale, locale === 'fr' ? primevueFr : primevueEn)
  if (opts.remember) {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    } catch {
      // storage unavailable or full: simply not remembered
    }
  }
}

export async function initI18n(): Promise<void> {
  let cached: string | null = null
  try {
    cached = localStorage.getItem(LOCALE_STORAGE_KEY)
  } catch {
    // storage disabled: no cached value
  }
  let browser: readonly string[] = []
  try {
    browser = navigator.languages ?? []
  } catch {
    // ignore
  }
  const locale = resolveLocale({ cached, browser })
  try {
    await applyLocale(locale)
  } catch (err) {
    console.error('[i18n] failed to load locale, falling back to English', err)
    await applyLocale('en')
  }
}

export { normalizeLocale }
