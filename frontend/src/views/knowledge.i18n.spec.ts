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

config.global.stubs = {
  ...config.global.stubs,
  'font-awesome-icon': true,
  teleport: true,
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}
config.global.plugins = [...(config.global.plugins ?? []), i18n]

const kb = vi.hoisted(() => ({
  getKnowledgeByAgent: vi.fn(),
  getKnowledgeByOrganization: vi.fn(),
  getAgentQueueItems: vi.fn(),
  getOrgQueueItems: vi.fn(),
  getKnowledgeContent: vi.fn(),
  addUrls: vi.fn(),
  addText: vi.fn(),
  addSubpage: vi.fn(),
  deleteKnowledge: vi.fn(),
  deletePage: vi.fn(),
  linkToAgent: vi.fn(),
}))
const agents = vi.hoisted(() => ({ getOrganizationAgents: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), custom: vi.fn(), dismiss: vi.fn() }))

vi.mock('@/layouts/DashboardLayout.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('@/services/knowledge', () => ({ knowledgeService: kb }))
vi.mock('@/services/agent', () => ({ agentService: agents }))
vi.mock('@/services/user', () => ({ userService: { getCurrentUser: () => ({ organization_id: 'org-1' }) } }))
vi.mock('vue-sonner', () => ({ toast }))
vi.mock('@/composables/useEnterpriseFeatures', async () => {
  const { ref } = await import('vue')
  return {
    useEnterpriseFeatures: () => ({
      hasEnterpriseModule: false, loadModule: vi.fn(), moduleImports: {}, enterpriseComponent: () => ({ render: () => null }),
      subscriptionStore: ref({ currentPlan: null }), initializeSubscriptionStore: vi.fn(),
    }),
  }
})

import KnowledgeView from '@/views/KnowledgeView.vue'

const WEIRD = 'Refund {policy} | 100% @x'
const SITE = {
  id: 1, name: 'https://acme.test', type: 'website', agents: [{ id: 'a1', name: 'Aria' }],
  pages: [{ subpage: 'https://acme.test/one' }, { subpage: 'https://acme.test/two' }],
}
const SINGLE = { id: 2, name: `https://single.test/${WEIRD}`, type: 'website', agents: [{ id: 'a1', name: 'Aria' }], pages: [{ subpage: 'https://single.test/only' }] }
const LOOSE = { id: 3, name: 'https://loose.test', type: 'pdf', agents: [], pages: [] }
const page = (knowledge: unknown[]) => ({ knowledge, pagination: { total: knowledge.length } })

beforeEach(async () => {
  vi.clearAllMocks()
  kb.getKnowledgeByOrganization.mockResolvedValue(page([SITE, SINGLE, LOOSE]))
  kb.getOrgQueueItems.mockResolvedValue({ queue_items: [] })
  kb.getKnowledgeContent.mockResolvedValue({ chunks: [{ id: 'https://single.test/only::0', content: 'Body', metadata: { title: WEIRD, url: 'https://single.test/only' } }] })
  kb.addText.mockResolvedValue({})
  kb.addUrls.mockResolvedValue({})
  kb.addSubpage.mockResolvedValue({})
  agents.getOrganizationAgents.mockResolvedValue([{ id: 'a1', name: 'aria', display_name: 'Aria' }, { id: 'a2', name: 'bo', display_name: 'Bo' }])
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

const mountView = async () => {
  const w = mount(KnowledgeView)
  await flushPromises()
  return w
}
const buttonByText = (w: Awaited<ReturnType<typeof mountView>>, text: string) =>
  w.findAll('button').find((b) => b.text() === text)!

describe('KnowledgeView i18n', () => {
  it('shows English by default', async () => {
    const w = await mountView()
    for (const s of ['Knowledge base', 'Add source', 'Select a page to review', 'No agent']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('input[type="search"]').attributes('placeholder')).toBe('Search pages…')
  })

  it('shows French when mounted in fr', async () => {
    await applyLocale('fr')
    const w = await mountView()
    for (const s of ['Base de connaissances', 'Ajouter une source', 'Sélectionnez une page à examiner', 'Aucun agent']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('input[type="search"]').attributes('placeholder')).toBe('Rechercher des pages…')
    expect(w.text()).not.toContain('Add source')
    expect(w.find('.coverage').text()).toContain('n\'est pas associée à un agent')
  })

  it('follows a live en -> fr -> en switch without remounting', async () => {
    const w = await mountView()
    expect(w.text()).toContain('Select a page to review')
    await applyLocale('fr')
    await nextTick()
    expect(w.text()).toContain('Sélectionnez une page à examiner')
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Select a page to review')
    expect(w.text()).not.toContain('Sélectionnez une page à examiner')
  })

  it('uses French singular for 0 and 1 and plural from 2 (rendered)', async () => {
    await applyLocale('fr')
    const w = await mountView()
    const counts = w.findAll('.src__count').map((c) => c.text())
    expect(counts).toContain('2 sous-pages')
    expect(counts).toContain('1 sous-page')
    expect(counts).toContain('0 sous-page')
    expect(counts).not.toContain('1 sous-pages')
  })

  it('renders user data containing { | % literally', async () => {
    await applyLocale('fr')
    const w = await mountView()
    expect(w.text()).toContain(`https://single.test/${WEIRD}`)
    const tree = w.find('.tree')
    const toggle = tree.findAll('.src__toggle')[1]
    await toggle.trigger('click')
    await flushPromises()
    expect(w.text()).toContain(WEIRD)
  })

  it('translates the delete confirmation and its busy/action labels in fr', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await w.findAll('.src__del')[0].trigger('click')
    expect(w.find('.confirm').text()).toContain('Supprimer la source')
    expect(w.find('.confirm').text()).toContain('Cette action est irréversible.')
    await applyLocale('en')
    await nextTick()
    expect(w.find('.confirm').text()).toContain('Delete source')
  })

  it('sends identical payloads whatever the UI language (add text, add website, add sub-page)', async () => {
    const run = async (locale: 'en' | 'fr') => {
      kb.addText.mockClear(); kb.addUrls.mockClear(); kb.addSubpage.mockClear()
      await applyLocale(locale)
      const w = await mountView()
      await w.find('.explorer__actions .btn--primary').trigger('click')
      // the text tab is the 4th kind button
      await w.findAll('.type')[3].trigger('click')
      await w.find('#kb-add-agent').setValue('a1')
      await w.find('#kb-add-title').setValue(WEIRD)
      await w.find('#kb-add-content').setValue('Content {a} | 50%')
      await w.find('.modal button.btn--primary').trigger('click')
      await flushPromises()
      await w.find('.explorer__actions .btn--primary').trigger('click')
      await w.find('#kb-add-agent').setValue('a2')
      await w.find('#kb-add-url').setValue('https://docs.test/help')
      await w.find('.modal button.btn--primary').trigger('click')
      await flushPromises()
      // add a sub-page to the first source
      await w.findAll('.src__add')[0].trigger('click')
      await flushPromises()
      await w.find('#kb-page-title').setValue('Sub {t}')
      await w.find('#kb-page-content').setValue('Sub body | 1%')
      await w.find('.editor__foot .btn--primary').trigger('click')
      await flushPromises()
      return { text: kb.addText.mock.calls, urls: kb.addUrls.mock.calls, sub: kb.addSubpage.mock.calls }
    }
    const en = await run('en')
    const fr = await run('fr')
    expect(en.text).toHaveLength(1)
    expect(en.urls).toHaveLength(1)
    expect(en.sub).toHaveLength(1)
    expect(fr).toEqual(en)
  })

  it('announces a created page with a French toast, keeping user text verbatim', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await w.find('.explorer__actions .btn--primary').trigger('click')
    await w.findAll('.type')[3].trigger('click')
    await w.find('#kb-add-agent').setValue('a1')
    await w.find('#kb-add-title').setValue(WEIRD)
    await w.find('#kb-add-content').setValue('x')
    await w.find('.modal button.btn--primary').trigger('click')
    await flushPromises()
    expect(toast.success).toHaveBeenCalledWith('Page ajoutée', {
      description: `${WEIRD} est maintenant dans votre base de connaissances.`,
    })
  })

  it('re-translates a stored load error on a live language switch', async () => {
    kb.getKnowledgeByOrganization.mockRejectedValue(new Error('down'))
    await applyLocale('fr')
    const w = await mountView()
    expect(w.find('.banner[role="alert"]').text()).toContain('Impossible de charger les sources de connaissances')
    await applyLocale('en')
    await nextTick()
    expect(w.find('.banner[role="alert"]').text()).toContain('Failed to load knowledge sources')
  })
})
