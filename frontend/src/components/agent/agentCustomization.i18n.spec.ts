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
import { flushPromises, mount, config } from '@vue/test-utils'
import { nextTick } from 'vue'
import { i18n, applyLocale } from '@/i18n'

config.global.stubs = { ...config.global.stubs, 'font-awesome-icon': true }
config.global.plugins = [...(config.global.plugins ?? []), i18n]
config.global.directives = { ...config.global.directives, tooltip: {} }

vi.mock('webfontloader', () => ({ default: { load: vi.fn() } }))
vi.mock('@/config/api', async (orig) => ({ ...(await orig<object>()), getGoogleFontsApiKey: () => '' }))
vi.mock('@/composables/useEnterpriseFeatures', async () => {
  const { ref } = await import('vue')
  return {
    useEnterpriseFeatures: () => ({
      hasEnterpriseModule: false,
      moduleImports: {},
      enterpriseComponent: () => ({ template: '<span />' }),
      subscriptionStore: ref({ availablePlans: [] }),
      initializeSubscriptionStore: vi.fn(async () => undefined),
    }),
  }
})
const saved = vi.hoisted(() => ({ payloads: [] as unknown[] }))
vi.mock('@/services/agent', () => ({
  agentService: {
    updateCustomization: vi.fn(async (_id: string, body: unknown) => {
      saved.payloads.push(JSON.parse(JSON.stringify(body)))
      return body
    }),
  },
}))

import AgentCustomizationView from '@/components/agent/AgentCustomizationView.vue'

const agentWith = (language: string) => ({
  id: 'a1', name: 'Sales Guide', display_name: 'GlideAgent', description: null,
  customization: { chat_style: 'CHATBOT', language, welcome_title: '', welcome_subtitle: '' },
}) as never

const open = async (language: string) => {
  const wrapper = mount(AgentCustomizationView, { props: { agent: agentWith(language) } })
  await flushPromises()
  return wrapper
}

/** Loads the default quick actions and greetings, saves, and returns what the service received. */
const saveWithDefaults = async (uiLocale: 'en' | 'fr', botLanguage: 'EN' | 'FR') => {
  await applyLocale(uiLocale)
  saved.payloads.length = 0
  const wrapper = await open(botLanguage)
  const links = wrapper.findAll('.load-defaults-link')
  await links[0].trigger('click')
  await links[1].trigger('click')
  await wrapper.find('.save-button').trigger('click')
  await flushPromises()
  expect(saved.payloads).toHaveLength(1)
  return { payload: saved.payloads[0] as Record<string, unknown>, wrapper }
}

beforeEach(async () => {
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

describe('customization view: bot data never follows the dashboard language', () => {
  it.each(['FR', 'EN'] as const)('sends an identical save payload in en and fr UI (bot language %s)', async (botLanguage) => {
    const inEn = await saveWithDefaults('en', botLanguage)
    const inFr = await saveWithDefaults('fr', botLanguage)
    expect(inFr.payload).toEqual(inEn.payload)
    expect(inFr.payload.language).toBe(botLanguage)
  })

  it('takes greetings and quick actions from the bot language, not the UI language', async () => {
    const { payload: fr } = await saveWithDefaults('en', 'FR')
    const { payload: en } = await saveWithDefaults('fr', 'EN')
    expect((fr.chat_initiation_messages as string[])[0]).toBe("👋 Bonjour ! Besoin d'aide ? Posez-moi vos questions !")
    expect((en.chat_initiation_messages as string[])[0]).toBe('👋 Hi! Need help? Ask me anything!')
    expect(JSON.stringify(fr.quick_actions)).toContain('Suivre ma commande')
    expect(JSON.stringify(en.quick_actions)).toContain('Track my order')
  })

  it('keeps the dropdown option values EN/FR in both UI languages', async () => {
    for (const ui of ['en', 'fr'] as const) {
      await applyLocale(ui)
      const wrapper = await open('FR')
      const select = wrapper.find<HTMLSelectElement>('select.language-select')
      expect(select.findAll('option').map((o) => o.attributes('value'))).toEqual(['EN', 'FR'])
      expect(select.element.value).toBe('FR')
    }
  })

  it('translates the chrome (en -> fr -> en, no remount) while the saved data stays put', async () => {
    const wrapper = await open('EN')
    expect(wrapper.find('.save-button').text()).toContain('Save Changes')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.find('.save-button').text()).toContain('Enregistrer')
    expect(wrapper.find<HTMLSelectElement>('select.language-select').element.value).toBe('EN')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('.save-button').text()).toContain('Save Changes')
  })
})
