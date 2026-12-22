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

const svc = vi.hoisted(() => ({
  getOrganization: vi.fn(),
  getOrganizationStats: vi.fn(),
  updateOrganization: vi.fn(),
}))
vi.mock('@/services/organization', () => ({ organizationService: svc }))
vi.mock('@/composables/useAuth', () => ({
  useAuth: () => ({ user: { value: { organization_id: 'org-1' } } }),
}))

import Organizations from '@/components/organization/Organizations.vue'
import { useOrganizationSettings } from '@/composables/useOrganizationSettings'

const BUSINESS_HOURS = {
  monday: { start: '09:00', end: '17:00', enabled: true },
  tuesday: { start: '09:00', end: '17:00', enabled: true },
  wednesday: { start: '09:00', end: '17:00', enabled: true },
  thursday: { start: '09:00', end: '17:00', enabled: true },
  friday: { start: '09:00', end: '17:00', enabled: true },
  saturday: { start: '09:00', end: '17:00', enabled: false },
  sunday: { start: '09:00', end: '17:00', enabled: false },
}
const STATS = {
  members_total: 5, members_admins: 2, members_agents: 3, active_now: 1,
  agents_total: 2, agents_live: 1, agents_draft: 1,
  conversations_30d: 1234, conversations_change_pct: 12,
}
const TRICKY = 'Acme {x} | 100% {0}'

const mountPage = async () => {
  const wrapper = mount(Organizations)
  await flushPromises()
  return wrapper
}

beforeEach(async () => {
  // a fresh copy per call: the page edits the hours it is given
  svc.getOrganization.mockReset().mockImplementation(async () => ({
    id: 'org-1', name: 'Acme', domain: 'acme.com', timezone: 'UTC',
    business_hours: JSON.parse(JSON.stringify(BUSINESS_HOURS)), settings: {},
  }))
  svc.getOrganizationStats.mockReset().mockResolvedValue(STATS)
  svc.updateOrganization.mockReset().mockResolvedValue({})
  vi.spyOn(window, 'alert').mockImplementation(() => undefined)
  await applyLocale('en')
})
afterEach(async () => {
  vi.restoreAllMocks()
  await applyLocale('en')
})

describe('organization settings page', () => {
  it('keeps the English page as it is', async () => {
    const wrapper = await mountPage()
    const text = wrapper.text()
    expect(text).toContain('Organization')
    expect(text).toContain('Your workspace profile, hours of operation and team overview.')
    expect(text).toContain('MEMBERS')
    expect(text).toContain('2 admins · 3 agents')
    expect(text).toContain('▲ 12% vs prev')
    expect(text).toContain('Business hours')
    expect(text).toContain('Weekdays 9–5')
    expect(text).toContain('Monday')
    expect(text).toContain('Danger zone')
  })

  it('speaks French and follows a live en to fr to en switch without remount', async () => {
    const wrapper = await mountPage()
    await applyLocale('fr')
    await nextTick()
    const text = wrapper.text()
    expect(text).toContain('Organisation')
    expect(text).toContain('MEMBRES')
    expect(text).toContain('Horaires d\'ouverture')
    expect(text).toContain('En semaine 9 h–17 h')
    expect(text).toContain('Lundi')
    expect(text).toContain('Zone de danger')
    expect(text).toContain('Fuseau horaire')
    expect(wrapper.find('input[placeholder="Nom de l\'organisation"]').exists()).toBe(true)
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('Business hours')
    expect(wrapper.text()).toContain('Monday')
  })

  it('translates the save bar, the success message and the support alerts', async () => {
    await applyLocale('fr')
    const wrapper = await mountPage()
    await wrapper.find('input[type="text"]').setValue('Acme France')
    expect(wrapper.find('.save-bar').text()).toContain('Vous avez des modifications non enregistrées')
    await wrapper.find('.btn-save').trigger('click')
    await flushPromises()
    expect(wrapper.find('.success-message').text()).toBe('Organisation mise à jour')
    // the message is held as a key: it follows the language
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('.success-message').text()).toBe('Organization updated successfully')
    await applyLocale('fr')
    await wrapper.findAll('.danger-btn')[0].trigger('click')
    expect(window.alert).toHaveBeenCalledWith('Pour transférer la propriété, veuillez contacter support@chattermate.chat.')
  })

  it('shows the API error in French when it has a French message and the raw text when it has none', async () => {
    await applyLocale('fr')
    svc.updateOrganization.mockRejectedValueOnce({ response: { data: { detail: 'Organization not found' } } })
    const wrapper = await mountPage()
    await wrapper.find('input[type="text"]').setValue('Acme France')
    await wrapper.find('.btn-save').trigger('click')
    await flushPromises()
    expect(wrapper.find('.error-message').text()).toBe(i18n.global.t('errors.api.orgNotFound'))
    expect(wrapper.find('.error-message').text()).not.toBe('Organization not found')
  })

  it('renders organization data containing { | % literally', async () => {
    svc.getOrganization.mockImplementation(async () => ({
      id: 'org-1', name: TRICKY, domain: 'acme.com', timezone: 'UTC',
      business_hours: JSON.parse(JSON.stringify(BUSINESS_HOURS)), settings: {},
    }))
    await applyLocale('fr')
    const wrapper = await mountPage()
    expect((wrapper.find('input[type="text"]').element as HTMLInputElement).value).toBe(TRICKY)
  })
})

describe('payload invariance', () => {
  const save = async (locale: 'en' | 'fr') => {
    await applyLocale(locale)
    svc.updateOrganization.mockClear()
    const wrapper = await mountPage()
    await wrapper.find('input[type="text"]').setValue('Acme Global')
    await wrapper.findAll('.preset')[0].trigger('click') // weekdays
    await wrapper.findAll('.preset')[1].trigger('click') // every day
    await wrapper.find('.toggle').trigger('click')
    await wrapper.find('.btn-save').trigger('click')
    await flushPromises()
    wrapper.unmount()
    return svc.updateOrganization.mock.calls.map((c) => JSON.parse(JSON.stringify(c)))
  }

  it('sends the same organization update in English and in French', async () => {
    const en = await save('en')
    const fr = await save('fr')
    expect(en).toHaveLength(1)
    expect(en[0][0]).toBe('org-1')
    expect(en[0][1].name).toBe('Acme Global')
    expect(en[0][1].business_hours.monday).toEqual({ start: '09:00', end: '18:00', enabled: false })
    expect(fr).toEqual(en)
  })
})

describe('useOrganizationSettings messages', () => {
  it('reports "no changes" in the active language', async () => {
    const settings = useOrganizationSettings()
    await settings.loadOrganizationData()
    await settings.updateOrganization()
    expect(settings.message.value).toBe('No changes to save')
    await applyLocale('fr')
    expect(settings.message.value).toBe('Aucune modification à enregistrer')
  })
})
