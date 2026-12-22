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

config.global.stubs = { ...config.global.stubs, 'font-awesome-icon': true, teleport: true }
config.global.plugins = [...(config.global.plugins ?? []), i18n]

vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({
    hasEnterpriseModule: false,
    moduleImports: {},
    enterpriseComponent: () => ({ template: '<span />' }),
  }),
}))
vi.mock('@/services/agent', () => ({ agentService: { createAgent: vi.fn(), updateAgent: vi.fn(), generateInstructions: vi.fn(), uploadAgentPhoto: vi.fn() } }))
vi.mock('@/services/leadCapture', () => ({ leadCaptureService: { getConfig: vi.fn(), updateConfig: vi.fn() } }))
vi.mock('@/utils/aiConfig', () => ({ ensureAiConfig: vi.fn().mockResolvedValue(true) }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import StepLaunch from '@/components/aiagent/onboarding/steps/StepLaunch.vue'
import StepCreate from '@/components/aiagent/onboarding/steps/StepCreate.vue'
import TeachReading from '@/components/aiagent/onboarding/steps/TeachReading.vue'
import TeachSourceRemove from '@/components/aiagent/onboarding/steps/TeachSourceRemove.vue'
import ChatMessage from '@/components/aiagent/ChatMessage.vue'
import { aiSetupSubtitle } from '@/components/ai/aiSetupSubtitle'
import { agentService } from '@/services/agent'

const TRICKY = 'Docs {site} | 100% {0}'

beforeEach(async () => {
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

describe('onboarding launch step', () => {
  it('speaks French, keeps English unchanged and follows a live switch', async () => {
    const wrapper = mount(StepLaunch, { props: { widgetId: 'w-1', agentType: 'CUSTOMER_SUPPORT' } })
    await flushPromises()
    expect(wrapper.text()).toContain('Go live')
    expect(wrapper.text()).toContain('Paste this snippet on your site.')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).toContain('Mettre en ligne')
    expect(wrapper.text()).toContain('Collez cet extrait sur votre site.')
    expect(wrapper.text()).toContain("Guide d'installation")
    // the embed snippet is code: it never follows the UI language
    expect(wrapper.find('pre').text()).toContain("window.chattermateId = 'w-1'")
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('Install guide')
  })
})

describe('onboarding create step', () => {
  it('speaks French while the agent type stays a language-independent value', async () => {
    await applyLocale('fr')
    const wrapper = mount(StepCreate, { props: {} })
    await flushPromises()
    expect(wrapper.text()).toContain('Créez votre agent')
    expect(wrapper.text()).toContain('Support client')
    expect(wrapper.text()).toContain('Commercial')
    await wrapper.find('#onb-agent-name').setValue('')
    await wrapper.find('.btn-accent').trigger('click')
    await flushPromises()
    expect(wrapper.find('.step-error').text()).toBe('Veuillez donner un nom à votre agent.')
    // the error is held as a key: it follows a language switch
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('.step-error').text()).toBe('Please give your agent a name.')
  })
})

describe('reading and removal', () => {
  it('pluralises the pages learned the French way', async () => {
    await applyLocale('fr')
    const one = mount(TeachReading, { props: { pages: 1 } })
    const two = mount(TeachReading, { props: { pages: 2 } })
    expect(one.find('.title').text()).toBe('1 page apprise')
    expect(two.find('.title').text()).toBe('2 pages apprises')
    await applyLocale('en')
    await nextTick()
    expect(one.find('.title').text()).toBe('1 page learned')
    expect(two.find('.title').text()).toBe('2 pages learned')
  })

  it('names a source containing { | % literally in the aria-labels', async () => {
    await applyLocale('fr')
    const wrapper = mount(TeachSourceRemove, { props: { name: TRICKY } })
    expect(wrapper.find('button').attributes('aria-label')).toBe(`Retirer ${TRICKY}`)
    await wrapper.find('button').trigger('click')
    expect(wrapper.find('[role="group"]').attributes('aria-label')).toBe(`Retirer ${TRICKY} ?`)
    expect(wrapper.text()).toContain('Garder')
  })
})

describe('AI setup subtitle and chat message', () => {
  it('translates the subtitle at call time', async () => {
    expect(aiSetupSubtitle(false, false)).toBe('Choose the AI model your agents use.')
    await applyLocale('fr')
    expect(aiSetupSubtitle(false, false)).toBe("Choisissez le modèle d'IA utilisé par vos agents.")
  })

  it('shows chat content as is and translates the alt text', async () => {
    await applyLocale('fr')
    const wrapper = mount(ChatMessage, { props: { role: 'user', content: TRICKY } })
    expect(wrapper.find('.bubble').text()).toBe(TRICKY)
    expect(wrapper.find('img').attributes('alt')).toBe('Utilisateur')
  })
})

describe('onboarding create step: the payload never depends on the UI language', () => {
  const submit = async (locale: 'en' | 'fr', clearInstructions: boolean) => {
    await applyLocale(locale)
    vi.mocked(agentService.createAgent).mockReset()
    vi.mocked(agentService.createAgent).mockResolvedValue({ id: 'ag-1', name: 'Ava' } as never)
    const wrapper = mount(StepCreate, { props: {} })
    await flushPromises()
    await wrapper.find('#onb-agent-name').setValue('Ava')
    if (clearInstructions) await wrapper.find('#onb-instructions').setValue('')
    await wrapper.find('.btn-accent').trigger('click')
    await flushPromises()
    expect(agentService.createAgent).toHaveBeenCalledTimes(1)
    return vi.mocked(agentService.createAgent).mock.calls[0][0]
  }

  it('sends the English fallback instructions and the raw agent_type in fr and en alike', async () => {
    const inEn = await submit('en', true)
    const inFr = await submit('fr', true)
    expect(inFr).toEqual(inEn)
    expect(inFr.instructions).toEqual(['I am an AI assistant here to help with questions.'])
    expect(inFr.agent_type).toBe('customer_support')
    expect(inFr).toMatchObject({ name: 'Ava', display_name: 'Ava', is_active: true, use_workflow: false })
  })

  it('sends identical prefilled default instructions in fr and en', async () => {
    const inEn = await submit('en', false)
    const inFr = await submit('fr', false)
    expect(inFr).toEqual(inEn)
    expect(inFr.agent_type).toBe('customer_support')
  })
})
