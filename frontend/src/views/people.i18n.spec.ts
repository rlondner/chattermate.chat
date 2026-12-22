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

const h = vi.hoisted(() => ({ items: [] as any[], total: 0, person: null as any }))
const people = vi.hoisted(() => ({
  listPeople: vi.fn(), getStats: vi.fn(), getPerson: vi.fn(), markAsCustomer: vi.fn(),
  updatePerson: vi.fn(), getCrmStatus: vi.fn(), syncToCrm: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))

vi.mock('@/layouts/DashboardLayout.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('@/services/people', () => ({ peopleService: people }))
vi.mock('@/services/channels', () => ({ default: { listActiveWhatsAppAccounts: vi.fn(async () => []) } }))
vi.mock('@/services/journeys', () => ({
  journeysService: {
    forPerson: vi.fn(async () => [{
      journey_id: 'j1', journey_name: 'Onboarding {x}', status: 'finished', started_at: '2026-01-05T10:00:00Z',
      finished_at: null, goal_at: '2026-01-07T10:00:00Z', current_step_id: 's2',
      steps: [
        { step_id: 's1', title: 'Welcome', reached_at: '2026-01-05T10:00:00Z', done_at: '2026-01-05T11:00:00Z', skipped_at: null, done_by: 'action:send_email' },
        { step_id: 's2', title: 'Setup', reached_at: '2026-01-06T10:00:00Z', done_at: null, skipped_at: null, done_by: null },
      ],
    }]),
  },
}))
vi.mock('@/composables/useFeatureLock', () => ({ useFeatureLock: () => ({ isLocked: () => false }) }))
vi.mock('@/utils/permissions', () => ({ permissionChecks: { canManagePeople: () => true } }))
vi.mock('@/utils/storage', () => ({
  subscriptionStorage: { hasFeature: () => true, isSubscriptionActive: () => true },
}))
vi.mock('@/components/conversations/NewWhatsAppConversation.vue', () => ({ default: { template: '<div />' } }))
vi.mock('vue-sonner', () => ({ toast }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({ hasEnterpriseModule: false, moduleImports: {}, enterpriseComponent: () => ({ render: () => null }) }),
}))

import PeopleView from '@/views/PeopleView.vue'

const WEIRD = 'Zoë {name} | 100%'
const row = (id: string, extra = {}) => ({
  id, name: null, email: null, phone: null, is_anonymous: false, lead_stage: 'lead', qualified: false,
  source: { channel: 'widget' }, captured_at: '2026-01-05T10:00:00Z', last_activity: '2026-01-06T10:00:00Z', synced: false, ...extra,
})
const detail = (extra = {}) => ({
  id: 'p1', name: WEIRD, email: 'z@x.test', phone: '+33 6 00 00 00 00', identified: true, is_anonymous: false,
  lead_stage: 'lead', qualified: true, source: null, created_at: null, lead_qualified_at: null, meta_data: null,
  summary: 'Wants a demo', captured_attributes: { Company: 'Acme {inc}' },
  timeline: [{ stage: 'visitor', at: '2026-01-05T10:00:00Z' }, { stage: 'lead', at: 'not-a-date' }],
  conversations: [{ session_id: 's1', agent_name: null, status: 'closed', last_message: null, created_at: '2026-01-05T10:00:00Z' }],
  ...extra,
})

beforeEach(async () => {
  vi.clearAllMocks()
  h.items = [row('p1', { name: WEIRD, email: 'z@x.test' }), row('p2', { is_anonymous: true, lead_stage: 'visitor', captured_at: null, last_activity: 'garbage' })]
  h.total = 2
  h.person = detail()
  people.listPeople.mockImplementation(async () => ({ items: h.items, total: h.total, page: 1, page_size: 20 }))
  people.getStats.mockResolvedValue({ total_people: 2, anonymous: 4, signed_in: 1, new_leads_7d: 1500, customers: 0, synced_to_crm: 0 })
  people.getPerson.mockImplementation(async () => h.person)
  people.markAsCustomer.mockImplementation(async () => ({ ...h.person, lead_stage: 'customer' }))
  people.getCrmStatus.mockResolvedValue({ connected_providers: [], synced: [] })
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

const mountView = async () => {
  const w = mount(PeopleView)
  await flushPromises()
  return w
}
const openDrawer = async (w: Awaited<ReturnType<typeof mountView>>) => {
  await w.findAll('.pv-row')[0].trigger('click')
  await flushPromises()
}

describe('PeopleView i18n', () => {
  it('shows English by default', async () => {
    const w = await mountView()
    for (const s of ['People', 'TOTAL PEOPLE', 'NEW LEADS · 7D', 'Visitors', 'Signed in', 'Last activity', 'Anonymous visitor', 'Lead']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('.pv-search').attributes('placeholder')).toBe('Search name, email or company…')
    expect(w.find('.pv-foot').text()).toContain('2 people')
    expect(w.find('.pv-foot').text()).toContain('Page 1 / 1')
  })

  it('shows French when mounted in fr', async () => {
    await applyLocale('fr')
    const w = await mountView()
    for (const s of ['Contacts', 'TOTAL DES CONTACTS', 'NOUVEAUX LEADS · 7 J', 'Visiteurs', 'Connectés', 'Dernière activité', 'Visiteur anonyme']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('.pv-search').attributes('placeholder')).toBe('Rechercher un nom, un e-mail ou une société…')
    expect(w.find('.pv-foot').text()).toContain('Page 1 / 1')
    expect(w.text()).not.toContain('Last activity')
  })

  it('formats counts and dates in the active language and keeps the dash for a missing or invalid date', async () => {
    await applyLocale('fr')
    const w = await mountView()
    expect(w.find('.pv-kpi-value.accent').text()).toBe(new Intl.NumberFormat('fr-FR').format(1500))
    const [first, second] = w.findAll('.pv-row')
    expect(first.find('.pv-captured .rcards-value').text()).toBe('5 janv.')
    expect(second.find('.pv-captured .rcards-value').text()).toBe('—')
    expect(second.find('.pv-activity .rcards-value').text()).toBe('—')
    await applyLocale('en')
    await nextTick()
    expect(w.findAll('.pv-row')[0].find('.pv-captured .rcards-value').text()).toBe('Jan 5')
  })

  it('follows a live en -> fr -> en switch without remounting', async () => {
    const w = await mountView()
    expect(w.find('.pv-title').text()).toBe('People')
    await applyLocale('fr')
    await nextTick()
    expect(w.find('.pv-title').text()).toBe('Contacts')
    expect(w.findAll('.pv-tab')[0].text()).toBe('Tous')
    expect(w.find('.pv-badge').text()).toBe('Lead')
    expect(w.findAll('.pv-badge')[1].text()).toBe('Visiteur')
    await applyLocale('en')
    await nextTick()
    expect(w.find('.pv-title').text()).toBe('People')
    expect(w.findAll('.pv-badge')[1].text()).toBe('Visitor')
  })

  it('uses French singular for 0 and 1 and plural from 2 (rendered)', async () => {
    await applyLocale('fr')
    const w = await mountView()
    expect(w.find('.pv-foot span').text()).toBe('2 contacts')
    h.total = 1
    h.items = [h.items[0]]
    await w.findAll('.pv-tab')[1].trigger('click')
    await flushPromises()
    expect(w.find('.pv-foot span').text()).toBe('1 contact')
    h.total = 0
    h.items = []
    await w.findAll('.pv-tab')[2].trigger('click')
    await flushPromises()
    expect(w.find('.pv-foot span').text()).toBe('0 contact')
    expect(w.find('.pv-empty').text()).toBe('Aucun contact ne correspond à ce filtre.')
  })

  it('translates the signed-in empty state', async () => {
    await applyLocale('fr')
    h.items = []
    h.total = 0
    const w = await mountView()
    await w.findAll('.pv-tab')[5].trigger('click')
    await flushPromises()
    expect(w.find('.pv-empty').text()).toContain('Aucun utilisateur connecté pour l\'instant.')
  })

  it('renders a person name containing { | % literally', async () => {
    await applyLocale('fr')
    const w = await mountView()
    expect(w.find('.pv-name').text()).toBe(WEIRD)
  })

  it('translates the failure toast', async () => {
    await applyLocale('fr')
    people.listPeople.mockRejectedValueOnce(new Error('boom'))
    await mountView()
    expect(toast.error).toHaveBeenCalledWith('Impossible de charger les contacts')
  })

  it('sends identical list requests whatever the UI language (filter, tab, search)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const run = async (locale: 'en' | 'fr') => {
        people.listPeople.mockClear()
        await applyLocale(locale)
        const w = await mountView()
        await w.findAll('.pv-tab')[2].trigger('click')
        await flushPromises()
        await w.findAll('.pv-tab')[4].trigger('click')
        await flushPromises()
        await w.find('.pv-search').setValue('zoë')
        vi.advanceTimersByTime(400)
        await flushPromises()
        const calls = JSON.stringify(people.listPeople.mock.calls)
        w.unmount()
        return calls
      }
      const en = await run('en')
      const fr = await run('fr')
      expect(fr).toBe(en)
      expect(en).toContain('"stage":"lead"')
      expect(en).toContain('"view":"anonymous"')
      expect(en).toContain('"search":"zoë"')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('PersonDetailDrawer i18n', () => {
  it('translates the drawer, journeys, statuses and keeps data verbatim', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await openDrawer(w)
    const d = w.find('.pdd').text()
    for (const s of ['COORDONNÉES', 'Modifier', 'Aucun CRM connecté.', 'Marquer comme client', 'Envoyer un message sur WhatsApp', 'SYNTHÈSE IA', 'CYCLE DE VIE', 'ATTRIBUTS RECUEILLIS', 'PARCOURS', 'Terminé', 'terminée · send_email', 'étape en cours', 'Qualifié', 'clôturée', 'Agent']) {
      expect(d).toContain(s)
    }
    expect(d).toContain(WEIRD)
    expect(d).toContain('Onboarding {x}')
    expect(d).toContain('Acme {inc}')
    expect(d).toContain('Wants a demo')
    expect(d).toContain('Objectif atteint')
    expect(d).not.toMatch(/Marquer comme client.*Marked/)
  })

  it('shows the dash for a missing or invalid date and a locale date otherwise', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await openDrawer(w)
    const times = w.findAll('.pdd-tl-time').map((t) => t.text())
    expect(times[0]).toContain('5 janv.')
    expect(times[1]).toBe('—')
  })

  it('follows a live language switch inside the open drawer', async () => {
    const w = await mountView()
    await openDrawer(w)
    expect(w.find('.pdd').text()).toContain('CONTACT')
    await applyLocale('fr')
    await nextTick()
    expect(w.find('.pdd').text()).toContain('COORDONNÉES')
    expect(w.find('.pdd').text()).toContain('Terminé')
    await applyLocale('en')
    await nextTick()
    expect(w.find('.pdd').text()).toContain('CONTACT')
    expect(w.find('.pdd').text()).toContain('Finished')
  })

  it('translates the mark-as-customer toast and sends the same request in every language', async () => {
    const calls: string[] = []
    for (const locale of ['en', 'fr'] as const) {
      people.markAsCustomer.mockClear()
      toast.success.mockClear()
      await applyLocale(locale)
      const w = await mountView()
      await openDrawer(w)
      await w.find('.pdd-mark').trigger('click')
      await flushPromises()
      calls.push(JSON.stringify(people.markAsCustomer.mock.calls))
      expect(toast.success).toHaveBeenCalledWith(locale === 'fr' ? 'Marqué comme client' : 'Marked as customer')
      w.unmount()
    }
    expect(calls[1]).toBe(calls[0])
  })

  it('translates the contact edit form and sends the same payload in every language', async () => {
    const payloads: string[] = []
    for (const locale of ['en', 'fr'] as const) {
      people.updatePerson.mockClear()
      people.updatePerson.mockImplementation(async () => h.person)
      await applyLocale(locale)
      const w = await mountView()
      await openDrawer(w)
      await w.find('.pdd-edit-link').trigger('click')
      if (locale === 'fr') {
        expect(w.find('.pdd-edit').text()).toContain('Téléphone')
        expect(w.find('.pdd-edit').text()).toContain('Annuler')
        expect(w.find('.pdd-edit').text()).toContain('Enregistrer')
      }
      await w.findAll('.pdd-edit input')[0].setValue('Léa {x}')
      await w.find('.pdd-edit-btn.primary').trigger('click')
      await flushPromises()
      payloads.push(JSON.stringify(people.updatePerson.mock.calls))
      w.unmount()
    }
    expect(payloads[1]).toBe(payloads[0])
    expect(payloads[0]).toContain('Léa {x}')
  })

  it('shows a French error toast with the API detail when marking fails', async () => {
    await applyLocale('fr')
    people.markAsCustomer.mockRejectedValueOnce({ response: { status: 500 } })
    const w = await mountView()
    await openDrawer(w)
    await w.find('.pdd-mark').trigger('click')
    await flushPromises()
    expect(toast.error).toHaveBeenCalledWith('Impossible de marquer ce contact comme client', { description: undefined })
  })
})
