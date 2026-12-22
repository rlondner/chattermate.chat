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
import { defineComponent, h as vh, nextTick } from 'vue'
import { i18n, applyLocale } from '@/i18n'

config.global.stubs = { ...config.global.stubs, 'font-awesome-icon': true, teleport: true, RouterLink: true }
config.global.plugins = [...(config.global.plugins ?? []), i18n]

const h = vi.hoisted(() => ({ enterprise: false, fail: false, data: {} as Record<string, any> }))
const apiGet = vi.hoisted(() => vi.fn())

vi.mock('@/layouts/DashboardLayout.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('@/services/api', () => ({ default: { get: apiGet } }))
vi.mock('@/composables/useEnterpriseFeatures', async () => {
  const { ref } = await import('vue')
  return {
    useEnterpriseFeatures: () => ({
      get hasEnterpriseModule() { return h.enterprise },
      moduleImports: {}, enterpriseComponent: () => ({ render: () => null }),
      subscriptionStore: ref({ availablePlans: [] }), initializeSubscriptionStore: vi.fn().mockResolvedValue(undefined),
    }),
  }
})
vi.mock('@/utils/storage', () => ({
  useSubscriptionStorage: () => ({
    getCurrentSubscription: () => null, isSubscriptionActive: () => false, hasFeature: () => false,
  }),
}))

import AnalyticsView from '@/views/AnalyticsView.vue'

const WEIRD = 'Zoë {name} | 100%'
const series = (n = 3) => ({
  data: Array.from({ length: n }, (_, i) => i + 1),
  labels: Array.from({ length: n }, (_, i) => `2026-01-0${i + 5}T00:00:00Z`),
  total: 6, change: 12.5, trend: 'up',
})

// An apexchart stand-in that exposes the options and series it was given
const Apex = defineComponent({
  name: 'ApexStub',
  props: ['options', 'series', 'type', 'height'],
  setup: () => () => vh('div', { class: 'apex' }),
})

const reset = () => {
  h.enterprise = false
  h.fail = false
  h.data = {
    '/analytics': {
      conversations: series(), aiClosures: series(), transfers: series(),
      ratings: {
        bot: series(), human: series(), bot_avg: 4.25, human_avg: 3.5, bot_count: 1, human_count: 2,
        bot_change: -3.04, human_change: 0, bot_trend: 'down', human_trend: 'up',
      },
    },
    '/analytics/agent-performance': {
      bot_agents: [{ id: 'b1', name: WEIRD, total_chats: 8, closed_chats: 6, avg_rating: 4.5, rating_count: 3 }],
      human_agents: [], time_range: '7d',
    },
    '/analytics/customer-analytics': {
      customers: [
        { id: 'c1', email: 'a@x.test', full_name: WEIRD, total_chats: 3, last_interaction: '2026-01-05T10:00:00Z', avg_rating: 4, rating_count: 1 },
        { id: 'c2', email: 'b@x.test', full_name: null, total_chats: 1, last_interaction: '2026-01-06T10:00:00Z', avg_rating: 2, rating_count: 1 },
      ],
      time_range: '7d', pagination: { page: 1, page_size: 10, total_count: 2, total_pages: 1 },
    },
    '/analytics/customer-details/c1': { feedback: [{ rating: 5, feedback: 'Great {x} | 5%', created_at: '2026-01-05T10:00:00Z', agent_name: null }] },
    '/analytics/sentiment': {
      distribution: { positive: 3, neutral: 1, negative: 1 }, total_analyzed: 5, avg_score: 0.42, score_change: 4.2, score_trend: 'up',
      trend: { data: [0.1, 0.2], labels: ['2026-01-05T00:00:00Z', '2026-01-06T00:00:00Z'], message_counts: [1, 2] },
      negative_sessions: [{ session_id: 'abcdef1234567890', sentiment_label: 'negative', sentiment_score: -0.6, status: 'closed' }],
      time_range: '7d',
    },
    '/analytics/session-sentiment/abcdef1234567890': {
      session_id: 'abcdef1234567890', overall_sentiment: { label: 'negative', score: -0.6 },
      messages: [{ id: 1, message: null, sentiment_label: 'negative', sentiment_score: -0.6, created_at: '2026-01-05T10:00:00Z' }],
    },
  }
}

beforeEach(async () => {
  vi.clearAllMocks()
  reset()
  apiGet.mockImplementation(async (url: string) => {
    if (h.fail) throw { response: { status: 500 } }
    if (!(url in h.data)) throw new Error(`unmocked ${url}`)
    return { data: h.data[url] }
  })
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

const mountView = async () => {
  const w = mount(AnalyticsView, { global: { components: { apexchart: Apex } } })
  await flushPromises()
  return w
}
type W = Awaited<ReturnType<typeof mountView>>
const tabBtn = (w: W, i: number) => w.findAll('.tab-buttons button')[i]
const openTab = async (w: W, i: number) => {
  await tabBtn(w, i).trigger('click')
  await flushPromises()
}
const charts = (w: W) => w.findAllComponents(Apex)

describe('AnalyticsView i18n', () => {
  it('shows English by default', async () => {
    const w = await mountView()
    for (const s of ['Overview', 'Agent Performance', 'Total Conversations', 'Human Transfers', 'Conversations Over Time', 'Rating Comparison', '24h', '+12.5%']) {
      expect(w.text()).toContain(s)
    }
    expect(w.text()).toContain('1 rating')
    expect(w.text()).toContain('2 ratings')
  })

  it('shows French when mounted in fr, with locale-formatted figures', async () => {
    await applyLocale('fr')
    const w = await mountView()
    for (const s of ['Vue d\'ensemble', 'Performance des agents', 'Total des conversations', 'Transferts vers un humain', 'Conversations au fil du temps', 'Comparaison des notes', '7 j']) {
      expect(w.text()).toContain(s)
    }
    expect(w.text()).toMatch(/\+12,5\s%/)
    expect(w.text()).toContain('4,3')
    expect(w.text()).not.toContain('Total Conversations')
  })

  it('uses French singular for 0 and 1 and plural from 2 (rendered)', async () => {
    await applyLocale('fr')
    const w = await mountView()
    expect(w.text()).toContain('1 note')
    expect(w.text()).not.toContain('1 notes')
    expect(w.text()).toContain('2 notes')
  })

  it('follows a live en -> fr -> en switch without remounting, and recomputes the chart options', async () => {
    const w = await mountView()
    const enOptions = charts(w)[0].props('options') as any
    expect(charts(w)[1].props('series').map((s: any) => s.name)).toEqual(['AI Closures', 'Human Transfers'])
    const ts = Date.UTC(2026, 0, 5, 12)
    const enLabel = enOptions.xaxis.labels.formatter(ts)
    expect(enLabel).toContain('Jan')
    await applyLocale('fr')
    await nextTick()
    expect(w.text()).toContain('Vue d\'ensemble')
    const frOptions = charts(w)[0].props('options') as any
    expect(frOptions).not.toBe(enOptions)
    expect(frOptions.xaxis.labels.formatter(ts)).toContain('janv.')
    expect(frOptions.tooltip.x.formatter(ts)).toContain('janv.')
    expect(charts(w)[1].props('series').map((s: any) => s.name)).toEqual(['Clôtures par l\'IA', 'Transferts vers un humain'])
    expect(charts(w)[2].props('series').map((s: any) => s.name)).toEqual(['Note du bot', 'Note des agents humains'])
    expect(charts(w)[2].props('options').legend.show).toBe(true)
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Overview')
    expect(charts(w)[1].props('series').map((s: any) => s.name)).toEqual(['AI Closures', 'Human Transfers'])
    expect(w.text()).not.toContain('Vue d\'ensemble')
  })

  it('keeps chart data keyed by raw values whatever the language', async () => {
    const w = await mountView()
    const en = JSON.stringify(charts(w)[0].props('series')[0].data)
    await applyLocale('fr')
    await nextTick()
    expect(JSON.stringify(charts(w)[0].props('series')[0].data)).toBe(en)
  })

  it('translates agent performance and renders a name with { | % literally', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await openTab(w, 1)
    for (const s of ['Agents IA', 'Agents humains', 'Taux de clôture', 'Nombre de notes']) expect(w.text()).toContain(s)
    expect(w.text()).toContain(WEIRD)
    expect(w.text()).toMatch(/75,0\s%/)
  })

  it('translates the customer table, plural count and details dialog', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await openTab(w, 2)
    for (const s of ['Dernière interaction', 'Voir les détails', 'Anonyme', '2 clients', 'par page']) expect(w.text()).toContain(s)
    expect(w.text()).toContain(WEIRD)
    await w.findAll('.view-details-btn')[0].trigger('click')
    await flushPromises()
    for (const s of ['Détails du client', 'Pris en charge par :', 'Bot IA', 'Commentaire du client :']) expect(w.text()).toContain(s)
    expect(w.text()).toContain('Great {x} | 5%')
    expect(w.text()).toContain('05/01/2026') // numeric date, day first in French
  })

  it('uses a singular customer count of 1', async () => {
    h.data['/analytics/customer-analytics'].customers = [h.data['/analytics/customer-analytics'].customers[0]]
    h.data['/analytics/customer-analytics'].pagination.total_count = 1
    await applyLocale('fr')
    const w = await mountView()
    await openTab(w, 2)
    expect(w.find('.total-items').text()).toBe('1 client')
  })

  it('translates sentiment tab, chart labels and raw labels stay as classes', async () => {
    await applyLocale('fr')
    const w = await mountView()
    await openTab(w, 3)
    for (const s of ['Messages analysés', 'Sentiment moyen', 'Positif', 'Sessions à surveiller', 'Voir les détails']) expect(w.text()).toContain(s)
    expect(w.text()).toMatch(/60\s%\sdu total/)
    const donut = charts(w).find((c) => c.props('type') === 'donut')!
    expect(donut.props('options').labels).toEqual(['Positif', 'Neutre', 'Négatif'])
    expect(donut.props('options').plotOptions.pie.donut.labels.total.label).toBe('Total')
    expect(w.find('.sentiment-table .sentiment-badge').classes()).toContain('negative')
    expect(w.find('.sentiment-table .sentiment-badge').text()).toBe('Négatif')
    expect(w.find('.status-text').text()).toBe('clôturée')
    await w.find('.view-details-btn').trigger('click')
    await flushPromises()
    for (const s of ['Détail du sentiment de la session', 'Global :', 'Aucun contenu']) expect(w.text()).toContain(s)
    await applyLocale('en')
    await nextTick()
    expect(w.text()).toContain('Session Sentiment Breakdown')
    expect(w.text()).toContain('No content')
    expect(w.find('.status-text').text()).toBe('closed')
  })

  it('translates the locked screen and the upgrade line', async () => {
    h.enterprise = true
    await applyLocale('fr')
    const w = await mountView()
    expect(w.text()).toContain('Fonctionnalité premium')
    expect(w.text()).toContain('Analyses en temps réel')
    expect(w.text()).toContain('Changer d\'offre')
  })

  it('keeps an error message following the language', async () => {
    h.fail = true
    await applyLocale('fr')
    const w = await mountView()
    expect(w.find('.error-state').text()).toBe(i18n.global.t('errors.http.500'))
    const frText = w.find('.error-state').text()
    await applyLocale('en')
    await nextTick()
    expect(w.find('.error-state').text()).not.toBe(frText)
  })

  it('sends identical request params whatever the UI language', async () => {
    const run = async (locale: 'en' | 'fr') => {
      apiGet.mockClear()
      await applyLocale(locale)
      const w = await mountView()
      for (const i of [1, 2, 3]) await openTab(w, i)
      await w.findAll('.time-range-selector button')[2].trigger('click')
      await flushPromises()
      const calls = apiGet.mock.calls.map((c) => JSON.stringify(c))
      w.unmount()
      return calls
    }
    const en = await run('en')
    const fr = await run('fr')
    expect(en.length).toBeGreaterThan(4)
    expect(fr).toEqual(en)
    expect(en.some((c) => c.includes('"time_range":"30d"'))).toBe(true)
  })
})
