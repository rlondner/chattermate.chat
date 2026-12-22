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

const agentApi = vi.hoisted(() => ({ getRemovalImpact: vi.fn(), deleteAgent: vi.fn() }))
vi.mock('@/services/agent', () => ({ agentService: agentApi }))
const kb = vi.hoisted(() => ({ getKnowledgeByAgent: vi.fn(), getAgentQueueItems: vi.fn() }))
vi.mock('@/services/knowledge', () => ({ knowledgeService: kb }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import DeleteAgentModal from '@/components/agent/DeleteAgentModal.vue'
import AgentNoKnowledgeNotice from '@/components/agent/AgentNoKnowledgeNotice.vue'
import UpgradeCard from '@/components/agent/UpgradeCard.vue'
import { gateText } from '@/components/agent/featureGates'
import { launcherLabel } from '@/composables/useLauncherSettings'
import { agentStatusToast } from '@/utils/agentStatus'
import type { Agent } from '@/types/agent'

const TRICKY = 'Bot {name} | 100% {0}'
const agent = { id: 'ag-1', name: 'support', display_name: TRICKY } as Agent

beforeEach(async () => {
  await applyLocale('en')
  vi.clearAllMocks()
  agentApi.getRemovalImpact.mockResolvedValue({ widgets: 1, channels: 2, workflows: 0 })
  kb.getKnowledgeByAgent.mockResolvedValue({ knowledge: [], pagination: { total: 0 } })
  kb.getAgentQueueItems.mockResolvedValue({ queue_items: [] })
})
afterEach(async () => {
  await applyLocale('en')
})

describe('delete agent modal', () => {
  it('speaks French, follows a live switch, and shows the agent name literally', async () => {
    const wrapper = mount(DeleteAgentModal, { props: { agent } })
    await flushPromises()
    expect(wrapper.text()).toContain('Delete this agent?')
    expect(wrapper.find('.dam-agent').text()).toContain(TRICKY)
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).not.toContain('Delete this agent?')
    expect(wrapper.text()).toContain('Supprimer cet agent ?')
    expect(wrapper.find('.dam-agent').text()).toContain(TRICKY)
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('Delete this agent?')
  })
})

describe('no-knowledge notice', () => {
  it('speaks French and returns to English', async () => {
    await applyLocale('fr')
    const wrapper = mount(AgentNoKnowledgeNotice, { props: { agentId: 'agent-1', tab: 'agent' } })
    await flushPromises()
    expect(wrapper.text()).toContain("Cet agent n'a aucune base de connaissances liée")
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('This agent has no knowledge linked, so it can only give general answers.')
  })
})

describe('feature gates and labels', () => {
  it('translates the gate copy and the upgrade card, English unchanged', async () => {
    expect(gateText('follow-ups', 'name')).toBe('Follow-up questions')
    const card = mount(UpgradeCard, { props: { gate: 'follow-ups', lock: true } })
    expect(card.get('button').attributes('aria-label')).toBe('Upgrade for Follow-up questions')
    await applyLocale('fr')
    await nextTick()
    expect(gateText('follow-ups', 'name')).toBe('Questions de suivi')
    expect(card.get('button').attributes('aria-label')).toContain('Questions de suivi')
  })

  it('translates launcher option labels while the stored value stays the same', async () => {
    const english = launcherLabel('size', 'lg')
    await applyLocale('fr')
    expect(english).toBe('Large')
    expect(launcherLabel('size', 'lg')).toBe('Grande')
    expect(launcherLabel('size', 'unknown-value')).toBe('unknown-value')
  })

  it('uses French singular for 0 and 1 and plural from 2', async () => {
    await applyLocale('fr')
    const t = i18n.global.t
    expect(t('agentCustomization.summary.greetings', { count: 0 }, 0)).toBe('0 message d\'accueil')
    expect(t('agentCustomization.summary.greetings', { count: 1 }, 1)).toBe('1 message d\'accueil')
    expect(t('agentCustomization.summary.greetings', { count: 2 }, 2)).toBe('2 messages d\'accueil')
    expect(t('agents.list.limitModal.description', { count: 1 }, 1)).toContain('1 agent.')
    expect(t('agents.list.limitModal.description', { count: 3 }, 3)).toContain('3 agents.')
    expect(agentStatusToast(true)).toBe("L'agent est en ligne.")
    expect(agentStatusToast(false)).toBe("L'agent est hors ligne. Les chats attendent désormais votre équipe.")
    await applyLocale('en')
    expect(agentStatusToast(true)).toBe('Agent is online.')
    expect(agentStatusToast(false)).toBe('Agent is offline. Chats now wait for your team.')
  })
})
