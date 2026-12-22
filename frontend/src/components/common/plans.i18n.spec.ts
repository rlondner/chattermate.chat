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

const store = vi.hoisted(() => ({ availablePlans: [] as unknown[], fetchPlans: vi.fn() }))

vi.mock('@/composables/useEnterpriseFeatures', async () => {
  const { ref } = await import('vue')
  return {
    useEnterpriseFeatures: () => {
      const subscriptionStore = ref<Record<string, unknown>>({ availablePlans: [] })
      return {
        hasEnterpriseModule: true,
        subscriptionStore,
        initializeSubscriptionStore: vi.fn(async () => { subscriptionStore.value = store }),
      }
    },
  }
})

import UpgradeModal from '@/components/common/UpgradeModal.vue'
import LockedNote from '@/components/common/LockedNote.vue'
import { resetUpgradePlanCatalog } from '@/composables/useUpgradePlan'
import { dayCount, endsIn, trialLabel, upgradeLabel } from '@/utils/planDisplay'

const plan = (name: string, price: number, features: Record<string, boolean>) => ({
  type: name.toLowerCase(), name, price_per_agent: price, billing_interval: 'monthly', features,
})

beforeEach(async () => {
  store.fetchPlans.mockReset().mockResolvedValue(undefined)
  store.availablePlans = [plan('Growth', 9.99, { ai_ticketing: true, workflow: true })]
  resetUpgradePlanCatalog()
  await applyLocale('en')
})
afterEach(async () => {
  await applyLocale('en')
})

describe('upgrade labels', () => {
  it('reads fully French, with the plan name kept as a brand name', async () => {
    expect(upgradeLabel('Growth')).toBe('Upgrade to Growth')
    expect(upgradeLabel(null)).toBe('Upgrade your plan')
    await applyLocale('fr')
    expect(upgradeLabel('Growth')).toBe('Passer à l\'offre Growth')
    expect(upgradeLabel(null)).toBe('Passer à une offre supérieure')
  })

  it('counts days with the French plural (0 and 1 are singular)', async () => {
    await applyLocale('fr')
    expect(dayCount(0)).toBe('0 jour')
    expect(dayCount(1)).toBe('1 jour')
    expect(dayCount(3)).toBe('3 jours')
    expect(endsIn(2)).toBe('dans 2 jours')
    expect(endsIn(0)).toBe('aujourd\'hui')
    expect(trialLabel('Growth', 3)).toBe('Essai Growth · 3 jours restants')
    expect(trialLabel('Growth', 1)).toBe('Essai Growth · 1 jour restant')
    expect(trialLabel('', 2)).toBe('Essai · 2 jours restants')
    expect(trialLabel('Growth', 0)).toBe('Essai Growth se termine aujourd\'hui')
    await applyLocale('en')
    expect(trialLabel('Growth', 0)).toBe('Growth trial ends today')
    expect(dayCount(1)).toBe('1 day')
  })
})

describe('LockedNote', () => {
  const mountNote = () => mount(LockedNote, {
    props: { feature: 'ai_ticketing', action: 'to turn on AI ticketing.' },
    global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })

  it('reads as one French sentence and follows a live language switch', async () => {
    const wrapper = mountNote()
    await flushPromises()
    expect(wrapper.text()).toBe('Upgrade to Growth to turn on AI ticketing.')
    await applyLocale('fr')
    await nextTick()
    expect(wrapper.find('a').text()).toBe('Passer à l\'offre Growth')
    await applyLocale('en')
    await nextTick()
    expect(wrapper.find('a').text()).toBe('Upgrade to Growth')
  })
})

describe('UpgradeModal', () => {
  it('speaks French on its buttons, for a feature and for a limit', async () => {
    await applyLocale('fr')
    const feature = mount(UpgradeModal, { props: { title: 'T', description: 'D', feature: 'workflow' }, attachTo: document.body })
    await flushPromises()
    expect(feature.find('.btn-primary').text()).toBe('Passer à l\'offre Growth')
    expect(feature.find('.btn-ghost').text()).toBe('Plus tard')
    feature.unmount()
    const limit = mount(UpgradeModal, { props: { title: 'T', description: 'D' }, attachTo: document.body })
    await flushPromises()
    expect(limit.find('.btn-primary').text()).toBe('Voir les offres')
    limit.unmount()
  })

  it('keeps the English buttons in English', async () => {
    const limit = mount(UpgradeModal, { props: { title: 'T', description: 'D' }, attachTo: document.body })
    await flushPromises()
    expect(limit.find('.btn-primary').text()).toBe('See plans')
    expect(limit.find('.btn-ghost').text()).toBe('Not now')
    limit.unmount()
  })
})
