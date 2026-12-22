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

const actionsService = vi.hoisted(() => ({
  list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), modelView: vi.fn(), setEnabled: vi.fn(),
}))
vi.mock('@/services/agentActions', () => ({ agentActionsService: actionsService }))
const journeysService = vi.hoisted(() => ({
  list: vi.fn(), templates: vi.fn(), contextKeys: vi.fn(), create: vi.fn(), fromTemplate: vi.fn(),
  update: vi.fn(), setStatus: vi.fn(), reorder: vi.fn(), remove: vi.fn(), funnel: vi.fn(), stuckUsers: vi.fn(), stuckUsersCsv: vi.fn(),
}))
vi.mock('@/services/journeys', () => ({ journeysService }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/utils/permissions', () => ({ permissionChecks: { canManageAgents: () => true } }))

import AgentActionsTab from '@/components/agent/actions/AgentActionsTab.vue'
import AgentJourneysTab from '@/components/agent/journeys/AgentJourneysTab.vue'
import JourneyEditor from '@/components/agent/journeys/JourneyEditor.vue'
import { blankJourney, conditionKindLabel, formatDuration, operatorLabel, stepProblems } from '@/components/agent/journeys/journeyModel'
import { parseParameters, policyLabel } from '@/components/agent/actions/actionPolicies'

// User data that looks like message syntax: it must come out exactly as typed.
const TRICKY = 'Pay {name} | 100% {0}'

const action = (overrides: Record<string, unknown> = {}) => ({
  id: 'a1', agent_id: 'agent-1', name: 'open_page', label: TRICKY, description: 'Navigates.',
  parameters: { type: 'object', properties: {} }, confirm: 'always', confirm_text: null, timeout_s: 20,
  sensitive_form: false, enabled: true, last_registered_at: null, created_at: null, updated_at: null, ...overrides,
})

beforeEach(async () => {
  await applyLocale('en')
  vi.clearAllMocks()
  actionsService.list.mockResolvedValue({ actions: [action()], cap: 30 })
  actionsService.modelView.mockResolvedValue({ name: 'open_page', description: 'Navigates.', parameters: {} })
  journeysService.list.mockResolvedValue([])
  journeysService.templates.mockResolvedValue([{ key: 't', name: 'T', group: 'G', summary: 'S', goal_event: null, steps: ['A'], actions: {} }])
  journeysService.contextKeys.mockResolvedValue([])
})
afterEach(async () => {
  await applyLocale('en')
})

describe('agent actions tab', () => {
  it('speaks French, keeps English unchanged, and follows a live switch', async () => {
    const wrapper = mount(AgentActionsTab, { props: { agentId: 'agent-1' } })
    await flushPromises()
    expect(wrapper.text()).toContain('New action')
    expect(wrapper.text()).toContain('Not registered')
    expect(wrapper.text()).toContain('Always asks')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).toContain('Nouvelle action')
    expect(wrapper.text()).toContain('Non enregistrée')
    expect(wrapper.text()).toContain('Demande toujours')
    expect(wrapper.text()).toContain('1 sur 30 actions.')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('1 of 30 actions.')
  })

  it('shows an action label containing { | % exactly as typed in both languages', async () => {
    const wrapper = mount(AgentActionsTab, { props: { agentId: 'agent-1' } })
    await flushPromises()
    expect(wrapper.text()).toContain(TRICKY)
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).toContain(TRICKY)
    // the delete confirmation names the action by its technical name (not the label)
    const del = wrapper.find('button[aria-label^="Supprimer"]')
    await del.trigger('click')
    expect(wrapper.text()).toContain('open_page')
  })

  it('translates the policy labels and the JSON errors but keeps the stored values', async () => {
    expect(policyLabel('when_overwriting')).toBe('Asks if overwriting')
    expect(parseParameters('{').error).toBe('Arguments must be valid JSON.')
    await applyLocale('fr')
    expect(policyLabel('when_overwriting')).toBe("Demande en cas d'écrasement")
    expect(parseParameters('{').error).toBe('Les arguments doivent être un JSON valide.')
    expect(policyLabel('never')).toBe('Ne demande jamais')
  })

  it('opens the editor in French', async () => {
    await applyLocale('fr')
    const wrapper = mount(AgentActionsTab, { props: { agentId: 'agent-1' } })
    await flushPromises()
    await wrapper.findAll('button').find((b) => b.text().includes('Nouvelle action'))!.trigger('click')
    expect(wrapper.text()).toContain('Ce qu\'elle fait')
    expect(wrapper.text()).toContain('Enregistrer')
  })
})

describe('journeys', () => {
  const mountTab = async () => {
    const wrapper = mount(AgentJourneysTab, { props: { agentId: 'a1' } })
    await flushPromises()
    return wrapper
  }

  it('speaks French with French singular for 0 and 1, plural from 2', async () => {
    const wrapper = await mountTab()
    expect(wrapper.text()).toContain('No journeys yet')
    expect(wrapper.text()).toContain('1 actions declared · 0 context fields seen')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).toContain('Aucun parcours pour le moment')
    expect(wrapper.text()).toContain('1 action déclarée · 0 champ de contexte vu')
    expect(wrapper.text()).toContain('Voir 1 modèle')
  })

  it('uses the plural form from two onward', () => {
    const t = i18n.global.t
    return applyLocale('fr').then(() => {
      expect(t('agentActions.journeys.tab.actionsDeclared', { count: 0 }, 0)).toBe('0 action déclarée')
      expect(t('agentActions.journeys.tab.actionsDeclared', { count: 1 }, 1)).toBe('1 action déclarée')
      expect(t('agentActions.journeys.tab.actionsDeclared', { count: 2 }, 2)).toBe('2 actions déclarées')
    })
  })

  it('translates the model problems and durations at call time', async () => {
    const step = { ...blankJourney().definition.steps[0], title: ' ' }
    expect(stepProblems(step)).toContain('Give the step a title.')
    expect(formatDuration(200)).toBe('3m 20s')
    await applyLocale('fr')
    expect(stepProblems(step)).toContain("Donnez un titre à l'étape.")
    expect(formatDuration(200)).toBe('3min 20s')
  })

  it('shows the raw value for a condition kind, operator or status this build does not know', async () => {
    await applyLocale('fr')
    expect(conditionKindLabel('url')).not.toBe('url')
    expect(conditionKindLabel('geo' as never)).toBe('geo')
    expect(operatorLabel('between')).toBe('between')
    expect(operatorLabel('eq')).not.toContain('agentActions.')

    journeysService.list.mockResolvedValue([
      { ...blankJourney(), id: 'j9', agent_id: 'a1', version: 1, created_at: null, updated_at: null, name: 'J', key: 'k', status: 'archived' as never },
    ])
    const wrapper = await mountTab()
    expect(wrapper.find('.pill').text()).toBe('archived')
  })

  it('edits a journey whose name contains { | % and keeps it literal', async () => {
    const journey = { ...blankJourney(), id: 'j1', agent_id: 'a1', version: 1, created_at: null, updated_at: null, name: TRICKY, key: 'k', status: 'live' as const }
    await applyLocale('fr')
    const wrapper = mount(JourneyEditor, {
      props: { journey, actions: [], contextKeys: [], journeys: [], saving: false },
    })
    await nextTick()
    expect((wrapper.find('#journey-name').element as HTMLInputElement).value).toBe(TRICKY)
    expect(wrapper.text()).toContain('Audience')
    expect(wrapper.text()).toContain('Démarre quand')
    expect(wrapper.text()).toContain('Message de fin')
  })
})
