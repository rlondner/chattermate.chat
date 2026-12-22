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
const agents = vi.hoisted(() => [{
  id: 'ag-1', name: 'support', display_name: 'Support Bot', description: null, is_active: true,
  agent_type: 'customer_support', instructions: ['Be nice'], use_workflow: false, customization: null,
}])
vi.mock('@/utils/storage', () => ({
  useAgentStorage: () => ({ getAgents: () => agents }),
  useSubscriptionStorage: () => ({
    getCurrentSubscription: () => null, getPlanLimits: () => ({ maxAgents: null }), isSubscriptionActive: () => true,
  }),
  agentStorage: { getAgents: () => agents },
  subscriptionStorage: { hasFeature: () => true, isSubscriptionActive: () => true },
}))
vi.mock('@/services/agent', () => ({ agentService: { updateAgent: vi.fn(), duplicateAgent: vi.fn(), getOrganizationAgents: vi.fn() } }))
vi.mock('@/services/widget', () => ({ widgetService: { getWidgets: vi.fn().mockResolvedValue([]), createWidget: vi.fn() } }))
vi.mock('@/services/user', () => ({ userService: { getCurrentUser: () => ({ organization_id: 'org-1' }) } }))
vi.mock('@/utils/permissions', () => ({ permissionChecks: { canManageAgents: () => true } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('./AgentDetail.vue', () => ({ default: { template: '<div />' } }))

import AgentList from '@/components/agent/AgentList.vue'

beforeEach(async () => {
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

describe('agent list', () => {
  it('shows English by default, French in fr, and follows en -> fr -> en without remount', async () => {
    const wrapper = mount(AgentList)
    await flushPromises()
    expect(wrapper.text()).toContain('Create Agent')
    expect(wrapper.find('input.search-input').attributes('placeholder')).toBe('Search agents...')
    expect(wrapper.text()).toContain('Support Bot')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).toContain('Créer un agent')
    expect(wrapper.text()).toContain('AGENTS ACTIFS')
    expect(wrapper.find('input.search-input').attributes('placeholder')).toBe('Rechercher un agent...')
    expect(wrapper.text()).toContain('Support Bot')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('Create Agent')
    expect(wrapper.find('input.search-input').attributes('placeholder')).toBe('Search agents...')
  })

  it('mounted directly in fr', async () => {
    await applyLocale('fr')
    const wrapper = mount(AgentList)
    await flushPromises()
    expect(wrapper.text()).toContain('Créer un agent')
    expect(wrapper.text()).toContain('1 en ligne')
    await wrapper.find('.card-menu-btn').trigger('click')
    expect(wrapper.text()).toContain('Copier le code du widget')
    expect(wrapper.text()).toContain('Mettre hors ligne')
  })
})
