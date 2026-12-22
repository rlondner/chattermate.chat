import { createI18n } from 'vue-i18n'
import { reactive } from 'vue'
import enCommon from '@/locales/en/common.json'
import enNav from '@/locales/en/nav.json'
import enErrors from '@/locales/en/errors.json'
import enAuth from '@/locales/en/auth.json'
import enSetup from '@/locales/en/setup.json'
import enUser from '@/locales/en/user.json'
import enWordpress from '@/locales/en/wordpress.json'
import enInbox from '@/locales/en/inbox.json'
import enNotifications from '@/locales/en/notifications.json'
import enPwa from '@/locales/en/pwa.json'
import enTickets from '@/locales/en/tickets.json'
import enAgents from '@/locales/en/agents.json'
import enAgentCustomization from '@/locales/en/agentCustomization.json'
import enAgentActions from '@/locales/en/agentActions.json'
import enAgentTools from '@/locales/en/agentTools.json'
import enAiSetup from '@/locales/en/aiSetup.json'
import enHumanAgents from '@/locales/en/humanAgents.json'
import enWorkflow from '@/locales/en/workflow.json'
import enKnowledge from '@/locales/en/knowledge.json'
import enFaq from '@/locales/en/faq.json'
import enAnalytics from '@/locales/en/analytics.json'
import enPeople from '@/locales/en/people.json'
import enPlans from '@/locales/en/plans.json'
import enSettings from '@/locales/en/settings.json'
import enWidgetApps from '@/locales/en/widgetApps.json'
import enJira from '@/locales/en/jira.json'
import enIntegrations from '@/locales/en/integrations.json'
import { normalizeLocale, resolveLocale, type Locale } from './locale'
import { primevueEn, primevueFr } from './primevue-fr'

export const LOCALE_STORAGE_KEY = 'cm-locale'

const verbose = import.meta.env.DEV || import.meta.env.MODE === 'test'

// English is eager (source of truth and fallback); French loads on demand.
// Each area adds its message file here and nothing else: the French loader
// below merges every locales/fr/*.json by file name.
const en = {
  common: enCommon,
  nav: enNav,
  errors: enErrors,
  auth: enAuth,
  setup: enSetup,
  user: enUser,
  wordpress: enWordpress,
  inbox: enInbox,
  notifications: enNotifications,
  pwa: enPwa,
  tickets: enTickets,
  agents: enAgents,
  agentCustomization: enAgentCustomization,
  agentActions: enAgentActions,
  agentTools: enAgentTools,
  aiSetup: enAiSetup,
  humanAgents: enHumanAgents,
  workflow: enWorkflow,
  knowledge: enKnowledge,
  faq: enFaq,
  analytics: enAnalytics,
  people: enPeople,
  plans: enPlans,
  settings: enSettings,
  widgetApps: enWidgetApps,
  jira: enJira,
  integrations: enIntegrations,
}
type Messages = typeof en

export const i18n = createI18n<[Messages], Locale, false>({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  missingWarn: verbose,
  fallbackWarn: verbose,
  messages: { en, fr: {} as Messages },
  // French treats 0 and 1 as singular ("0 non lu"); vue-i18n's default makes 0 plural
  pluralRules: { fr: (choice: number, choicesLength: number) => (choicesLength === 2 ? (choice >= 2 ? 1 : 0) : choice ? Math.min(choice, 2) : 0) },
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

let applySeq = 0
const isLatestApply = (seq: number) => seq === applySeq

/**
 * Applies a locale. French load failures reject (callers decide); storage failures never throw.
 * Last call wins: if a newer call starts while the French chunk loads, this one applies nothing.
 */
export async function applyLocale(locale: Locale, opts: { remember?: boolean } = {}): Promise<void> {
  const seq = ++applySeq
  if (locale === 'fr') await loadFrench()
  if (!isLatestApply(seq)) return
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
