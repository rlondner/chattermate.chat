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
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { i18n, applyLocale } from '@/i18n'

const state = vi.hoisted(() => ({
  phase: { value: 'populated' },
  filtered: { value: false },
  settings: null as null | { value: unknown },
}))

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ params: { id: 't1' }, query: {} }),
}))
vi.mock('@/services/user', () => ({ userService: { getCurrentUser: () => ({ organization_id: 'o1' }) } }))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/utils/permissions', () => ({
  permissionChecks: {
    canManageTickets: () => true,
    canApproveTicketActions: () => true,
    canManageOrganization: () => true,
  },
}))
vi.mock('@/composables/useUsers', () => ({
  useUsers: () => ({ users: ref([]), fetchUsers: vi.fn().mockResolvedValue([]) }),
}))
vi.mock('@/services/people', () => ({ peopleService: { listPeople: vi.fn().mockResolvedValue({ items: [] }) } }))
vi.mock('@/services/tickets', () => ({
  ticketService: { draftFromSession: vi.fn() },
  dbConnectorService: { list: vi.fn().mockResolvedValue([]) },
}))
vi.mock('@/services/mcp', () => ({
  mcpService: { getOrganizationMCPTools: vi.fn().mockResolvedValue([]) },
}))
vi.mock('@/composables/useTicketsWorkspace', () => ({
  useTicketsWorkspace: () => ({
    tickets: ref(
      state.phase.value === 'populated'
        ? [
            {
              id: 't1', display_number: 'TKT-1', title: 'Refund never arrived', status: 'awaiting_approval',
              priority: 'high', ai_state: 'awaiting', tags: [], updated_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
            },
          ]
        : [],
    ),
    stats: ref({ open: 4, awaiting_approval: 1, sla_breaching: 0, csat_responses: 0, csat_window_days: 30 }),
    pagination: ref(null),
    page: ref(1),
    filters: reactive({ status: 'all', priority: 'all', assignee: 'all', ai: 'all', search: '', sort: 'updated' }),
    phase: ref(state.phase.value),
    error: ref(null),
    planGated: ref(false),
    hasActiveFilters: ref(state.filtered.value),
    refresh: vi.fn(),
    clearFilters: vi.fn(),
  }),
}))
const SETTINGS = {
  autonomy_level: 2, auto_investigate_on_create: true, csat_enabled: true, alert_webhook_enabled: false,
  jira_escalation_enabled: true, jira_escalation_priority: 'high', confirmation_timeout_hours: 72,
  sla_targets: null, created_template: null, resolved_template: null, investigation_mcp_tool_ids: [],
}
vi.mock('@/composables/useTicketingSettings', async () => {
  const { ref } = await import('vue')
  return {
    useTicketingSettings: () => {
      state.settings = ref(null)
      return {
        settings: state.settings, isLoading: ref(false), isSaving: ref(false), error: ref(null),
        planGated: ref(false), save: vi.fn(),
      }
    },
  }
})
vi.mock('@/composables/useTicketDetail', () => ({
  useTicketDetail: () => ({
    detail: ref({ can_notify_customer: true, linked_session_ids: [] }),
    investigation: ref(null),
    ticket: ref({
      id: 't1', display_number: 'TKT-1', title: 'Refund never arrived', status: 'open', priority: 'high',
      description: '', severity: 2,
    }),
    activities: ref([]), hasActiveRun: ref(false), isLoading: ref(false), isSavingComment: ref(false),
    isRcaBusy: ref(false), error: ref(null),
    setStatus: vi.fn(), setPriority: vi.fn(), setSeverity: vi.fn(), setTitle: vi.fn(), setDescription: vi.fn(),
    setAssignee: vi.fn(), setCustomer: vi.fn(), addComment: vi.fn(), resolve: vi.fn(), reopen: vi.fn(),
    investigate: vi.fn(), saveRcaDraft: vi.fn(), sendRcaToCustomer: vi.fn(), approveProposal: vi.fn(), rejectProposal: vi.fn(),
  }),
}))

import TicketsView from '@/views/TicketsView.vue'
import TicketDetailView from '@/views/TicketDetailView.vue'
import TicketingSettings from '@/views/settings/TicketingSettings.vue'
import TicketCreateModal from '@/components/tickets/TicketCreateModal.vue'

const Layout = { template: '<div><slot /></div>' }
const mountView = (comp: object, props: Record<string, unknown> = {}) =>
  mount(comp, {
    props,
    global: {
      plugins: [i18n],
      stubs: { DashboardLayout: Layout, 'font-awesome-icon': true, 'router-link': { template: '<a><slot /></a>' }, Teleport: true },
    },
  })

describe('tickets area language', () => {
  beforeEach(async () => {
    state.phase.value = 'populated'
    state.filtered.value = false
    await applyLocale('en')
  })
  afterEach(() => applyLocale('en'))

  it('tickets list: English by default, French on demand, live switch', async () => {
    const wrapper = mountView(TicketsView)
    await flushPromises()
    expect(wrapper.text()).toContain('New ticket')
    expect(wrapper.text()).toContain('Awaiting approval')
    expect(wrapper.find('.page-subtitle').text()).toContain('The AI investigates in the open')

    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('.new-ticket-btn').text()).toContain('Nouveau ticket')
    const rowText = wrapper.find('.table-row').text()
    expect(rowText).toContain('Refund never arrived') // user data untouched
    expect(rowText).toContain("En attente d'approbation") // status label through key lookup
    expect(rowText).toContain('Élevée')
    expect(wrapper.find('.table-head').text()).toContain('Priorité')
    expect(wrapper.find('select[aria-label="Filtrer par priorité"]').exists()).toBe(true)

    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.new-ticket-btn').text()).toContain('New ticket')
    expect(wrapper.find('.table-row').text()).toContain('High')
  })

  it('empty state', async () => {
    state.phase.value = 'empty'
    await applyLocale('fr')
    const wrapper = mountView(TicketsView)
    await flushPromises()
    expect(wrapper.text()).toContain('Aucun ticket pour le moment')
  })

  it('detail view and resolve panel', async () => {
    await applyLocale('fr')
    const wrapper = mountView(TicketDetailView)
    await flushPromises()
    expect(wrapper.text()).toContain('Copier le lien')
    expect(wrapper.find('select[aria-label="Statut"]').exists()).toBe(true)
    const resolve = wrapper.findAll('button').find((b) => b.text().startsWith('Résoudre'))!
    await resolve.trigger('click')
    expect(wrapper.text()).toContain('Résoudre et prévenir le client')
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.text()).toContain('Resolve & notify customer')
  })

  it('create modal', async () => {
    await applyLocale('fr')
    const wrapper = mountView(TicketCreateModal, { open: true })
    await flushPromises()
    expect(wrapper.text()).toContain('Nouveau ticket')
    expect(wrapper.text()).toContain('Créer le ticket')
    expect(wrapper.find('input[placeholder="Bref résumé du problème…"]').exists()).toBe(true)
  })

  it('ticketing settings keep the customer-bound default templates in English', async () => {
    await applyLocale('fr')
    const wrapper = mountView(TicketingSettings)
    state.settings!.value = SETTINGS // loaded after mount, as the real composable does
    await flushPromises()
    expect(wrapper.find('.page-title').text()).toBe('Paramètres de gestion des tickets')
    expect(wrapper.text()).toContain("Niveau d'autonomie")
    const templates = wrapper.findAll('textarea.template-input').map((t) => (t.element as HTMLTextAreaElement).value)
    expect(templates[0]).toContain("we've opened ticket [ticket]")
    expect(templates[1]).toContain('Good news [customer]')
  })
})
