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

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

const mocks = vi.hoisted(() => ({ choose: vi.fn() }))
const locale = ref('en')
vi.mock('@/composables/useLocale', () => ({ useLocale: () => ({ locale, choose: mocks.choose }) }))

import LocaleSwitcher from './LocaleSwitcher.vue'
import { i18n } from '@/i18n'

const mountIt = () => mount(LocaleSwitcher, { global: { plugins: [i18n] } })

describe('LocaleSwitcher', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    locale.value = 'en'
  })

  it('renders both untranslated options in a radiogroup', () => {
    const w = mountIt()
    expect(w.find('[role="radiogroup"]').exists()).toBe(true)
    expect(w.findAll('[role="radio"]').map((r) => r.text())).toEqual(['English', 'Français'])
  })

  it('marks only the current locale as checked', async () => {
    const w = mountIt()
    const radios = () => w.findAll('[role="radio"]').map((r) => r.attributes('aria-checked'))
    expect(radios()).toEqual(['true', 'false'])
    locale.value = 'fr'
    await w.vm.$nextTick()
    expect(radios()).toEqual(['false', 'true'])
  })

  it('clicking an option calls choose with its locale', async () => {
    const w = mountIt()
    await w.findAll('[role="radio"]')[1].trigger('click')
    expect(mocks.choose).toHaveBeenCalledWith('fr')
  })
})
