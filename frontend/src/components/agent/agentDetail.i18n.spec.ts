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
config.global.directives = { ...config.global.directives, tooltip: {} }

vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({
    hasEnterpriseModule: false,
    moduleImports: {},
    enterpriseComponent: () => ({ template: '<span />' }),
  }),
}))
vi.mock('@/utils/storage', () => ({
  agentStorage: { getAgents: () => [], setAgents: vi.fn(), updateAgent: vi.fn() },
  subscriptionStorage: { hasFeature: () => true, isSubscriptionActive: () => true, getCurrentSubscription: () => null },
  useAgentStorage: () => ({ getAgents: () => [] }),
  useSubscriptionStorage: () => ({ hasFeature: () => true, isSubscriptionActive: () => true }),
}))
vi.mock('@/services/agent', () => ({
  agentService: { updateAgent: vi.fn(), updateCustomization: vi.fn(), uploadAgentPhoto: vi.fn(), getAgentById: vi.fn() },
}))
vi.mock('@/services/jira', () => ({
  checkJiraConnection: vi.fn().mockResolvedValue({ connected: false }),
  getJiraProjects: vi.fn().mockResolvedValue([]),
  getJiraIssueTypes: vi.fn().mockResolvedValue([]),
  saveAgentJiraConfig: vi.fn(),
  getAgentJiraConfig: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/services/groups', () => ({ listGroups: vi.fn().mockResolvedValue([]) }))
vi.mock('@/services/widget', () => ({ widgetService: { getWidgets: vi.fn().mockResolvedValue([]), createWidget: vi.fn() } }))
vi.mock('@/utils/permissions', () => ({ permissionChecks: { canManageAgents: () => true } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// The tabs have their own specs; here only the screen's own chrome is under test.
config.global.stubs = {
  ...config.global.stubs,
  KnowledgeExplorer: true, AgentCustomizationView: true, AgentChatPreviewPanel: true, LauncherPreviewStage: true,
  AgentIntegrationsTab: true, AgentWidgetTab: true, AgentAdvancedTab: true, AgentInstructionsTab: true,
  AgentWorkflowTab: true, AgentMCPToolsTab: true, AgentLeadCaptureTab: true, AgentActionsTab: true,
  AgentJourneysTab: true, Cropper: true, CircleStencil: true,
}

import AgentDetail from '@/components/agent/AgentDetail.vue'
import { agentService } from '@/services/agent'

const agent = {
  id: 'ag-1', name: 'support', display_name: 'Support Bot', description: 'Helps', is_active: true,
  agent_type: 'customer_support', instructions: ['Be nice'], use_workflow: false,
  customization: { id: 1, agent_id: 'ag-1', chat_style: 'CHATBOT' },
} as never

beforeEach(async () => {
  await applyLocale('en')
  vi.mocked(agentService.getAgentById).mockResolvedValue(agent)
})
afterEach(async () => {
  await applyLocale('en')
})

describe('agent detail', () => {
  it('shows English, then French after a live switch, then English again, with no remount', async () => {
    const wrapper = mount(AgentDetail, { props: { agent } })
    await flushPromises()
    expect(wrapper.text()).toContain('Chat Customization')
    expect(wrapper.text()).toContain('Integrations')
    expect(wrapper.find('.back-button').attributes('aria-label')).toBe('Back to agents')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).not.toContain('Chat Customization')
    expect(wrapper.text()).toContain('Intégrations')
    expect(wrapper.find('.back-button').attributes('aria-label')).toBe('Retour aux agents')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('Chat Customization')
    expect(wrapper.find('.back-button').attributes('aria-label')).toBe('Back to agents')
  })

  it('mounted directly in fr', async () => {
    await applyLocale('fr')
    const wrapper = mount(AgentDetail, { props: { agent } })
    await flushPromises()
    expect(wrapper.text()).toContain('Intégrations')
    expect(wrapper.text()).toContain('Capture de prospects')
    expect(wrapper.text()).toContain('Support Bot')
  })
})
