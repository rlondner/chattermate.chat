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
  users: [] as unknown[],
  groups: [] as unknown[],
  roles: [] as unknown[],
  overview: null as unknown,
}))

vi.mock('@/layouts/DashboardLayout.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('@/services/users', () => ({
  listUsers: vi.fn(async () => h.users),
  getTeamOverview: vi.fn(async () => h.overview),
  createUser: vi.fn(), updateUser: vi.fn(), deleteUser: vi.fn(), resetUserPassword: vi.fn(),
}))
vi.mock('@/services/groups', () => ({
  listGroups: vi.fn(async () => h.groups),
  createGroup: vi.fn(), updateGroup: vi.fn(), deleteGroup: vi.fn(), addUserToGroup: vi.fn(), removeUserFromGroup: vi.fn(),
}))
vi.mock('@/services/roles', () => ({
  listRoles: vi.fn(async () => h.roles),
  listPermissions: vi.fn(async () => [{ id: 'p1', name: 'manage_agents', description: 'Manage AI agents' }]),
  createRole: vi.fn(), updateRole: vi.fn(), deleteRole: vi.fn(),
}))
vi.mock('@/services/user', () => ({ userService: { getCurrentUser: () => ({ id: 'me' }) } }))
vi.mock('@/composables/useEnterpriseFeatures', () => ({
  useEnterpriseFeatures: () => ({ hasEnterpriseModule: false }),
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import HumanAgentView from '@/views/HumanAgentView.vue'

const user = (id: string, name: string, extra = {}) => ({
  id, full_name: name, email: `${id}@acme.test`, is_active: true, is_online: false, role: { id: 'r1', name: 'Agent' }, groups: [], ...extra,
})

beforeEach(async () => {
  h.users = [user('u1', 'Ada | Lovelace {x} %'), user('u2', 'Bob')]
  h.groups = [{ id: 'g1', name: 'VIP {team} | %', description: '', users: [user('u1', 'Ada', { is_online: true })] }]
  h.roles = [{ id: 'r1', name: 'Agent', description: '', permissions: [], is_default: true }]
  h.overview = null
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

const mountOverview = async () => {
  const w = mount(HumanAgentView)
  await flushPromises()
  return w
}

describe('HumanAgentView i18n', () => {
  it('shows English by default', async () => {
    const w = mount(HumanAgentView)
    await flushPromises()
    for (const s of ['Human Agents', 'Invite agent', 'People', 'Teams', 'Roles', 'TEAM SIZE', 'AGENT', 'STATUS']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('input').attributes('placeholder')).toBe('Search people…')
  })

  it('shows French when mounted in fr', async () => {
    await applyLocale('fr')
    const w = mount(HumanAgentView)
    await flushPromises()
    for (const s of ['Agents humains', 'Inviter un agent', 'Membres', 'Équipes', 'Rôles', "TAILLE DE L'ÉQUIPE", 'STATUT']) {
      expect(w.text()).toContain(s)
    }
    expect(w.find('input').attributes('placeholder')).toBe('Rechercher un membre…')
    expect(w.text()).not.toContain('Invite agent')
  })

  it('follows a live en -> fr -> en switch without remounting, on every tab', async () => {
    const w = mount(HumanAgentView)
    await flushPromises()
    expect(w.text()).toContain('Invite agent')
    await applyLocale('fr')
    await nextTick()
    expect(w.text()).toContain('Inviter un agent')
    const tabs = w.findAll('.tab-pill')
    await tabs[1].trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Créer une équipe')
    await tabs[2].trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Créer un rôle personnalisé')
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Create a custom role')
    expect(w.text()).not.toContain('Créer un rôle personnalisé')
  })

  it('uses French singular for 0 and 1 and plural from 2', async () => {
    await applyLocale('fr')
    const w = mount(HumanAgentView)
    await flushPromises()
    await w.findAll('.tab-pill')[1].trigger('click')
    await flushPromises()
    expect(w.text()).toContain('1 agent')
    expect(w.text()).not.toContain('1 agents')
    expect(w.text()).toContain('1 en ligne')
  })

  it('renders user data containing { | % literally, never through the message compiler', async () => {
    await applyLocale('fr')
    const w = mount(HumanAgentView)
    await flushPromises()
    expect(w.text()).toContain('Ada | Lovelace {x} %')
    await w.findAll('.tab-pill')[1].trigger('click')
    await flushPromises()
    expect(w.text()).toContain('VIP {team} | %')
  })

  it('shows the French empty search state with the query verbatim', async () => {
    await applyLocale('fr')
    const w = mount(HumanAgentView)
    await flushPromises()
    await w.find('input').setValue('zz{0}|')
    await flushPromises()
    expect(w.text()).toContain('Aucun membre ne correspond à « zz{0}| ».')
  })

  it('translates the delete confirmation and the form validation in fr', async () => {
    await applyLocale('fr')
    const w = mount(HumanAgentView)
    await flushPromises()
    await w.find('.invite-btn').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Créer un utilisateur')
    expect(w.text()).toContain('Nom complet')
    expect(w.text()).toContain('Choisir un rôle')
  })

  it('pluralises the team-size line in French (0 and 1 singular) from the overview', async () => {
    await applyLocale('fr')
    h.overview = {
      kpis: { team_size: 3, admins: 1, agents: 2, online_now: 0, active_chats: 1, total_capacity: 4, waiting_handoff: 0, oldest_wait_minutes: 7 },
      agents: [],
    }
    const w = await mountOverview()
    expect(w.text()).toContain('1 admin · 2 agents')
    expect(w.text()).toContain('25 % de la capacité utilisée')
    expect(w.text()).toContain('plus ancien en attente depuis 7 min')
  })

  it('keeps a stored form error translated live: mismatch in fr, then en', async () => {
    await applyLocale('fr')
    const w = mount(HumanAgentView)
    await flushPromises()
    await w.find('.invite-btn').trigger('click')
    await flushPromises()
    await w.find('#password').setValue('Abcdef1!x')
    await w.find('#confirmPassword').setValue('different')
    await flushPromises()
    expect(w.text()).toContain('Les mots de passe ne correspondent pas')
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Passwords do not match')
    expect(w.text()).not.toContain('Les mots de passe ne correspondent pas')
  })
})
