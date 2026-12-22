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

const channels = vi.hoisted(() => ({
  listWhatsAppTemplates: vi.fn(),
  sendWhatsAppTemplate: vi.fn(),
  startWhatsAppConversation: vi.fn(),
}))
vi.mock('@/services/channels', () => ({ default: channels }))
vi.mock('@/services/people', () => ({ peopleService: { listPeople: vi.fn().mockResolvedValue({ items: [] }) } }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('vue-sonner', () => ({ toast }))

import NewWhatsAppConversation from '@/components/conversations/NewWhatsAppConversation.vue'
import WhatsAppTemplatePicker from '@/components/conversations/WhatsAppTemplatePicker.vue'
import QuickReplyChips from '@/components/conversations/QuickReplyChips.vue'
import VisitorFeedbackMark from '@/components/conversations/VisitorFeedbackMark.vue'

const template = {
  name: 'order_update', language: 'en_US', status: 'APPROVED', category: 'UTILITY',
  components: [{ type: 'BODY', text: 'Hi, your order shipped.' }],
}

beforeEach(async () => {
  await applyLocale('en')
  vi.clearAllMocks()
  channels.listWhatsAppTemplates.mockResolvedValue([template])
})
afterEach(async () => { await applyLocale('en') })

describe('new WhatsApp conversation', () => {
  const mountModal = () => mount(NewWhatsAppConversation, {
    props: { accounts: [{ id: 'a1', display_name: 'Sales', external_account_id: '1' }] as never },
  })

  it('shows the modal in French, and the English text by default', async () => {
    const en = mountModal()
    await flushPromises()
    expect(en.text()).toContain('New WhatsApp conversation')
    expect(en.text()).toContain('Send and open conversation')
    en.unmount()

    await applyLocale('fr')
    const wrapper = mountModal()
    await flushPromises()
    expect(wrapper.text()).toContain('Nouvelle conversation WhatsApp')
    expect(wrapper.text()).toContain('Envoyer et ouvrir la conversation')
    expect(wrapper.text()).toContain('Annuler')
    expect(wrapper.find('input.nwc-input').attributes('placeholder')).toBe('+33 6 12 34 56 78')
    // the approved template row shows the template's own text untouched
    expect(wrapper.text()).toContain('Hi, your order shipped.')
  })

  it('hints at the phone format in French and flips back live', async () => {
    await applyLocale('fr')
    const wrapper = mountModal()
    await flushPromises()
    await wrapper.find('input.nwc-input').setValue('12')
    expect(wrapper.find('.nwc-hint').text()).toBe('Format international avec indicatif du pays, par ex. +33…')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('.nwc-hint').text()).toBe('International format with country code, e.g. +91…')
  })

  it('reports a failed start in French', async () => {
    channels.startWhatsAppConversation.mockRejectedValue({ response: { status: 500 } })
    await applyLocale('fr')
    const wrapper = mountModal()
    await flushPromises()
    await wrapper.find('input.nwc-input').setValue('+33612345678')
    await wrapper.find('.tps-option').trigger('click')
    await flushPromises()
    await wrapper.find('.modal-btn-primary').trigger('click')
    await flushPromises()
    expect(toast.error).toHaveBeenCalledWith('Impossible de démarrer la conversation', expect.objectContaining({ description: expect.any(String) }))
  })
})

describe('template picker', () => {
  it('confirms a sent template in French', async () => {
    channels.sendWhatsAppTemplate.mockResolvedValue({})
    await applyLocale('fr')
    const wrapper = mount(WhatsAppTemplatePicker, { props: { accountId: 'a1', sessionId: 's1' } })
    await flushPromises()
    expect(wrapper.text()).toContain('Envoyer un modèle')
    expect(wrapper.text()).toContain('Aperçu')
    await wrapper.find('.modal-btn-primary').trigger('click')
    await flushPromises()
    expect(toast.success).toHaveBeenCalledWith('Modèle envoyé', { description: 'Le client peut répondre pendant les 24 prochaines heures.' })
  })
})

describe('small message parts', () => {
  it('describes the offered choices and the visitor feedback in French', async () => {
    await applyLocale('fr')
    const chips = mount(QuickReplyChips, { props: { sent: { as_text: true, choices: [{ id: '1', text: 'Yes please' }] } } })
    expect(chips.attributes('aria-label')).toBe('Choix proposés (envoyés sous forme de liste numérotée)')
    expect(chips.text()).toBe('Yes please')
    const mark = mount(VisitorFeedbackMark, { props: { value: 'down' } })
    expect(mark.attributes('aria-label')).toBe('Le visiteur a trouvé cette réponse peu utile')
  })
})
