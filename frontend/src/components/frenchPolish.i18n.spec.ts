import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { flushPromises, mount, config } from '@vue/test-utils'
import { i18n, applyLocale } from '@/i18n'
import HelpCenterPublic from '@/components/faq/HelpCenterPublic.vue'
import { WINDOW_PRESETS } from '@/composables/useWindowSize'

config.global.plugins = [...(config.global.plugins ?? []), i18n]
const t = (key: string, params: Record<string, unknown> = {}, count?: number) =>
  count === undefined ? i18n.global.t(key, params) : i18n.global.t(key, params, count)

beforeEach(() => applyLocale('en'))
afterEach(() => applyLocale('en'))

describe('French polish: plural agreement', () => {
  it('splits "1 admin · 1 agent" into proper plural forms', async () => {
    await applyLocale('fr')
    expect(t('settings.organization.stats.adminCount', { count: 0 }, 0)).toBe('0 admin')
    expect(t('settings.organization.stats.adminCount', { count: 1 }, 1)).toBe('1 admin')
    expect(t('settings.organization.stats.adminCount', { count: 2 }, 2)).toBe('2 admins')
    expect(t('settings.organization.stats.agentCount', { count: 1 }, 1)).toBe('1 agent')
    expect(t('settings.organization.stats.agentCount', { count: 3 }, 3)).toBe('3 agents')
    await applyLocale('en')
    expect(t('settings.organization.stats.agentCount', { count: 1 }, 1)).toBe('1 agent')
    expect(t('settings.organization.stats.adminCount', { count: 2 }, 2)).toBe('2 admins')
  })

  it('agrees "restant(s)" with the remaining credit count', async () => {
    await applyLocale('fr')
    expect(t('faq.picker.remaining', { count: '1' }, 1)).toBe('1 restant')
    expect(t('faq.picker.remaining', { count: '5' }, 5)).toBe('5 restants')
  })

  it('agrees the "left without knowledge" confirmation with the number of agents', async () => {
    await applyLocale('fr')
    const one = t('knowledge.explorer.confirm.deleteSource.messageBare', { label: 'X', names: 'Léa' }, 1)
    const many = t('knowledge.explorer.confirm.deleteSource.messageBare', { label: 'X', names: 'Léa et Sam' }, 2)
    expect(one).toContain("Léa n'aura plus aucune connaissance et ne pourra")
    expect(many).toContain("Léa et Sam n'auront plus aucune connaissance et ne pourront")
    await applyLocale('en')
    expect(t('knowledge.explorer.confirm.deleteSource.messageBare', { label: 'X', names: 'A and B' }, 2)).toContain(
      'A and B will have no knowledge left',
    )
  })
})

describe('French polish: gender and case', () => {
  it('keeps feminine "Publiée" for a FAQ entry and masculine "Publié" for the help-center site', async () => {
    await applyLocale('fr')
    expect(t('faq.status.published')).toBe('Publiée')
    expect(t('faq.status.publishedSite')).toBe('Publié')
    const wrapper = mount(HelpCenterPublic, {
      props: {
        settings: { enabled: true, published_count: 2, live_url: null } as never,
        domainBusy: false,
      },
      global: { stubs: { HelpCenterDomainPanel: true } },
    })
    await flushPromises()
    expect(wrapper.find('.status-pill').text()).toBe('Publié')
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.status-pill').text()).toBe('Published')
  })

  it('shows the SSL pill value in lower case in French', async () => {
    await applyLocale('fr')
    for (const k of ['active', 'failed', 'provisioning']) {
      const v = t(`faq.domain.ssl.${k}`)
      expect(v).toBe(v.toLocaleLowerCase('fr'))
    }
    expect(t('faq.domain.sslPill', { status: t('faq.domain.ssl.provisioning') })).toBe('SSL : préparation')
  })

  it('has a summary label for every window preset and "custom", in both languages', async () => {
    for (const lang of ['en', 'fr'] as const) {
      await applyLocale(lang)
      for (const key of [...WINDOW_PRESETS.map((p) => p.value), 'custom']) {
        expect(i18n.global.te(`agentCustomization.summary.window.${key}`)).toBe(true)
      }
    }
    await applyLocale('fr')
    expect(t('agentCustomization.summary.window.compact')).toBe('Fenêtre compacte')
  })

  it('uses the polished wording from the review list', async () => {
    await applyLocale('fr')
    expect(t('auth.login.title')).toBe('Content de vous revoir')
    expect(t('auth.login.headlineLead')).toBe('Un support client qui')
    expect(t('auth.login.feature1')).toContain('auto-apprenante')
    expect(t('user.profile.photoAlt')).toBe('Photo de profil')
    expect(t('aiSetup.onboarding.create.types.sales')).toBe('Commercial')
    expect(t('agents.list.badge.noKnowledge')).toBe('Aucune base de connaissances')
    expect(t('integrations.common.assignAgent')).toBe('Attribuer un agent')
    expect(t('people.drawer.marking')).toBe('Enregistrement…')
    expect(t('knowledge.explorer.linkExisting')).toBe('Associer une source existante')
    expect(t('agentActions.journeys.step.varsHint', { first: 'A', any: 'B' })).toBe(
      "Utilisez A ou n'importe quel champ envoyé par la page, comme B.",
    )
  })

  it('uses one apostrophe style in every French value', async () => {
    const files = import.meta.glob('../locales/fr/*.json', { eager: true, import: 'default' })
    expect(JSON.stringify(files)).not.toContain('’')
  })
})
