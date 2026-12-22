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
import { ref } from 'vue'
import { i18n, applyLocale } from '@/i18n'

config.global.stubs = { ...config.global.stubs, 'font-awesome-icon': true }

const user = ref<any>({ id: 'u1', full_name: 'Jordan Lee', email: 'jordan@example.com', role: { name: 'Admin' }, profile_pic: null })
vi.mock('@/composables/useAuth', () => ({ useAuth: () => ({ user }) }))
vi.mock('@/composables/useMyAvatar', () => ({
  useMyAvatar: () => ({ src: { value: null }, failed: { value: false }, onError: vi.fn() }),
}))
vi.mock('@/composables/useNotificationSettings', () => ({
  useNotificationSettings: () => ({
    settings: ref({ notify_new_chat: true, notify_chat_transfer: false, notify_chat_assigned: true, notify_new_message: false }),
    isLoading: ref(false),
    isSaving: ref(false),
    save: vi.fn(),
  }),
}))
vi.mock('@/composables/useNotifications', () => ({
  useNotifications: () => ({ hasPermission: ref(false), enableNotifications: vi.fn() }),
}))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({
    moduleImports: {},
    enterpriseComponent: () => ({ render: () => null }),
  }),
}))
vi.mock('@/services/user', () => ({
  userService: {
    getCurrentUser: () => user.value,
    updateProfile: vi.fn(),
    uploadProfilePic: vi.fn(),
  },
}))

import UserSettings from '@/components/user/UserSettings.vue'

const mountSettings = async () => {
  const wrapper = mount(UserSettings, { global: { plugins: [i18n] } })
  await flushPromises()
  return wrapper
}

describe('user settings language', () => {
  beforeEach(() => applyLocale('en'))
  afterEach(() => applyLocale('en'))

  it('shows English by default and French after switching, without remount', async () => {
    const wrapper = await mountSettings()
    expect(wrapper.find('h1').text()).toBe('User Settings')
    expect(wrapper.text()).toContain('Change password')
    expect(wrapper.text()).toContain('New chats')

    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Paramètres utilisateur')
    expect(wrapper.text()).toContain('Changer le mot de passe')
    expect(wrapper.text()).toContain('Nouveaux chats')
    expect(wrapper.text()).toContain("Votre navigateur n'est pas encore autorisé")

    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('User Settings')
  })

  it('shows the save bar, the password strength list and validation errors in French', async () => {
    await applyLocale('fr')
    const wrapper = await mountSettings()
    const [current, next, confirm] = wrapper.findAll('input[type="password"]')
    await current.setValue('x')
    await next.setValue('abc')
    await next.trigger('input')
    await confirm.setValue('zzz')
    expect(wrapper.find('.save-bar-text').text()).toBe('Vous avez des modifications non enregistrées')
    expect(wrapper.find('.password-strength').text()).toContain('Au moins une majuscule')

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.error-message').text()).toBe('Les nouveaux mots de passe ne correspondent pas')
  })
})
