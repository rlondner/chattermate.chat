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
  nodes: [] as unknown[],
  connections: [] as unknown[],
  put: vi.fn(),
  toasts: [] as Array<{ kind: string; msg: string }>,
}))

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn(async () => ({ data: { nodes: h.nodes, connections: h.connections } })),
    put: h.put,
    post: vi.fn(),
    delete: vi.fn(),
  },
}))
vi.mock('@/services/groups', () => ({ listGroups: vi.fn(async () => []) }))
vi.mock('@/composables/useBreakpoint', async () => {
  const { ref } = await import('vue')
  return { useBreakpoint: () => ({ isMobile: ref(false) }) }
})
vi.mock('@/components/agent/KnowledgeGrid.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/composables/useAgentEdit', () => ({
  useAgentEdit: () => ({ generateInstructions: vi.fn(), isLoading: { value: false }, error: { value: null } }),
}))
vi.mock('vue-sonner', () => ({
  toast: {
    success: (m: string) => h.toasts.push({ kind: 'success', msg: m }),
    error: (m: string) => h.toasts.push({ kind: 'error', msg: m }),
  },
}))

import WorkflowBuilder from '@/components/workflow/WorkflowBuilder.vue'

class RO { observe() {} unobserve() {} disconnect() {} }
;(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO

const workflow = {
  id: 'wf1', name: 'Support | {flow} %', agent_id: 'a1', organization_id: 'o1', status: 'draft',
  created_at: '', updated_at: '',
} as never

const backendNode = (id: string, name: string, extra = {}) => ({
  id, workflow_id: 'wf1', node_type: 'message', name, description: '', position_x: 0, position_y: 0,
  config: { message_text: 'Bonjour {{name}} | 100% à vous' }, ...extra,
})

const mountBuilder = async () => {
  const w = mount(WorkflowBuilder, { props: { workflow } })
  await flushPromises()
  return w
}

beforeEach(async () => {
  localStorage.clear()
  h.toasts.length = 0
  h.put.mockReset()
  h.put.mockImplementation(async (_url: string, body: unknown) => ({ data: body }))
  h.nodes = []
  h.connections = []
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

describe('WorkflowBuilder i18n', () => {
  it('shows English chrome by default', async () => {
    const w = await mountBuilder()
    for (const s of ['Draft', 'Node Types', 'Drag nodes to canvas', 'Landing Page', 'Save', 'Start Building Your Workflow']) {
      expect(w.text()).toContain(s)
    }
  })

  it('shows French chrome when mounted in fr, keeping the workflow name verbatim', async () => {
    await applyLocale('fr')
    const w = await mountBuilder()
    for (const s of ['Brouillon', 'Types de nœuds', 'Faites glisser les nœuds sur le canevas', "Page d'accueil", 'Enregistrer', 'Commencez à créer votre workflow']) {
      expect(w.text()).toContain(s)
    }
    expect(w.text()).not.toContain('Draft')
    expect(w.text()).toContain('Support | {flow} %')
  })

  it('follows a live en -> fr -> en switch without remounting', async () => {
    const w = await mountBuilder()
    await applyLocale('fr')
    await nextTick()
    expect(w.text()).toContain('Types de nœuds')
    expect(w.text()).toContain('Garde-fous')
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Node Types')
    expect(w.text()).not.toContain('Types de nœuds')
  })

  it('translates the save validation toast and the node panel, and re-translates a stored error on a live switch', async () => {
    await applyLocale('fr')
    h.nodes = [backendNode('n1', 'Accueil | {x}')]
    const w = await mountBuilder()
    expect(w.text()).toContain('Accueil | {x}')
    await w.find('.vue-flow__node').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Propriétés du nœud')
    expect(w.text()).toContain('Informations de base')
    expect(w.text()).toContain('Texte du message *')
    const name = w.find('#node-name')
    await name.setValue('')
    await flushPromises()
    expect(w.text()).toContain('Le nom du nœud est obligatoire')
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Node name is required')
    expect(w.text()).not.toContain('Le nom du nœud est obligatoire')
  })

  it('translates the empty-workflow toast', async () => {
    await applyLocale('fr')
    const w = await mountBuilder()
    const save = w.findAll('button').find((b) => b.text() === 'Enregistrer')!
    await save.trigger('click')
    await flushPromises()
    expect(h.toasts[h.toasts.length - 1]).toEqual({ kind: 'error', msg: "Impossible d'enregistrer un workflow vide. Ajoutez au moins un nœud." })
  })

  it('sends the identical save payload whatever the UI language (node names, messages, labels are data)', async () => {
    const run = async (locale: 'en' | 'fr') => {
      localStorage.clear()
      h.put.mockClear()
      await applyLocale(locale)
      h.nodes = [backendNode('n1', 'Accueil | {x}'), backendNode('n2', 'Suite')]
      h.connections = [{ id: 'c1', workflow_id: 'wf1', source_node_id: 'n1', target_node_id: 'n2', priority: 1, connection_metadata: {} }]
      const w = await mountBuilder()
      // drop a new node of each kind that derives its name from its palette label
      for (const type of ['guardrails', 'userInput', 'humanTransfer', 'end']) {
        await w.trigger('drop', { dataTransfer: { getData: () => type } })
      }
      await flushPromises()
      const save = w.findAll('button').find((b) => /^(Save|Enregistrer)$/.test(b.text()))!
      await save.trigger('click')
      await flushPromises()
      w.unmount()
      return h.put.mock.calls.map(([url, body]) => [url, body])
    }
    const en = await run('en')
    const fr = await run('fr')
    expect(en.length).toBeGreaterThan(0)
    expect(fr).toEqual(en)
    const names = ((en[0][1] as { nodes: Array<{ name: string }> }).nodes).map((n) => n.name)
    expect(names).toEqual(expect.arrayContaining(['Guardrails', 'User Input', 'Human Agent', 'End']))
  })
})
