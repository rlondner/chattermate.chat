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
config.global.stubs = { ...config.global.stubs, teleport: true }

const svc = vi.hoisted(() => ({
  listApps: vi.fn(),
  createApp: vi.fn(),
  updateApp: vi.fn(),
  deleteApp: vi.fn(),
  regenerateApiKey: vi.fn(),
}))
const ent = vi.hoisted(() => ({ enterprise: false }))
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('@/services/widget-app', () => ({ widgetAppService: svc }))
vi.mock('vue-sonner', () => ({ toast: toastMock }))
vi.mock('@/layouts/DashboardLayout.vue', () => ({
  default: { name: 'DashboardLayout', template: '<div><slot /></div>' },
}))
vi.mock('@/utils/permissions', () => ({ permissionChecks: { canManageOrganization: () => true } }))
vi.mock('@/utils/storage', () => ({
  useSubscriptionStorage: () => ({
    getCurrentSubscription: () => null,
    isSubscriptionActive: () => false,
    hasFeature: () => false,
  }),
}))
vi.mock('@/composables/useEnterpriseFeatures', async () => {
  const { ref } = await import('vue')
  return {
    useEnterpriseFeatures: () => ({
      get hasEnterpriseModule() { return ent.enterprise },
      subscriptionStore: ref({ availablePlans: [] }),
      initializeSubscriptionStore: vi.fn(async () => undefined),
    }),
  }
})

import WidgetAppsSettings from '@/views/settings/WidgetAppsSettings.vue'

const TRICKY = 'Docs {site} | 100% {0}'
const app = (over: Record<string, unknown> = {}) => ({
  id: 'a1', name: 'Marketing', description: 'Landing', organization_id: 'o1', created_by: 'u1',
  is_active: true, created_at: '2025-03-04T10:00:00Z', updated_at: '2025-03-05T10:00:00Z', ...over,
})

const mountPage = async (apps = [app()]) => {
  svc.listApps.mockResolvedValue({ total: apps.length, apps })
  const wrapper = mount(WidgetAppsSettings, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

beforeEach(async () => {
  Object.values(svc).forEach((fn) => fn.mockReset())
  toastMock.success.mockReset()
  toastMock.error.mockReset()
  ent.enterprise = false
  await applyLocale('en')
})
afterEach(async () => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  await applyLocale('en')
})

describe('widget apps page', () => {
  it('keeps the English page as it is', async () => {
    const wrapper = await mountPage()
    expect(wrapper.find('h1').text()).toBe('Widget Apps')
    expect(wrapper.text()).toContain('Generate secure API keys to authenticate your chat widgets.')
    expect(wrapper.text()).toContain('1 app')
    expect(wrapper.text()).toContain('NAME')
    expect(wrapper.text()).toContain('Create app')
    expect(wrapper.find('button[title="Regenerate key"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('speaks French and follows a live switch without remount', async () => {
    const wrapper = await mountPage()
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.text()).toContain('Générez des clés d\'API sécurisées pour authentifier vos widgets de chat.')
    expect(wrapper.text()).toContain('CRÉÉE LE')
    expect(wrapper.text()).toContain('Active')
    expect(wrapper.text()).toContain('Créer une app')
    expect(wrapper.find('button[title="Régénérer la clé"]').exists()).toBe(true)
    expect(wrapper.find('button[title="Révoquer"]').exists()).toBe(true)
    // a customer-facing definition (the app's name and description) is data, never translated
    expect(wrapper.text()).toContain('Marketing')
    expect(wrapper.text()).toContain('Landing')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.text()).toContain('Create app')
    wrapper.unmount()
  })

  it('counts apps with the French plural (0 and 1 are singular)', async () => {
    await applyLocale('fr')
    const one = await mountPage([app()])
    expect(one.find('.subtitle-count').text()).toBe('1 app')
    one.unmount()
    const two = await mountPage([app(), app({ id: 'a2' })])
    expect(two.find('.subtitle-count').text()).toBe('2 apps')
    two.unmount()
    const none = await mountPage([app({ is_active: false })])
    expect(none.find('.subtitle-count').text()).toBe('0 app')
    expect(none.text()).toContain('Toutes les Widget Apps sont actuellement inactives.')
    none.unmount()
  })

  it('shows the empty state and the load error in French', async () => {
    await applyLocale('fr')
    const empty = await mountPage([])
    expect(empty.text()).toContain('Aucune Widget App pour le moment')
    expect(empty.text()).toContain('Créer votre première app')
    empty.unmount()
    svc.listApps.mockRejectedValue(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failed = mount(WidgetAppsSettings, { attachTo: document.body })
    await flushPromises()
    expect(failed.find('.error-state p').text()).toBe('Impossible de charger les Widget Apps')
    expect(toastMock.error).toHaveBeenCalledWith('Erreur', expect.objectContaining({ description: 'Impossible de charger les Widget Apps' }))
    await applyLocale('en')
    await nextTick()
    expect(failed.find('.error-state p').text()).toBe('Failed to load widget apps')
    failed.unmount()
  })

  it('names an app containing { | % literally in the delete dialog', async () => {
    await applyLocale('fr')
    const wrapper = await mountPage([app({ name: TRICKY })])
    await wrapper.find('.action-btn-danger').trigger('click')
    const confirm = document.querySelector('.confirm-delete')!
    expect(confirm.querySelector('strong')!.textContent).toBe(TRICKY)
    expect(confirm.textContent).toContain(`Voulez-vous vraiment supprimer ${TRICKY} ?`)
    expect(confirm.textContent).toContain('La clé d\'API sera immédiatement invalidée.')
    wrapper.unmount()
  })

  it('validates the form in French and holds the message as a key', async () => {
    await applyLocale('fr')
    const wrapper = await mountPage()
    await wrapper.find('.page-header .btn-primary').trigger('click')
    const form = document.querySelector('form.widget-app-form') as HTMLFormElement
    const nameInput = form.querySelector('#name') as HTMLInputElement
    nameInput.value = '   '
    nameInput.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    await nextTick()
    expect(form.querySelector('.error-message')!.textContent).toBe('Le nom est obligatoire')
    await applyLocale('en')
    await nextTick()
    expect(form.querySelector('.error-message')!.textContent).toBe('Name is required')
    wrapper.unmount()
  })

  it('shows the locked page in French with a fully French upgrade button', async () => {
    ent.enterprise = true
    await applyLocale('fr')
    const wrapper = await mountPage()
    expect(wrapper.find('.locked-badge').text()).toBe('Fonctionnalité premium')
    expect(wrapper.text()).toContain('Clés d\'API sécurisées')
    expect(wrapper.find('.upgrade-btn').text()).toBe('Passer à une offre supérieure')
    wrapper.unmount()
  })
})

describe('API key dialog and toasts', () => {
  it('shows the key dialog and the success toast in French while the key stays raw', async () => {
    await applyLocale('fr')
    svc.createApp.mockResolvedValue({ ...app({ id: 'new' }), api_key: 'cm_secret_0123456789abcdefXYZ' })
    const wrapper = await mountPage([])
    await wrapper.find('.create-btn').trigger('click')
    const form = document.querySelector('form.widget-app-form') as HTMLFormElement
    const nameInput = form.querySelector('#name') as HTMLInputElement
    nameInput.value = 'Boutique'
    nameInput.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(toastMock.success).toHaveBeenCalledWith('Succès', expect.objectContaining({ description: 'Widget App créée. Enregistrez la clé d\'API maintenant !' }))
    const modal = document.querySelector('.api-key-modal')!
    expect(modal.textContent).toContain('Étapes suivantes :')
    expect(modal.textContent).toContain('J\'ai enregistré la clé')
    expect(modal.querySelector('code.api-key')!.textContent).toBe('cm_secret_0123456789abcdefXYZ')
    expect(modal.querySelector('.instructions code')!.textContent).toBe('Bearer cm_secret_0123456789...')
    wrapper.unmount()
  })
})

describe('payload invariance', () => {
  const create = async (locale: 'en' | 'fr') => {
    await applyLocale(locale)
    svc.createApp.mockReset().mockResolvedValue({ ...app({ id: 'new' }), api_key: 'cm_k' })
    svc.updateApp.mockReset().mockResolvedValue(app({ name: 'Renamed' }))
    const wrapper = await mountPage()
    await wrapper.find('.page-header .btn-primary').trigger('click')
    let form = document.querySelector('form.widget-app-form') as HTMLFormElement
    const fill = (selector: string, value: string) => {
      const el = form.querySelector(selector) as HTMLInputElement
      el.value = value
      el.dispatchEvent(new Event('input'))
    }
    fill('#name', ` ${TRICKY} `)
    fill('#description', 'Landing page')
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    // edit the existing app
    document.body.innerHTML = ''
    wrapper.unmount()
    const again = await mountPage()
    await again.find('.action-btn').trigger('click')
    form = document.querySelector('form.widget-app-form') as HTMLFormElement
    fill('#name', 'Renamed')
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    again.unmount()
    return {
      create: JSON.parse(JSON.stringify(svc.createApp.mock.calls)),
      update: JSON.parse(JSON.stringify(svc.updateApp.mock.calls)),
    }
  }

  it('sends the same create and update payloads in English and in French', async () => {
    const en = await create('en')
    const fr = await create('fr')
    expect(en.create).toEqual([[{ name: TRICKY, description: 'Landing page' }]])
    expect(en.update).toEqual([['a1', { name: 'Renamed', description: 'Landing' }]])
    expect(fr).toEqual(en)
  })

  it('asks for confirmation before regenerating, in the active language', async () => {
    await applyLocale('fr')
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const wrapper = await mountPage()
    await wrapper.findAll('.action-btn')[1].trigger('click')
    expect(confirmSpy).toHaveBeenCalledWith('Êtes-vous sûr ? La clé d\'API actuelle sera immédiatement invalidée.')
    expect(svc.regenerateApiKey).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
