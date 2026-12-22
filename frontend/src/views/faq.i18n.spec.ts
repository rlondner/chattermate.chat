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

const h = vi.hoisted(() => ({
  faqs: [] as any[],
  settings: null as any,
}))
const faq = vi.hoisted(() => ({
  getFaqs: vi.fn(), getJob: vi.fn(), getSettings: vi.fn(), getGenerateEstimate: vi.fn(),
  createFaq: vi.fn(), updateFaq: vi.fn(), deleteFaq: vi.fn(), setStatus: vi.fn(), bulkDelete: vi.fn(),
  startGeneration: vi.fn(), importFaq: vi.fn(), importPdf: vi.fn(), updateSettings: vi.fn(),
  uploadImage: vi.fn(), verifyDomain: vi.fn(), setDomain: vi.fn(), removeDomain: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))

vi.mock('@/layouts/DashboardLayout.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('@/services/faq', () => ({ faqService: faq }))
vi.mock('@/services/knowledge', () => ({
  knowledgeService: { getKnowledgeByOrganization: vi.fn(async () => ({ knowledge: [{ id: 1, pages: [1, 2] }], pagination: { total: 1 } })) },
}))
vi.mock('@/services/user', () => ({ userService: { getCurrentUser: () => ({ organization_id: 'org-1' }) } }))
vi.mock('vue-sonner', () => ({ toast }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/composables/useEnterpriseFeatures', async () => {
  const { ref } = await import('vue')
  return {
    useEnterpriseFeatures: () => ({
      hasEnterpriseModule: false, moduleImports: {}, enterpriseComponent: () => ({ render: () => null }),
      subscriptionStore: ref({ availablePlans: [] }), initializeSubscriptionStore: vi.fn(),
    }),
  }
})

import FaqView from '@/views/FaqView.vue'

const WEIRD = 'How {to} | reset 100%?'
const item = (id: string, question: string, category: string, status = 'published', extra = {}) => ({
  id, question, answer: 'Answer text', category, status, knowledge_id: 1, source_label: null, ...extra,
})
const baseSettings = (extra = {}) => ({
  enabled: false, slug: 'acme', title: 'Acme', description: null, logo_url: null, favicon_url: null,
  brand_color: '#4338CA', header_links: [], cta_text: null, cta_url: null, cta_enabled: false,
  auto_generate: false, agent_id: null, ai_search_enabled: false, chat_widget_enabled: false,
  live_url: 'https://acme.test/help', published_count: 1, plan_allowed: true, agents: [], domain: null, private: false,
  ...extra,
})

beforeEach(async () => {
  vi.clearAllMocks()
  h.faqs = [item('f1', WEIRD, 'Account'), item('f2', 'Second', 'Account', 'draft'), item('f3', 'Third', 'Billing')]
  h.settings = baseSettings()
  faq.getFaqs.mockImplementation(async () => ({ faqs: h.faqs, pagination: { total: h.faqs.length, page: 1, page_size: 200, total_pages: 1 } }))
  faq.getJob.mockResolvedValue(null)
  faq.getSettings.mockImplementation(async () => h.settings)
  faq.getGenerateEstimate.mockResolvedValue({ total_sources: 1, new_sources: 0, pages: 2, estimated_calls: 0, metered: false, remaining_credits: null, sources: [] })
  faq.createFaq.mockImplementation(async (p: any) => ({ id: 'new1', ...p, category: p.category ?? 'General', status: 'draft', knowledge_id: null, source_label: null }))
  faq.setStatus.mockResolvedValue(1)
  faq.bulkDelete.mockResolvedValue(1)
  faq.updateSettings.mockImplementation(async (p: any) => ({ ...h.settings, ...p }))
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

const mountView = async () => {
  const w = mount(FaqView)
  await flushPromises()
  return w
}
type W = Awaited<ReturnType<typeof mountView>>
const tab = (w: W, i: number) => w.findAll('.tab')[i]

describe('FaqView i18n', () => {
  it('shows English by default', async () => {
    const w = await mountView()
    for (const s of ['Help center', 'Not public yet', 'Publish help center', 'All topics', 'Customization', 'Add FAQ']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('input[type="search"]').attributes('placeholder')).toBe('Search questions & answers…')
  })

  it('shows French when mounted in fr', async () => {
    await applyLocale('fr')
    const w = await mountView()
    for (const s of ['Centre d\'aide', 'Pas encore public', 'Publier le centre d\'aide', 'Tous les thèmes', 'Personnalisation', 'Ajouter une FAQ']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('input[type="search"]').attributes('placeholder')).toBe('Rechercher dans les questions et réponses…')
    expect(w.text()).not.toContain('Not public yet')
  })

  it('follows a live en -> fr -> en switch without remounting, on the settings tab too', async () => {
    const w = await mountView()
    expect(w.text()).toContain('Help center')
    await applyLocale('fr')
    await nextTick()
    expect(w.text()).toContain('Centre d\'aide')
    await tab(w, 1).trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Apparence du centre d\'aide')
    expect(w.text()).toContain('Domaine personnalisé')
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Help center appearance')
    expect(w.text()).not.toContain('Apparence du centre d\'aide')
  })

  it('uses French singular for 0 and 1 and plural from 2 (rendered)', async () => {
    await applyLocale('fr')
    const w = await mountView()
    const groups = w.findAll('.category-group__count').map((c) => c.text())
    expect(groups[0]).toBe('2 réponses · 1 publiée')
    expect(groups[1]).toBe('1 réponse · 1 publiée')
    expect(w.text()).not.toContain('1 réponses')
    await w.findAll('.faq-card__check')[0].trigger('change')
    await flushPromises()
    expect(w.find('.bulkbar__count').text()).toBe('1 sélectionnée')
    await w.findAll('.faq-card__check')[1].trigger('change')
    await flushPromises()
    expect(w.find('.bulkbar__count').text()).toBe('2 sélectionnées')
  })

  it('renders user data containing { | % literally and keeps it out of messages', async () => {
    await applyLocale('fr')
    const w = await mountView()
    expect(w.text()).toContain(WEIRD)
    await w.find('.faq-card .icon-btn--delete').trigger('click')
    expect(w.find('.confirm').text()).toContain(`Supprimer « ${WEIRD} » ? Cette action est irréversible.`)
  })

  it('announces a bulk publish with a French toast that agrees in number', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await w.findAll('.faq-card__check')[1].trigger('change')
    await flushPromises()
    await w.findAll('.bulkbar__btn')[0].trigger('click')
    await flushPromises()
    expect(toast.success).toHaveBeenCalledWith('1 FAQ publiée')
  })

  it('translates the generate dialog and the publish toast in fr', async () => {
    h.settings = baseSettings({ enabled: false })
    await applyLocale('fr')
    const w = await mountView()
    await w.findAll('.faq-card__check')[0].trigger('change')
    await w.find('.bulkbar__btn--danger').trigger('click')
    expect(w.find('.confirm').text()).toContain('Supprimer 1 FAQ')
    expect(w.find('.confirm').text()).toContain('Les articles publiés disparaîtront de votre centre d\'aide.')
  })

  it('translates the domain panel and keeps the DNS records verbatim', async () => {
    h.settings = baseSettings({
      enabled: true,
      domain: {
        custom_domain: 'help.acme.test', domain_status: 'pending', ssl_status: 'pending', domain_verified_at: null,
        records: [{ type: 'CNAME', host: 'help', value: 'edge.example.net', verified: false }],
      },
    })
    await applyLocale('fr')
    const w = await mountView()
    await tab(w, 1).trigger('click')
    await flushPromises()
    for (const s of ['Domaine personnalisé', 'En attente de vérification', 'Vérifier le domaine', 'En attente']) {
      expect(w.text()).toContain(s)
    }
    expect(w.text()).toContain('edge.example.net')
  })

  it('sends identical payloads whatever the UI language (create FAQ through the editor)', async () => {
    const run = async (locale: 'en' | 'fr') => {
      faq.createFaq.mockClear()
      await applyLocale(locale)
      const w = await mountView()
      const add = w.findAll('.generate-bar__actions .btn--ghost')[1]
      await add.trigger('click')
      await w.find('.edit-question').setValue(WEIRD)
      await w.find('.md-textarea').setValue('Body {x} | 5%')
      // the toolbar inserts starter text into the saved answer: it must stay English
      await w.findAll('.md-btn')[0].trigger('click')
      await w.findAll('.md-btn')[1].trigger('click')
      await w.find('.btn-save').trigger('click')
      await flushPromises()
      return faq.createFaq.mock.calls.map((c) => c[0])
    }
    const en = await run('en')
    const fr = await run('fr')
    expect(en).toHaveLength(1)
    expect(fr).toEqual(en)
    expect(en[0].answer).toContain('Body {x} | 5%')
  })

  it('creates header links with the same stored label in every language', async () => {
    const run = async (locale: 'en' | 'fr') => {
      h.settings = baseSettings()
      await applyLocale(locale)
      const w = await mountView()
      await tab(w, 1).trigger('click')
      await flushPromises()
      await w.find('.add-link').trigger('click')
      await flushPromises()
      return JSON.parse(JSON.stringify(h.settings.header_links))
    }
    const en = await run('en')
    const fr = await run('fr')
    expect(en).toEqual([{ label: 'New link', url: '' }])
    expect(fr).toEqual(en)
  })

  it('re-translates the lock overlay on a live switch', async () => {
    h.settings = baseSettings({ plan_allowed: false })
    const w = await mountView()
    expect(w.find('.lock-card__title').text()).toBe('Auto-generate FAQs')
    await applyLocale('fr')
    await nextTick()
    expect(w.find('.lock-card__title').text()).toBe('Générer automatiquement des FAQ')
    expect(w.find('.btn-compare').text()).toBe('Comparer les offres')
  })
})
