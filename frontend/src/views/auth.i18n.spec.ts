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
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { i18n, applyLocale } from '@/i18n'

config.global.stubs = { ...config.global.stubs, 'font-awesome-icon': true }

vi.mock('@/services/auth', () => ({ authService: { login: vi.fn() } }))
vi.mock('@/services/sso', () => ({
  ssoService: {
    getConfig: vi.fn(async () => ({ providers: [{ key: 'google', label: 'Google' }], passwordLogin: false })),
    startUrl: vi.fn(),
    completeSignIn: vi.fn(),
    errorMessage: vi.fn(),
  },
}))
vi.mock('@/services/user', () => ({
  userService: {
    getCurrentUser: () => null,
    setCurrentUser: vi.fn(),
    getUserId: () => 'u1',
    isAuthenticated: () => false,
  },
}))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({ hasEnterpriseModule: true, loadModule: vi.fn(async () => null) }),
}))
vi.mock('@/services/api', () => ({ default: { post: vi.fn(), get: vi.fn() } }))
vi.mock('@/services/organization', () => ({
  createOrganization: vi.fn(),
  getSetupStatus: vi.fn().mockResolvedValue(false),
}))
vi.mock('timezone-select-js', () => ({
  listTz: () => [{ value: 'Europe/London', label: 'London' }],
  clientTz: () => 'Europe/London',
}))
vi.mock('@/layouts/DashboardLayout.vue', () => ({
  default: { name: 'DashboardLayout', template: '<div><slot /></div>' },
}))

import LoginView from '@/views/LoginView.vue'
import SetupView from '@/views/SetupView.vue'
import ForbiddenView from '@/views/403.vue'

const routes = [
  { path: '/', component: { template: '<div />' } },
  { path: '/login', component: { template: '<div />' } },
  { path: '/signup', component: { template: '<div />' } },
  { path: '/ai-agents', component: { template: '<div />' } },
]

async function mountView(component: object) {
  const router = createRouter({ history: createWebHistory(), routes })
  await router.push('/login')
  await router.isReady()
  const wrapper = mount(component, { global: { plugins: [router, i18n] } })
  await flushPromises()
  return wrapper
}

describe('auth and setup language', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    localStorage.clear()
    await applyLocale('en')
  })
  afterEach(() => applyLocale('en'))

  it('shows the login page in English by default and in French after switching, both ways without remount', async () => {
    const wrapper = await mountView(LoginView)
    expect(wrapper.find('h1').text()).toBe('Welcome back')
    expect(wrapper.text()).toContain('Sign in with password')
    expect(wrapper.find('h2').text()).toBe('Support that learns itself.')

    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Content de vous revoir')
    expect(wrapper.text()).toContain('Se connecter avec un mot de passe')
    expect(wrapper.find('h2').text()).toBe('Un support client qui apprend tout seul.')
    expect(wrapper.text()).toContain('Vous n\'avez pas de compte ?')

    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Welcome back')
  })

  it('translates the password form, SSO buttons and the forgot-password modal', async () => {
    await applyLocale('fr')
    const wrapper = await mountView(LoginView)
    expect(wrapper.find('[data-provider="google"]').text()).toContain('Continuer avec')
    expect(wrapper.find('.sso-buttons').attributes('aria-label')).toBe('Authentification unique')
    await wrapper.find('.password-toggle').trigger('click')
    expect(wrapper.find('label[for="password"]').text()).toBe('Mot de passe')
    expect(wrapper.find('.auth-submit').text()).toBe('Se connecter')

    await wrapper.find('.forgot-link').trigger('click')
    expect(wrapper.find('.modal-header h2').text()).toBe('Réinitialiser le mot de passe')
    expect(wrapper.find('.modal-submit-btn').text()).toBe('Envoyer le code de vérification')
  })

  it('renders the setup page in both languages', async () => {
    const wrapper = await mountView(SetupView)
    expect(wrapper.find('h1').text()).toBe('Welcome to ChatterMate')
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Bienvenue sur ChatterMate')
    expect(wrapper.find('button[type="submit"]').text()).toBe("Créer l'organisation")
    expect(wrapper.text()).toContain('Lundi')
    await wrapper.find('#orgName').setValue('a')
    await wrapper.find('#orgName').trigger('input')
    expect(wrapper.find('.error-hint').text()).toContain("Le nom de l'organisation doit contenir")
    await wrapper.find('#adminPassword').setValue('abc')
    await wrapper.find('#adminPassword').trigger('input')
    expect(wrapper.find('.strength-requirements').text()).toContain('Au moins 8 caractères')
  })

  it('shows the setup validation error in French on submit', async () => {
    await applyLocale('fr')
    const wrapper = await mountView(SetupView)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toBe("Veuillez saisir un nom d'organisation valide")
  })

  it('translates the access denied page', async () => {
    await applyLocale('fr')
    const wrapper = await mountView(ForbiddenView)
    expect(wrapper.find('h1').text()).toBe('Accès refusé')
    expect(wrapper.find('p').text()).toBe("Vous n'avez pas l'autorisation d'accéder à cette page.")
  })
})
