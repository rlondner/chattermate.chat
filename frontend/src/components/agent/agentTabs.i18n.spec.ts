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

config.global.stubs = { ...config.global.stubs, 'font-awesome-icon': true, teleport: true, RouterLink: true }
config.global.plugins = [...(config.global.plugins ?? []), i18n]
config.global.directives = { ...config.global.directives, tooltip: {} }

vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({ hasEnterpriseModule: false, moduleImports: {}, enterpriseComponent: () => ({ template: '<span />' }) }),
}))
vi.mock('@/services/agent', () => ({
  agentService: {
    getGuardrailDefault: vi.fn().mockResolvedValue(''), getOfflineMessageDefault: vi.fn().mockResolvedValue(''),
    getHandoverMessageDefault: vi.fn().mockResolvedValue(''), updateAgent: vi.fn(),
  },
}))
vi.mock('@/services/leadCapture', () => ({
  leadCaptureService: { getConfig: vi.fn().mockResolvedValue({ enabled: false, fields: [] }), updateConfig: vi.fn() },
}))
vi.mock('@/services/crm', () => ({ default: { listConnections: vi.fn().mockResolvedValue([]) } }))
vi.mock('@/services/shopify', () => ({ checkShopifyConnection: vi.fn().mockResolvedValue({ connected: false }) }))
vi.mock('@/services/channels', () => ({ default: { listAccounts: vi.fn().mockResolvedValue([]), getAccounts: vi.fn().mockResolvedValue([]) } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import AgentInstructionsTab from '@/components/agent/AgentInstructionsTab.vue'
import AgentWidgetTab from '@/components/agent/AgentWidgetTab.vue'
import AgentAdvancedTab from '@/components/agent/AgentAdvancedTab.vue'
import AgentLeadCaptureTab from '@/components/agent/AgentLeadCaptureTab.vue'

const agent = { id: 'agent-1', name: 'Ava', display_name: 'Ava', instructions: ['x'], customization: {} } as never

// One row per tab: how to mount it, a French and an English string it shows.
const tabs = [
  { name: 'Instructions', component: AgentInstructionsTab, fr: ['Générer avec l\'IA', 'Garde-fou'], en: ['Generate with AI', 'Guardrail'],
    props: { instructions: 'Be helpful', transferToHuman: false, askForRating: false, isEditing: true, agent, userGroups: [], selectedGroupIds: [] } },
  { name: 'Widget', component: AgentWidgetTab, fr: ['Mettre en ligne sur votre site web', "Code d'intégration"], en: ['Go live on your website', 'Embed Code'],
    props: { widget: { id: 'w1' }, widgetUrl: 'http://x', widgetLoading: false, agent } },
  { name: 'Advanced', component: AgentAdvancedTab, fr: ['Paramètres avancés', 'Limitation de débit'], en: ['Advanced settings', 'Rate limiting'],
    props: { agent } },
  { name: 'Lead capture', component: AgentLeadCaptureTab, fr: ['Capture de prospects', 'Enregistrer les modifications'], en: ['Lead capture', 'Save changes'],
    props: { agentId: 'agent-1' } },
]

beforeEach(async () => {
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

describe.each(tabs)('$name tab', ({ component, fr, en, props }) => {
  it('is English by default, French when mounted in fr, and follows a live en -> fr -> en switch', async () => {
    const wrapper = mount(component as never, { props: props as never })
    await flushPromises()
    for (const s of en) expect(wrapper.text()).toContain(s)
    await applyLocale('fr')
    await nextTick()
    for (const s of fr) expect(wrapper.text()).toContain(s)
    await applyLocale('en')
    await nextTick()
    for (const s of en) expect(wrapper.text()).toContain(s)
  })

  it('mounted directly in fr', async () => {
    await applyLocale('fr')
    const wrapper = mount(component as never, { props: props as never })
    await flushPromises()
    for (const s of fr) expect(wrapper.text()).toContain(s)
    for (const s of en) expect(wrapper.text()).not.toContain(s)
  })
})
