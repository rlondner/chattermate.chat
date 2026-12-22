export type Locale = 'en' | 'fr'
export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'fr']

/** Accepts 'en', 'fr', 'FR', 'fr-CA', ...; anything else is null. */
export function normalizeLocale(value: unknown): Locale | null {
  if (typeof value !== 'string') return null
  const base = value.trim().toLowerCase().split(/[-_]/)[0]
  return (SUPPORTED_LOCALES as readonly string[]).includes(base) ? (base as Locale) : null
}

/** Order: user setting, cached choice, first supported browser language, else English. */
export function resolveLocale(input: {
  userLanguage?: string | null
  cached?: string | null
  browser?: readonly string[]
}): Locale {
  const fromUser = normalizeLocale(input.userLanguage)
  if (fromUser) return fromUser
  const fromCache = normalizeLocale(input.cached)
  if (fromCache) return fromCache
  for (const lang of input.browser ?? []) {
    const l = normalizeLocale(lang)
    if (l) return l
  }
  return 'en'
}

export function toApiLanguage(l: Locale): 'EN' | 'FR' {
  return l === 'fr' ? 'FR' : 'EN'
}
