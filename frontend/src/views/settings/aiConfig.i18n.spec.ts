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

config.global.plugins = [...(config.global.plugins ?? []), i18n]

const ai = vi.hoisted(() => ({
  getProviders: vi.fn(),
  getOrganizationConfig: vi.fn(),
  setupAI: vi.fn(),
  updateAI: vi.fn(),
}))
vi.mock('@/services/ai', () => ({ aiService: ai }))
vi.mock('@/layouts/DashboardLayout.vue', () => ({
  default: { name: 'DashboardLayout', template: '<div><slot /></div>' },
}))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({ hasEnterpriseModule: false, moduleImports: {}, loadModule: vi.fn() }),
}))

import AIConfigSettings from '@/views/settings/AIConfigSettings.vue'

const PROVIDERS = [{
  value: 'OPENAI', label: 'OpenAI', requires_api_key: true, custom_allowed: true, api_key_url: 'https://platform.openai.com/api-keys',
  models: [{ value: 'gpt-4o', label: 'GPT-4o' }], requires_base_url: false, base_url_label: '', base_url_placeholder: '',
  base_url_hint: '', model_name_label: '',
}]

const mountPage = async () => {
  const wrapper = mount(AIConfigSettings)
  await flushPromises()
  return wrapper
}

beforeEach(async () => {
  ai.getProviders.mockReset().mockResolvedValue(PROVIDERS)
  ai.getOrganizationConfig.mockReset().mockResolvedValue({ model_type: 'OPENAI', model_name: 'gpt-4o', api_key: 'sk-old', settings: {} })
  ai.updateAI.mockReset().mockResolvedValue(undefined)
  ai.setupAI.mockReset().mockResolvedValue(undefined)
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

describe('AI configuration page', () => {
  it('keeps the English page as it is', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('.page-title').text()).toBe('AI Configuration')
    expect(wrapper.text()).toContain('Choose the AI model your agents use.')
  })

  it('speaks French, keeps provider and model names raw, and follows a live switch', async () => {
    const wrapper = await mountPage()
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.find('.page-title').text()).toBe('Configuration de l\'IA')
    expect(wrapper.text()).toContain('Choisissez le modèle d\'IA utilisé par vos agents.')
    expect(wrapper.text()).toContain('Avancé — Utiliser votre propre modèle')
    expect(wrapper.find('.provider-name').text()).toBe('OpenAI')
    expect((wrapper.find('#model').element as HTMLSelectElement).value).toBe('gpt-4o')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('.page-title').text()).toBe('AI Configuration')
  })
})

describe('payload invariance', () => {
  const save = async (locale: 'en' | 'fr') => {
    await applyLocale(locale)
    ai.updateAI.mockClear()
    const wrapper = await mountPage()
    await wrapper.find('#apiKey').setValue('sk-new')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    wrapper.unmount()
    return JSON.parse(JSON.stringify(ai.updateAI.mock.calls))
  }

  it('sends the same AI configuration in English and in French', async () => {
    const en = await save('en')
    const fr = await save('fr')
    expect(en).toEqual([[{ model_type: 'OPENAI', model_name: 'gpt-4o', api_key: 'sk-new' }]])
    expect(fr).toEqual(en)
  })
})
