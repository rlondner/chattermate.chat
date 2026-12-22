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

import { describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

vi.mock('webfontloader', () => ({ default: { load: vi.fn() } }))
vi.mock('@/config/api', async (orig) => ({ ...(await orig<object>()), getGoogleFontsApiKey: () => '' }))
vi.mock('@/composables/useEnterpriseFeatures', async () => {
  const { ref } = await import('vue')
  return {
    useEnterpriseFeatures: () => ({
      hasEnterpriseModule: false,
      subscriptionStore: ref({ availablePlans: [] }),
      initializeSubscriptionStore: vi.fn(async () => undefined),
    }),
  }
})

import AgentCustomizationView from '@/components/agent/AgentCustomizationView.vue'
import { config as i18nTestConfig } from '@vue/test-utils'
import { i18n } from '@/i18n'

i18nTestConfig.global.plugins = [...(i18nTestConfig.global.plugins ?? []), i18n]

const agentWith = (language?: string) => ({
  id: 'a1', name: 'Sales Guide', display_name: 'GlideAgent', description: null,
  customization: { chat_style: 'CHATBOT', language, welcome_title: '', welcome_subtitle: '' },
}) as never

const open = async (language?: string) => {
  const wrapper = mount(AgentCustomizationView, {
    props: { agent: agentWith(language) },
    global: { stubs: { 'font-awesome-icon': true }, directives: { tooltip: {} } },
  })
  await flushPromises()
  return wrapper
}

describe('AgentCustomizationView chatbot language', () => {
  it('renders the language dropdown and v-models to customization.language', async () => {
    const wrapper = await open('EN')
    const select = wrapper.find<HTMLSelectElement>('select.language-select')

    expect(select.exists()).toBe(true)
    expect(select.element.value).toBe('EN')

    await select.setValue('FR')
    expect(select.element.value).toBe('FR')
    // The welcome-title placeholder never follows the widget language (Task 7 fix), so
    // assert the round-trip through the DOM select value only.
  })

  it('defaults the language to EN when the agent has none saved', async () => {
    const wrapper = await open(undefined)
    const select = wrapper.find<HTMLSelectElement>('select.language-select')
    expect(select.element.value).toBe('EN')
  })

  it('loads French greeting-message defaults when language is FR, English otherwise', async () => {
    const enWrapper = await open('EN')
    // Two "Load defaults" links render: quick actions first, then greeting messages.
    await enWrapper.findAll('.load-defaults-link')[1].trigger('click')
    expect(enWrapper.find('.init-text').text()).toBe('👋 Hi! Need help? Ask me anything!')

    const frWrapper = await open('FR')
    await frWrapper.findAll('.load-defaults-link')[1].trigger('click')
    expect(frWrapper.find('.init-text').text()).toBe("👋 Bonjour ! Besoin d'aide ? Posez-moi vos questions !")
  })

  it('loads French quick-action defaults when language is FR, English otherwise', async () => {
    const enWrapper = await open('EN')
    await enWrapper.findAll('.load-defaults-link')[0].trigger('click')
    expect(enWrapper.find('.init-text').text()).toBe('Track my order')

    const frWrapper = await open('FR')
    await frWrapper.findAll('.load-defaults-link')[0].trigger('click')
    expect(frWrapper.find('.init-text').text()).toBe('Suivre ma commande')
  })
})
