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
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import DashboardLayout from '@/layouts/DashboardLayout.vue'
import MoreSheet from '@/components/layout/MoreSheet.vue'
import BottomNav from '@/components/layout/BottomNav.vue'
import { PAGE_TITLES } from '@/router/pageTitles'
import { i18n, applyLocale } from '@/i18n'
import { userWithPermissions } from '../../__tests__/fixtures/permissions'

const ADMIN = [
  'manage_agents', 'manage_users', 'view_all_chats', 'manage_all_chats', 'view_people',
  'manage_knowledge', 'view_analytics', 'view_tickets', 'manage_organization',
  'manage_ai_config', 'manage_subscription',
]

const currentUser = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/services/user', () => ({
  userService: {
    getCurrentUser: () => currentUser.value,
    getUserName: () => 'Jordan Lee',
    getUserRole: () => 'Admin',
    setCurrentUser: vi.fn(),
  },
}))
vi.mock('@/composables/useAuth', () => ({ useAuth: () => ({ logout: vi.fn() }) }))
vi.mock('@/composables/useNotifications', () => ({
  useNotifications: () => ({ hasPermission: { value: false }, enableNotifications: vi.fn() }),
}))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({
    hasEnterpriseModule: false,
    moduleImports: {},
    enterpriseComponent: () => ({ name: 'EnterpriseEmpty', render: () => null }),
  }),
}))
vi.mock('@/composables/usePushStatus', async () => {
  const { computed } = await import('vue')
  return { usePushStatus: () => ({ pushOff: computed(() => false) }), setFloatingPromptOpen: vi.fn() }
})
vi.mock('@/composables/useNavCounts', () => ({
  useNavCounts: () => ({ waitingForHuman: ref(3), openTickets: ref(0), refresh: vi.fn() }),
}))
vi.mock('@/composables/useMyAvatar', () => ({
  useMyAvatar: () => ({ src: { value: null }, failed: { value: false }, onError: vi.fn() }),
}))
vi.mock('@/services/notification', () => ({ notificationService: { getUnreadCount: () => Promise.resolve(0) } }))
vi.mock('@/services/users', () => ({
  updateUserStatus: vi.fn(),
  sendHeartbeat: vi.fn().mockResolvedValue(60),
}))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn() } }))

const Page = { template: '<div>Page</div>' }
const routes = [...Object.keys(PAGE_TITLES), '/'].map((path) => ({ path, component: Page }))

const mountAt = async (path: string) => {
  const router = createRouter({ history: createWebHistory(), routes })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(DashboardLayout, {
    global: {
      plugins: [router, i18n],
      stubs: { NotificationList: true, FailedSourceNotice: true, PushOffNotice: true, EnablePushPrompt: true },
    },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const sidebarNames = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('nav.sidebar-nav a .nav-label').map((l) => l.text())

describe('dashboard shell language', () => {
  beforeEach(async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1920 })
    setActivePinia(createPinia())
    currentUser.value = userWithPermissions(ADMIN)
    localStorage.clear()
    document.body.innerHTML = ''
    await applyLocale('en')
  })
  afterEach(() => applyLocale('en'))

  it('shows sidebar, breadcrumb and account menu in French', async () => {
    await applyLocale('fr')
    const { wrapper } = await mountAt('/analytics')

    expect(sidebarNames(wrapper).slice(0, 8)).toEqual([
      'Agents IA', 'Agents humains', 'Boîte de réception', 'Tickets', 'Contacts',
      'Base de connaissances', "Centre d'aide", 'Analyses',
    ])
    expect(wrapper.find('.nav-section-heading').text()).toBe('Espace de travail')
    expect(wrapper.findAll('.breadcrumb .crumb').map((c) => c.text())).toEqual(['Espace de travail', 'Analyses'])
    expect(wrapper.find('.status-pill').attributes('aria-label')).toContain('En ligne')

    await wrapper.find('.account-trigger').trigger('click')
    const menu = wrapper.find('.account-menu').text()
    expect(menu).toContain('Vous êtes en ligne')
    expect(menu).toContain('Se déconnecter')
    expect(menu).toContain('Paramètres utilisateur')
  })

  it('switches mid-session without a reload, and back again', async () => {
    const { wrapper } = await mountAt('/analytics')
    expect(sidebarNames(wrapper)).toContain('Inbox')
    expect(wrapper.find('.breadcrumb [aria-current="page"]').text()).toBe('Analytics')
    expect(document.title).toBe('Analytics · ChatterMate')
    await wrapper.find('.account-trigger').trigger('click')
    expect(wrapper.find('.account-menu').text()).toContain('Log out')

    await applyLocale('fr')
    await flushPromises()
    expect(sidebarNames(wrapper)).toContain('Boîte de réception')
    expect(wrapper.find('.breadcrumb [aria-current="page"]').text()).toBe('Analyses')
    expect(document.title).toBe('Analyses · ChatterMate')
    expect(wrapper.find('.account-menu').text()).toContain('Se déconnecter')

    await applyLocale('en')
    await flushPromises()
    expect(sidebarNames(wrapper)).toContain('Inbox')
    expect(wrapper.find('.breadcrumb [aria-current="page"]').text()).toBe('Analytics')
    expect(document.title).toBe('Analytics · ChatterMate')
    expect(wrapper.find('.account-menu').text()).toContain('Log out')
  })

  it('keeps sidebar, breadcrumb and tab title in agreement in French', async () => {
    await applyLocale('fr')
    const { wrapper } = await mountAt('/conversations')
    // The Inbox opens with the sidebar collapsed to its rail: the link is named by aria-label
    const current = wrapper.find('nav.sidebar-nav a[aria-current="page"]').attributes('aria-label')
    expect(current).toBe('Boîte de réception')
    expect(wrapper.find('.breadcrumb [aria-current="page"]').text()).toBe(current)
    expect(document.title).toBe('(3) Boîte de réception · ChatterMate')
  })

  it('translates the phone shell: bottom nav and More sheet', async () => {
    await applyLocale('fr')
    const router = createRouter({ history: createWebHistory(), routes })
    await router.push('/analytics')
    await router.isReady()
    const nav = mount(BottomNav, { global: { plugins: [router, i18n] } })
    expect(nav.findAll('.bottom-nav-label').map((l) => l.text())).toEqual([
      'Boîte de réception', 'Contacts', 'Agents IA', 'Analyses', 'Plus',
    ])
    const sheet = mount(MoreSheet, {
      props: { open: true, isOnline: true, themeMode: 'dark' },
      global: { plugins: [router, i18n], stubs: { InstallPrompt: true } },
      attachTo: document.body,
    })
    const text = document.body.textContent ?? ''
    expect(text).toContain('Vous êtes en ligne')
    expect(text).toContain('Se déconnecter')
    expect(text).toContain('Sombre')
    sheet.unmount()
  })
})
