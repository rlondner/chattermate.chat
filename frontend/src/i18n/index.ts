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
  frLoaded ??= Promise.all(
    Object.entries(frLoaders).map(async ([path, load]) => {
      const name = path.split('/').pop()!.replace('.json', '')
      i18n.global.mergeLocaleMessage('fr', { [name]: await load() })
    }),
  ).then(() => undefined)
  return frLoaded
}

export async function applyLocale(locale: Locale, opts: { remember?: boolean } = {}): Promise<void> {
  if (locale === 'fr') await loadFrench()
  i18n.global.locale.value = locale
  document.documentElement.lang = locale
  Object.assign(primevueLocale, locale === 'fr' ? primevueFr : primevueEn)
  if (opts.remember) localStorage.setItem(LOCALE_STORAGE_KEY, locale)
}

export async function initI18n(): Promise<void> {
  const cached = localStorage.getItem(LOCALE_STORAGE_KEY)
  const locale = resolveLocale({ cached, browser: navigator.languages ?? [] })
  await applyLocale(locale)
}

export { normalizeLocale }
