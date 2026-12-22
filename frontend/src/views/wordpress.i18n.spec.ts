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


import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { i18n, applyLocale } from '@/i18n'

const query: Record<string, unknown> = {}
vi.mock('vue-router', () => ({ useRoute: () => ({ query }) }))
vi.mock('@/services/widget', () => ({
  widgetService: {
    getWidgets: vi.fn(async () => [{ id: 'w-sales-0001', agent: { name: 'Sales', display_name: 'Mia' } }]),
    getAllowedDomains: vi.fn(async () => ['www.example.org']),
    setAllowedDomains: vi.fn(),
  },
}))
vi.mock('@/utils/siteAgent', () => ({
  createSiteWidget: vi.fn(),
  agentWithoutWidget: vi.fn(),
  siteAgentName: (siteName: string, siteHost: string) => siteName || siteHost,
  siteAgentInstructions: () => '',
}))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({
    moduleImports: {},
    hasEnterpriseModule: false,
    enterpriseComponent: () => ({ render: () => null }),
    loadModule: async () => null,
  }),
}))

import ConnectWordPressView from '@/views/ConnectWordPressView.vue'

const mountView = async () => {
  const wrapper = mount(ConnectWordPressView, {
    global: { plugins: [i18n], stubs: { 'router-link': { template: '<a><slot /></a>' } } },
  })
  await flushPromises()
  return wrapper
}

describe('connect WordPress language', () => {
  beforeEach(async () => {
    Object.keys(query).forEach((key) => delete query[key])
    await applyLocale('en')
  })
  afterEach(() => applyLocale('en'))

  it('shows the incomplete-link page in both languages', async () => {
    const wrapper = await mountView()
    expect(wrapper.find('h1').text()).toBe("This link isn't complete")
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Ce lien est incomplet')
    expect(wrapper.find('.connect-lead').text()).toContain('Connecter avec ChatterMate')
    expect(wrapper.find('.connect-button').text()).toBe('Aller au tableau de bord')
  })

  it('translates the agent picker and the domain notice', async () => {
    Object.assign(query, {
      return_url: 'https://shop.example.com/wp-admin/admin-post.php?action=chattermate_connect',
      state: 'nonce12345',
      site_name: 'Larkfield Goods',
    })
    await applyLocale('fr')
    const wrapper = await mountView()
    expect(wrapper.find('h1').text()).toBe('Connecter Larkfield Goods')
    expect(wrapper.find('legend').text()).toBe("Choisissez l'agent IA qui répond sur shop.example.com")
    expect(wrapper.find('.connect-domain').text()).toContain('Autoriser aussi shop.example.com')
    expect(wrapper.find('.connect-actions button').text()).toBe('Connecter')
    expect(wrapper.find('.connect-foot').text()).toContain('Vous retournerez dans votre administration WordPress')

    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.connect-actions button').text()).toBe('Connect')
  })
})
