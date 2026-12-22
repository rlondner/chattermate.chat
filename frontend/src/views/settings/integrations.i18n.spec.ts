/*
Copyright 2024-2026 ChatterMate

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, config, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { i18n, applyLocale } from '@/i18n'

config.global.plugins = [...(config.global.plugins ?? []), i18n]

const route = vi.hoisted(() => ({ query: {} as Record<string, string> }))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('vue-sonner', () => ({ toast: toastMock }))
vi.mock('@/layouts/DashboardLayout.vue', () => ({
  default: { name: 'DashboardLayout', template: '<div><slot /></div>' },
}))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({
    enterpriseComponent: () => defineComponent({ render: () => h('div') }),
    moduleImports: {},
  }),
}))
vi.mock('@/services/jira', () => ({
  checkJiraConnection: vi.fn().mockResolvedValue({ connected: false }),
  getJiraAuthUrl: vi.fn(),
  disconnectJira: vi.fn(),
}))
vi.mock('@/services/shopify', () => ({
  checkShopifyConnection: vi.fn().mockResolvedValue({ connected: false }),
  getShopifyShops: vi.fn().mockResolvedValue([]),
}))
const channels = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  getAccountLimits: vi.fn(),
  disconnectTelegram: vi.fn(),
}))
vi.mock('@/services/channels', () => ({ default: channels }))
const crm = vi.hoisted(() => ({ listConnections: vi.fn() }))
vi.mock('@/services/crm', () => ({ default: crm }))

import IntegrationsSettings from '@/views/settings/IntegrationsSettings.vue'

const stub = { template: '<div />' }
const TRICKY = 'Team {x} | 100% {0}'

const mountView = async (): Promise<VueWrapper> => {
  const wrapper = mount(IntegrationsSettings, {
    attachTo: document.body,
    global: {
      stubs: {
        TelegramConnectModal: stub, MetaChannelConnect: stub, WhatsAppTemplateManager: stub,
        ChannelAccountsModal: stub, ChannelConnectModal: stub,
      },
    },
  })
  await flushPromises()
  return wrapper
}
const card = (wrapper: VueWrapper, id: string) =>
  wrapper.findAll('.integration-card').find((c) => c.find('.integration-name').text() === id)!

beforeEach(async () => {
  route.query = {}
  channels.listAccounts.mockReset().mockResolvedValue([])
  channels.getAccountLimits.mockReset().mockResolvedValue({})
  channels.disconnectTelegram.mockReset().mockResolvedValue(undefined)
  crm.listConnections.mockReset().mockResolvedValue([])
  Object.values(toastMock).forEach((fn) => fn.mockReset())
  await applyLocale('en')
})
afterEach(async () => {
  document.body.innerHTML = ''
  await applyLocale('en')
})

describe('integrations page', () => {
  it('keeps the English page as it is', async () => {
    const wrapper = await mountView()
    expect(wrapper.find('h1').text()).toBe('Integrations')
    expect(wrapper.find('input').attributes('placeholder')).toBe('Search integrations…')
    expect(wrapper.find('.int-summary').text()).toBe('1/14 connected')
    expect(card(wrapper, 'Slack').find('.integration-cat').text()).toBe('MESSAGING')
    expect(card(wrapper, 'Slack').find('.int-btn-connect').text()).toContain('Connect')
    expect(card(wrapper, 'AI Ticketing').find('.integration-desc').text()).toBe('Native tickets triaged and investigated by AI — no external tracker needed.')
    wrapper.unmount()
  })

  it('speaks French, keeps brand names and follows a live switch', async () => {
    const wrapper = await mountView()
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.find('h1').text()).toBe('Intégrations')
    expect(wrapper.find('input').attributes('placeholder')).toBe('Rechercher des intégrations…')
    expect(wrapper.find('.int-summary').text()).toBe('1/14 connectées')
    const slack = card(wrapper, 'Slack')
    expect(slack.find('.integration-cat').text()).toBe('MESSAGERIE')
    expect(slack.find('.status-badge').text()).toBe('Non connectée')
    expect(slack.find('.int-btn-connect').text()).toContain('Connecter')
    expect(slack.find('.integration-desc').text()).toContain('@mentions')
    expect(card(wrapper, 'Tickets IA').exists()).toBe(true)
    expect(card(wrapper, 'WordPress + WooCommerce').find('.int-btn-link').text()).toContain('Obtenir le plugin')
    expect(card(wrapper, 'Zendesk').find('.int-btn-soon').text()).toBe('Bientôt disponible')
    expect(card(wrapper, 'Shopify').find('.int-btn-connect').text()).toContain('Installer')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('h1').text()).toBe('Integrations')
    wrapper.unmount()
  })

  it('searches the translated category and shows the French empty state', async () => {
    await applyLocale('fr')
    const wrapper = await mountView()
    await wrapper.find('input').setValue('messagerie')
    expect(wrapper.findAll('.integration-card').length).toBeGreaterThan(5)
    await wrapper.find('input').setValue('zzzz')
    expect(wrapper.find('.int-empty').text()).toBe('Aucune intégration ne correspond à votre recherche.')
    wrapper.unmount()
  })

  it('translates the disconnect dialog, shows account names literally and disconnects the same way', async () => {
    const disconnected: unknown[] = []
    for (const locale of ['en', 'fr'] as const) {
      await applyLocale(locale)
      channels.disconnectTelegram.mockClear()
      channels.listAccounts.mockResolvedValue([
        { id: 't1', channel_type: 'telegram', display_name: TRICKY, external_account_id: 'x', is_active: true },
      ])
      const wrapper = await mountView()
      const telegram = card(wrapper, 'Telegram')
      expect(telegram.find('.meta-text').text()).toBe(TRICKY)
      await telegram.find('.int-btn-disconnect').trigger('click')
      const modal = document.querySelector('.disconnect-modal')!
      if (locale === 'fr') {
        expect(modal.querySelector('h3')!.textContent).toBe('Déconnecter l\'intégration')
        expect(modal.textContent).toContain('Déconnecter Telegram va :')
        expect(modal.querySelector('.btn-cancel')!.textContent).toBe('Annuler')
      } else {
        expect(modal.querySelector('h3')!.textContent).toBe('Disconnect Integration')
      }
      ;(modal.querySelector('.btn-disconnect') as HTMLButtonElement).click()
      await flushPromises()
      disconnected.push(JSON.parse(JSON.stringify(channels.disconnectTelegram.mock.calls)))
      expect(toastMock.success).toHaveBeenLastCalledWith(locale === 'fr' ? 'Telegram a été déconnecté' : 'Telegram disconnected successfully')
      wrapper.unmount()
    }
    expect(disconnected[0]).toEqual([['t1']])
    expect(disconnected[1]).toEqual(disconnected[0])
  })

  it('pluralises the CRM sync failures the French way', async () => {
    await applyLocale('fr')
    for (const [failures, expected] of [[1, '1 prospect n\'a pas pu être synchronisé ces 7 derniers jours.'], [2, '2 prospects n\'ont pas pu être synchronisés ces 7 derniers jours.']] as const) {
      crm.listConnections.mockResolvedValue([{ provider: 'hubspot', status: 'active', recent_failures: failures, display_name: 'Acme' }])
      const wrapper = await mountView()
      expect(card(wrapper, 'HubSpot').find('.meta-error').text()).toContain(expected)
      wrapper.unmount()
    }
  })

  it('reports a failed OAuth return in French and keeps the banner on a language switch', async () => {
    route.query = { status: 'failure', integration: 'slack', reason: 'cancelled' }
    await applyLocale('fr')
    const wrapper = await mountView()
    expect(toastMock.error).toHaveBeenCalledWith('La connexion à Slack a été annulée')
    expect(card(wrapper, 'Slack').find('.meta-error').text()).toContain('La connexion à Slack a été annulée')
    await applyLocale('en')
    await nextTick()
    expect(card(wrapper, 'Slack').find('.meta-error').text()).toContain('Slack connection was cancelled')
    wrapper.unmount()
  })
})
