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
import { reactive } from 'vue'
import { flushPromises, mount, config } from '@vue/test-utils'
import { i18n, applyLocale } from '@/i18n'
import en from '@/locales/en/inbox.json'
import enNotifications from '@/locales/en/notifications.json'
import enPwa from '@/locales/en/pwa.json'
import fr from '@/locales/fr/inbox.json'
import frNotifications from '@/locales/fr/notifications.json'
import frPwa from '@/locales/fr/pwa.json'

config.global.stubs = { ...config.global.stubs, 'font-awesome-icon': true }
config.global.plugins = [...(config.global.plugins ?? []), i18n]

const route = reactive<{ query: Record<string, unknown> }>({ query: {} })
const router = {
  replace: vi.fn(({ query }) => { route.query = query }),
  push: vi.fn(({ query }) => { route.query = query }),
  back: vi.fn(),
  currentRoute: { get value() { return route } },
}
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
  useRouter: () => router,
}))
vi.mock('@/composables/useBreakpoint', async () => {
  const { ref: vueRef } = await import('vue')
  return { useBreakpoint: () => ({ isMobile: vueRef(false), isTablet: vueRef(false), isBelowWide: vueRef(false), hasTouchKeyboard: vueRef(false) }) }
})
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({
    hasEnterpriseModule: false,
    moduleImports: { promoUsageCard: 'promo' },
    enterpriseComponent: () => ({ render: () => null }),
  }),
}))
const chat = vi.hoisted(() => ({ getRecentChats: vi.fn(), getInboxCounts: vi.fn(), getChatDetail: vi.fn() }))
vi.mock('@/services/chat', async () => {
  const { default: emitter } = await import('@/utils/emitter')
  return { chatService: chat, localDayStart: () => '2026-11-13T00:00:00.000Z', inboxChanged: () => emitter.emit('inbox-changed') }
})
vi.mock('@/services/socket', () => ({
  socketService: { connect: vi.fn(), emit: vi.fn(), on: vi.fn(), off: vi.fn(), onReconnect: vi.fn(), offReconnect: vi.fn() },
}))
vi.mock('@/services/user', () => ({ userService: { getUserId: () => 'me', getCurrentUser: () => ({ id: 'me', role: { permissions: [] } }) } }))
vi.mock('@/services/users', () => ({ listTeammates: vi.fn().mockResolvedValue([]) }))
vi.mock('@/services/agent', () => ({ agentService: { getAgentRoster: vi.fn().mockResolvedValue([]) } }))
vi.mock('@/services/channels', () => ({ default: { listActiveWhatsAppAccounts: vi.fn().mockResolvedValue([]) } }))

import InboxShell from '@/components/inbox/InboxShell.vue'
import ThreadBanner from '@/components/inbox/ThreadBanner.vue'
import ThreadPane from '@/components/inbox/ThreadPane.vue'
import JiraTicketModal from '@/components/jira/JiraTicketModal.vue'
import ThreadComposer from '@/components/inbox/ThreadComposer.vue'
import MessageStatusTicks from '@/components/conversations/MessageStatusTicks.vue'
import { elapsedLabel, waitDuration } from '@/components/inbox/inboxTime'
import { dayLabel } from '@/components/inbox/threadContent'
import { rowChips } from '@/components/inbox/inboxPresentation'
import { inboxViewGroups } from '@/components/inbox/inboxViews'
import type { ChatDetail } from '@/types/chat'

const NOW = new Date('2026-11-13T12:00:00Z')
const ago = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString()

const conversation = (id: string, name: string) => ({
  session_id: id,
  customer: { id: `c-${id}`, email: `${id}@example.com`, full_name: name },
  agent: { id: 'a', name: 'Bot', display_name: null },
  last_message: 'Hello there',
  updated_at: ago(1),
  message_count: 1,
  user_id: null,
  status: 'open',
  channel: 'web',
})

beforeEach(async () => {
  await applyLocale('en')
  route.query = {}
  localStorage.clear()
  chat.getRecentChats.mockReset().mockResolvedValue([conversation('s1', 'Maya')])
  chat.getInboxCounts.mockReset().mockResolvedValue({ open: 1, waiting_for_human: 0, assigned_to_me: 0, ai_handling: 1, negative: 0, resolved_by_ai_today: 0, channels: { web: 1 } })
  chat.getChatDetail.mockReset().mockResolvedValue({ ...conversation('s1', 'Maya'), messages: [], created_at: '', group_id: null })
})
afterEach(async () => {
  document.body.innerHTML = ''
  await applyLocale('en')
})

describe('inbox in French', () => {
  const shell = () => mount(InboxShell, {
    attachTo: document.body,
    global: { stubs: { ThreadPane: true, DetailsPanel: true, NewWhatsAppConversation: true, ShortcutsSheet: true, PushOffNotice: true } },
  })

  it('shows the views, list chrome and empty thread in French', async () => {
    await applyLocale('fr')
    const wrapper = shell()
    await flushPromises()
    expect(wrapper.find('.views h1').text()).toBe('Boîte de réception')
    expect(wrapper.text()).toContain('Votre boîte')
    expect(wrapper.text()).toContain('Attente la plus longue')
    expect(wrapper.find('input[type="search"]').attributes('placeholder')).toBe('Rechercher des clients, commandes ou messages')
    // The channel's name, not the customer's message, is chrome: the message stays as written
    expect(wrapper.text()).toContain('Chat web')
    expect(wrapper.text()).toContain('Hello there')
    wrapper.unmount()
  })

  it('keeps the English UI by default and follows a live switch en -> fr -> en', async () => {
    const wrapper = shell()
    await flushPromises()
    expect(wrapper.find('.views h1').text()).toBe('Inbox')
    expect(wrapper.text()).toContain('Waiting longest')
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('.views h1').text()).toBe('Boîte de réception')
    expect(wrapper.text()).toContain('Toutes ouvertes')
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.views h1').text()).toBe('Inbox')
    expect(wrapper.text()).toContain('All open')
    wrapper.unmount()
  })

  it('shows the empty state of the view in French', async () => {
    await applyLocale('fr')
    chat.getRecentChats.mockResolvedValue([])
    const wrapper = shell()
    await flushPromises()
    expect(wrapper.text()).toContain('Aucune conversation ouverte.')
    wrapper.unmount()
  })
})

describe('thread chrome in French', () => {
  const baseChat = (fields: Partial<ChatDetail> = {}) => ({
    session_id: 's1',
    customer: { id: 'c1', email: 'maya@example.com', full_name: 'Maya Richter' },
    agent: { id: 'a1', name: 'Bot', display_name: 'Assistant', ai_replies_enabled: true },
    messages: [], created_at: ago(30), updated_at: ago(6), user_id: null, group_id: null,
    status: 'transferred', channel: 'whatsapp', handed_over_at: ago(6), ...fields,
  }) as unknown as ChatDetail

  it('translates the waiting banner and its actions', async () => {
    await applyLocale('fr')
    const wrapper = mount(ThreadBanner, {
      props: { chat: baseChat(), currentUserId: 'me', now: NOW, canManage: true, assignees: [{ id: 'asha', label: 'Asha' }], busy: false },
    })
    expect(wrapper.text()).toContain('Maya Richter attend depuis 6 minutes.')
    expect(wrapper.text()).toContain('Assistant a transféré cette conversation.')
    expect(wrapper.text()).toContain('Prendre le chat')
    expect(wrapper.text()).toContain('Attribuer à…')
  })

  it('translates the composer tabs, caption and send button', async () => {
    await applyLocale('fr')
    const wrapper = mount(ThreadComposer, {
      props: { modelValue: '', mode: 'reply', canReply: true, canTakeOver: false, canSend: true, hasFiles: false, showTemplateNotice: true, teammates: [] },
    })
    expect(wrapper.text()).toContain('Répondre')
    expect(wrapper.text()).toContain('Envoyer')
    expect(wrapper.text()).toContain('Le client verra ce message')
    expect(wrapper.text()).toContain('La fenêtre de 24 heures de ce client est fermée')
    expect(wrapper.find('textarea').attributes('placeholder')).toBe('Saisissez un message ou collez une capture d\'écran')
  })

  it('labels a delivery tick in French and re-renders on a switch', async () => {
    const wrapper = mount(MessageStatusTicks, { props: { status: 'delivered' } })
    expect(wrapper.attributes('title')).toBe('Delivered')
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.attributes('title')).toBe('Distribué')
  })
})

describe('inbox helpers follow the language', () => {
  it('writes elapsed times, waits and days in French, with 0 and 1 singular', async () => {
    await applyLocale('fr')
    expect(elapsedLabel(ago(0.2), NOW)).toBe('maint.')
    expect(elapsedLabel(ago(6), NOW)).toBe('6 min')
    expect(elapsedLabel(ago(125), NOW)).toBe('2 h')
    expect(waitDuration(1)).toBe('1 minute')
    expect(waitDuration(6)).toBe('6 minutes')
    expect(waitDuration(125)).toBe('2 heures 5 minutes')
    expect(dayLabel(NOW, NOW)).toBe('Aujourd\'hui')
    expect(i18n.global.t('inbox.row.unread', { count: 0 }, 0)).toBe('0 non lu')
    expect(i18n.global.t('inbox.row.unread', { count: 1 }, 1)).toBe('1 non lu')
    expect(i18n.global.t('inbox.row.unread', { count: 2 }, 2)).toBe('2 non lus')
  })

  it('translates the conversation chips and the view headings, not the customer data', async () => {
    await applyLocale('fr')
    const chips = rowChips({ status: 'transferred', handed_over_at: ago(9), agent: { name: 'bot', display_name: 'Maya' } }, 'me', NOW)
    expect(chips[0].text).toBe('En attente depuis 9 min · en retard')
    expect(rowChips({ status: 'open', agent: { name: 'bot', display_name: 'Maya' } }, 'me', NOW)[0].text).toBe('IA · Maya')
    const groups = inboxViewGroups(null)
    expect(groups.map((g) => g.heading)).toEqual([null, 'Agents IA', 'Vues enregistrées'])
  })
})

describe('message catalogues', () => {
  const leaves = (obj: Record<string, unknown>, prefix: string): string[] =>
    Object.entries(obj).flatMap(([k, v]) =>
      typeof v === 'string' ? [`${prefix}.${k}`] : leaves(v as Record<string, unknown>, `${prefix}.${k}`))

  it.each(['en', 'fr'] as const)('every inbox, notifications and pwa message compiles in %s', async (locale) => {
    await applyLocale(locale)
    const catalogues = locale === 'en'
      ? [['inbox', en], ['notifications', enNotifications], ['pwa', enPwa]]
      : [['inbox', fr], ['notifications', frNotifications], ['pwa', frPwa]]
    for (const [name, catalogue] of catalogues as Array<[string, Record<string, unknown>]>) {
      for (const key of leaves(catalogue, name)) {
        expect(() => i18n.global.t(key, { n: 2, count: 2 }, 2), key).not.toThrow()
      }
    }
  })
})

describe('customer-bound text never follows the UI language', () => {
  it('pre-fills the reply box with the fixed English Jira line while the UI is French', async () => {
    await applyLocale('fr')
    const detail = { ...conversation('s1', 'Maya'), messages: [], created_at: '', group_id: null } as unknown as ChatDetail
    const wrapper = mount(ThreadPane, {
      attachTo: document.body,
      props: { chat: detail, detailsOpen: false, teammates: [], now: NOW, showBack: false },
      global: { stubs: { JiraTicketModal: true, TicketCreateModal: true, WhatsAppTemplatePicker: true } },
    })
    await flushPromises()
    ;(wrapper.vm as unknown as { showJiraModal: boolean }).showJiraModal = true
    await flushPromises()
    wrapper.findComponent(JiraTicketModal).vm.$emit('ticket-created', 'PROJ-42')
    await flushPromises()
    expect((wrapper.vm as unknown as { newMessage: string }).newMessage).toBe('Jira ticket created: PROJ-42')
    wrapper.unmount()
  })
})
