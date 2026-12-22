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

const push = vi.hoisted(() => ({ reason: null as unknown as { value: string | null } }))
vi.mock('@/composables/usePushStatus', async () => {
  const { ref } = await import('vue')
  push.reason = ref<string | null>('off')
  return {
    usePushStatus: () => ({
      reason: push.reason,
      showLandingNotice: ref(true),
      busy: ref(false),
      turnOn: vi.fn(),
      snoozeLanding: vi.fn(),
    }),
    setFloatingPromptOpen: vi.fn(),
  }
})
vi.mock('@/utils/browserKind', () => ({ detectBrowser: () => 'safari' }))
vi.mock('@/pwa/register', () => ({ isShopifyEmbedded: vi.fn(() => false) }))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push: vi.fn() }),
}))
const service = vi.hoisted(() => ({ getNotifications: vi.fn() }))
vi.mock('@/services/notification', () => ({ notificationService: service }))

const installState = vi.hoisted(() => ({ canInstall: false, needsManual: false }))
vi.mock('@/composables/usePWAInstall', async () => {
  const { ref } = await import('vue')
  return {
    usePWAInstall: () => ({
      canInstall: ref(installState.canInstall),
      needsManualInstall: ref(installState.needsManual),
      promptInstall: vi.fn(),
      isIOS: false,
      isStandalone: ref(false),
    }),
  }
})

import PushOffNotice from '@/components/notifications/PushOffNotice.vue'
import UnblockGuide from '@/components/notifications/UnblockGuide.vue'
import EnablePushPrompt from '@/components/notifications/EnablePushPrompt.vue'
import NotificationList from '@/components/notifications/NotificationList.vue'
import InstallPrompt from '@/components/pwa/InstallPrompt.vue'

beforeEach(async () => {
  await applyLocale('en')
  push.reason.value = 'off'
  localStorage.clear()
  vi.stubGlobal('Notification', { permission: 'default' })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
  service.getNotifications.mockReset().mockResolvedValue([])
})
afterEach(async () => {
  vi.unstubAllGlobals()
  await applyLocale('en')
})

describe('push-off notice', () => {
  it('speaks French, with the steps for the browser, and follows a live switch', async () => {
    push.reason.value = 'blocked'
    const wrapper = mount(PushOffNotice, { props: { variant: 'panel' } })
    expect(wrapper.find('.push-off-title').text()).toBe('Notifications are blocked in this browser')
    expect(wrapper.find('.push-off-body').text()).toBe('Allow them for this site in Safari → Settings → Websites.')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.find('.push-off-title').text()).toBe('Les notifications sont bloquées dans ce navigateur')
    expect(wrapper.find('.push-off-body').text()).toBe('Autorisez-les pour ce site dans Safari → Réglages → Sites web.')
    expect(wrapper.find('.push-off-cta').text()).toBe('Voir comment faire')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('.push-off-cta').text()).toBe('Show me how')
  })

  it('shows the short strip line in French', async () => {
    await applyLocale('fr')
    const wrapper = mount(PushOffNotice, { props: { variant: 'strip' } })
    expect(wrapper.text()).toContain('Les notifications sont désactivées')
  })
})

describe('unblock guide', () => {
  it('lists the steps in French', async () => {
    await applyLocale('fr')
    const wrapper = mount(UnblockGuide, { props: { browser: 'chrome' }, global: { stubs: { BaseModal: { template: '<div><slot /><slot name="actions" /></div>' } } } })
    expect(wrapper.text()).toContain('Dans Chrome :')
    expect(wrapper.text()).toContain('Cliquez sur l\'icône à gauche de la barre d\'adresse.')
    expect(wrapper.text()).toContain('Recharger la page')
  })
})

describe('enable push prompt', () => {
  it('asks in French and keeps the English copy by default', async () => {
    const en = mount(EnablePushPrompt)
    await nextTick()
    expect(en.text()).toContain('Get notified when a customer needs you')
    en.unmount()
    await applyLocale('fr')
    const wrapper = mount(EnablePushPrompt)
    await nextTick()
    expect(wrapper.text()).toContain('Soyez prévenu quand un client a besoin de vous')
    expect(wrapper.text()).toContain('Activer les notifications')
    expect(wrapper.text()).toContain('Pas maintenant')
  })
})

describe('notification drawer', () => {
  it('translates the chrome and times, never the notification text', async () => {
    service.getNotifications.mockResolvedValue([
      { id: 1, type: 'CHAT', title: 'New chat from Maya', message: 'Hello!', is_read: false, created_at: new Date(Date.now() - 5 * 60_000).toISOString(), notification_metadata: {} },
    ])
    await applyLocale('fr')
    const wrapper = mount(NotificationList, { props: { isOpen: true }, global: { stubs: { PushOffNotice: true } } })
    await flushPromises()
    expect(wrapper.find('h3').text()).toBe('Notifications')
    expect(wrapper.text()).toContain('Tout marquer comme lu')
    expect(wrapper.text()).toContain('il y a 5 min')
    expect(wrapper.text()).toContain('New chat from Maya')
    expect(wrapper.text()).toContain('Hello!')
  })

  it('says all caught up in French, and a failed load follows the language', async () => {
    await applyLocale('fr')
    const wrapper = mount(NotificationList, { props: { isOpen: true }, global: { stubs: { PushOffNotice: true } } })
    await flushPromises()
    expect(wrapper.text()).toContain('Vous êtes à jour')
    service.getNotifications.mockRejectedValue(new Error('x'))
    await wrapper.find('.refresh-button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Impossible de charger les notifications')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('Failed to load notifications')
  })
})

describe('install prompt', () => {
  it('invites to install in French', async () => {
    installState.canInstall = true
    await applyLocale('fr')
    const wrapper = mount(InstallPrompt)
    expect(wrapper.text()).toContain('Installer ChatterMate —')
    expect(wrapper.text()).toContain('utilisez-le comme une application native')
  })

  it('explains the manual route on iOS, in English by default', async () => {
    installState.canInstall = false
    installState.needsManual = true
    const wrapper = mount(InstallPrompt)
    expect(wrapper.text()).toContain('Share → Add to Home Screen')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).toContain('Partager → Sur l\'écran d\'accueil')
  })
})
