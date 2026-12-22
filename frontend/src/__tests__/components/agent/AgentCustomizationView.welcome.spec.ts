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
import { setPanelLanguage } from '@/webclient/copy'
import { config as i18nTestConfig } from '@vue/test-utils'
import { i18n } from '@/i18n'

i18nTestConfig.global.plugins = [...(i18nTestConfig.global.plugins ?? []), i18n]

const agentWith = (chat_style: string) => ({
  id: 'a1', name: 'Sales Guide', display_name: 'GlideAgent', description: null,
  customization: { chat_style, welcome_title: 'Welcome to Bodhiorchard', welcome_subtitle: '' },
}) as never

const open = async (chatStyle: string) => {
  const wrapper = mount(AgentCustomizationView, {
    props: { agent: agentWith(chatStyle) },
    global: { stubs: { 'font-awesome-icon': true }, directives: { tooltip: {} } },
  })
  await flushPromises()
  return wrapper
}

describe('AgentCustomizationView welcome title', () => {
  it.each(['CHATBOT', 'ASK_ANYTHING'])('is editable in the %s design', async (style) => {
    const wrapper = await open(style)
    const title = wrapper.find<HTMLInputElement>('#welcome-title')

    expect(title.exists()).toBe(true)
    expect(title.element.value).toBe('Welcome to Bodhiorchard')
    expect(wrapper.find('#welcome-subtitle').exists()).toBe(true)
  })

  it("names the widget's real default for each design", async () => {
    expect((await open('CHATBOT')).find('#welcome-title').attributes('placeholder')).toBe('Hi there')
    expect((await open('ASK_ANYTHING')).find('#welcome-title').attributes('placeholder')).toBe('Ask GlideAgent')
  })

  it('stays English even after the widget preview has switched the panel language to French', async () => {
    // Regression test: the admin dashboard must never reflect the widget's selected
    // language (an explicit non-goal of the configurable-language feature). This used
    // to leak because the placeholder defaults read the mutable PANEL_COPY, which a
    // widget preview mounted elsewhere in the same admin SPA could switch to French
    // via setPanelLanguage() before this component read it.
    setPanelLanguage('FR')
    try {
      const wrapper = await open('CHATBOT')
      expect(wrapper.find('#welcome-title').attributes('placeholder')).toBe('Hi there')
      expect(wrapper.find('#welcome-subtitle').attributes('placeholder')).toBe('How can we help?')
    } finally {
      setPanelLanguage('EN') // reset for other specs sharing the module singleton
    }
  })
})
