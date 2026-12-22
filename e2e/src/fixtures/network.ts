import type { BrowserContext } from '@playwright/test'

/**
 * Everything off the local stack — fonts, analytics, geo-IP lookups, CDNs. No
 * journey depends on them, and blocking them keeps runs hermetic: nothing leaves
 * the machine, and an outage elsewhere can't fail a test. Text still renders
 * with fallback fonts.
 */
const OFF_STACK = /^https?:\/\/(?!(127\.0\.0\.1|localhost)[:/])/

export async function blockThirdParty(context: BrowserContext): Promise<void> {
  await context.route(OFF_STACK, (route) => route.abort())
}

/**
 * The dashboard speaks English in every test: the locale cache is seeded before
 * any page loads, so login-page and signed-in specs alike read the same labels.
 * Only when absent, so a language a test picks survives its own reloads.
 */
export async function seedEnglish(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    if (localStorage.getItem('cm-locale') === null) localStorage.setItem('cm-locale', 'en')
  })
}
