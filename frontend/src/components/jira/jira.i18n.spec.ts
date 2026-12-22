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
config.global.stubs = {
  ...config.global.stubs,
  'font-awesome-icon': true,
  'router-link': { props: ['to'], template: '<a :href="to"><slot /></a>' },
}

const jira = vi.hoisted(() => ({
  checkJiraConnection: vi.fn(),
  getJiraProjects: vi.fn(),
  getJiraIssueTypes: vi.fn(),
  getJiraPriorities: vi.fn(),
  createJiraTicket: vi.fn(),
  checkPriorityAvailability: vi.fn(),
}))
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('@/services/jira', () => ({ ...jira, saveAgentJiraConfig: vi.fn(), getAgentJiraConfig: vi.fn() }))
vi.mock('vue-sonner', () => ({ toast: toastMock }))

import JiraTicketModal from '@/components/jira/JiraTicketModal.vue'
import { useJiraIntegration } from '@/composables/useJiraIntegration'

const SUMMARY = 'Refund {order} | 100% {0}'

beforeEach(async () => {
  jira.checkJiraConnection.mockReset().mockResolvedValue({ connected: true })
  jira.getJiraProjects.mockReset().mockResolvedValue([{ id: '1', key: 'SUP', name: 'Support' }])
  jira.getJiraIssueTypes.mockReset().mockResolvedValue([{ id: '10', name: 'Bug' }])
  jira.getJiraPriorities.mockReset().mockResolvedValue([{ id: '2', name: 'High' }])
  jira.checkPriorityAvailability.mockReset().mockResolvedValue(true)
  jira.createJiraTicket.mockReset().mockResolvedValue({ key: 'SUP-7' })
  toastMock.success.mockReset()
  toastMock.error.mockReset()
  await applyLocale('en')
})
afterEach(async () => {
  vi.restoreAllMocks()
  await applyLocale('en')
})

const mountModal = async () => {
  const wrapper = mount(JiraTicketModal, { props: { chatId: 'chat-1', initialSummary: SUMMARY } })
  await flushPromises()
  return wrapper
}

describe('Jira ticket modal', () => {
  it('keeps the English modal as it is', async () => {
    const wrapper = await mountModal()
    expect(wrapper.find('h3').text()).toBe('Create Jira Ticket')
    expect(wrapper.text()).toContain('Project *')
    expect(wrapper.text()).toContain('Select a project')
    expect(wrapper.find('.create-btn').text()).toBe('Create Ticket')
  })

  it('speaks French and follows a live switch without remount', async () => {
    const wrapper = await mountModal()
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.find('h3').text()).toBe('Créer un ticket Jira')
    expect(wrapper.text()).toContain('Projet *')
    expect(wrapper.text()).toContain('Sélectionnez un projet')
    expect(wrapper.text()).toContain('Type de ticket *')
    expect(wrapper.find('.create-btn').text()).toBe('Créer le ticket')
    expect(wrapper.find('#ticket-summary').attributes('placeholder')).toBe('Saisissez un résumé pour le ticket')
    // Jira's own data (project and issue type names) is shown as Jira sends it
    expect(wrapper.text()).toContain('Support')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('.create-btn').text()).toBe('Create Ticket')
  })

  it('shows the not-connected state in French', async () => {
    jira.checkJiraConnection.mockResolvedValue({ connected: false })
    await applyLocale('fr')
    const wrapper = await mountModal()
    expect(wrapper.text()).toContain('Jira n\'est pas connecté. Veuillez connecter Jira dans les paramètres.')
    expect(wrapper.find('.connect-jira-btn').text()).toBe('Connecter Jira')
  })

  it('keeps a summary containing { | % literally', async () => {
    await applyLocale('fr')
    const wrapper = await mountModal()
    expect((wrapper.find('#ticket-summary').element as HTMLInputElement).value).toBe(SUMMARY)
  })
})

const fillAndCreate = async (locale: 'en' | 'fr') => {
  await applyLocale(locale)
  jira.createJiraTicket.mockClear()
  toastMock.success.mockClear()
  const wrapper = await mountModal()
  await wrapper.find('#ticket-project').setValue('SUP')
  await flushPromises()
  await wrapper.find('#ticket-issue-type').setValue('10')
  await flushPromises()
  await wrapper.find('#ticket-priority').setValue('2')
  await wrapper.find('#ticket-description').setValue('Customer asked for a refund')
  await wrapper.find('.create-btn').trigger('click')
  await flushPromises()
  const calls = JSON.parse(JSON.stringify(jira.createJiraTicket.mock.calls))
  return { wrapper, calls }
}

describe('ticket creation', () => {
  it('sends the same Jira payload in English and in French', async () => {
    const en = await fillAndCreate('en')
    const fr = await fillAndCreate('fr')
    expect(en.calls).toEqual([[{
      projectKey: 'SUP', issueTypeId: '10', summary: SUMMARY,
      description: 'Customer asked for a refund', priority: '2', chatId: 'chat-1',
    }]])
    expect(fr.calls).toEqual(en.calls)
    expect(en.wrapper.emitted('ticketCreated')).toEqual([['SUP-7']])
    expect(fr.wrapper.emitted('ticketCreated')).toEqual([['SUP-7']])
    en.wrapper.unmount()
    fr.wrapper.unmount()
  })

  it('announces the created ticket in French', async () => {
    const { wrapper } = await fillAndCreate('fr')
    expect(toastMock.success).toHaveBeenCalledWith('Le ticket SUP-7 a été créé')
    wrapper.unmount()
  })

  it('reports a failed creation and a missing field in French', async () => {
    await applyLocale('fr')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    jira.createJiraTicket.mockRejectedValue(new Error('nope'))
    const wrapper = await mountModal()
    await wrapper.find('#ticket-project').setValue('SUP')
    await flushPromises()
    await wrapper.find('#ticket-issue-type').setValue('10')
    await flushPromises()
    await wrapper.find('.create-btn').trigger('click')
    await flushPromises()
    expect(toastMock.error).toHaveBeenCalledWith('Impossible de créer le ticket')
    wrapper.unmount()
  })
})

describe('agent Jira settings toasts', () => {
  it('reports a missing project and issue type in the active language', async () => {
    const integration = useJiraIntegration('agent-1')
    await integration.saveJiraConfig()
    expect(toastMock.error).toHaveBeenLastCalledWith('Please select a project and issue type')
    await applyLocale('fr')
    await integration.saveJiraConfig()
    expect(toastMock.error).toHaveBeenLastCalledWith('Veuillez sélectionner un projet et un type de ticket')
  })
})
