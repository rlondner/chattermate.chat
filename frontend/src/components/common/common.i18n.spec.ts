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

import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { flushPromises, mount, config } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { i18n, applyLocale } from '@/i18n'
import Modal from './Modal.vue'
import BaseModal from './BaseModal.vue'
import FileUpload from './FileUpload.vue'
import ActionMenu from './ActionMenu.vue'
import GuidanceTextarea from './GuidanceTextarea.vue'

config.global.plugins = [...(config.global.plugins ?? []), i18n]

const NB = ' '

beforeEach(() => applyLocale('en'))
afterEach(() => applyLocale('en'))

describe('Modal and BaseModal close button', () => {
  it('Modal labels the close button in the admin language and follows a live switch', async () => {
    const wrapper = mount(Modal, { slots: { title: 'T', default: 'body' } })
    expect(wrapper.find('.close-button').attributes('aria-label')).toBe('Close')
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('.close-button').attributes('aria-label')).toBe('Fermer')
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.close-button').attributes('aria-label')).toBe('Close')
  })

  it('BaseModal labels the close button in the admin language and follows a live switch', async () => {
    const wrapper = mount(BaseModal, { props: { title: 'Titre' }, slots: { default: 'x' } })
    expect(wrapper.find('.bm-close').attributes('aria-label')).toBe('Close')
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('.bm-close').attributes('aria-label')).toBe('Fermer')
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.bm-close').attributes('aria-label')).toBe('Close')
  })
})

function fileOf(name: string, type: string, body = 'hello'): File {
  return new File([body], name, { type })
}

async function pick(wrapper: ReturnType<typeof mount>, files: File[]) {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
  await flushPromises()
}

describe('FileUpload', () => {
  const errorsOf = (w: ReturnType<typeof mount>) => (w.emitted('error') ?? []).map((e) => e[0] as string)

  it('shows its labels in French and back to English', async () => {
    const wrapper = mount(FileUpload)
    expect(wrapper.find('.upload-button').attributes('title')).toBe('Attach files (or paste screenshots)')
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('.upload-button').attributes('title')).toContain('Joindre des fichiers')
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.upload-button').attributes('title')).toBe('Attach files (or paste screenshots)')
  })

  it('reports a disallowed type in the admin language', async () => {
    const en = mount(FileUpload)
    await pick(en, [fileOf('a.zip', 'application/zip')])
    expect(errorsOf(en)[0]).toMatch(/^File type "application\/zip" is not allowed\. Allowed: /)

    await applyLocale('fr')
    const fr = mount(FileUpload)
    await pick(fr, [fileOf('a.zip', 'application/zip')])
    expect(errorsOf(fr)[0]).toMatch(new RegExp(`^Le type de fichier «${NB}application/zip${NB}» n'est pas autorisé\\.`))
  })

  it('translates the security-check reason inside the message', async () => {
    await applyLocale('fr')
    const fr = mount(FileUpload)
    await pick(fr, [fileOf('a.png', 'text/plain')])
    expect(errorsOf(fr)[0]).toBe(
      `Échec du contrôle de sécurité${NB}: L'extension .png ne correspond pas au type de contenu`,
    )
    await applyLocale('en')
    const en = mount(FileUpload)
    await pick(en, [fileOf('a.png', 'text/plain')])
    expect(errorsOf(en)[0]).toBe('Security check failed: File extension .png does not match content type')
  })

  it('pluralises the slot-limit message (French 0/1 singular)', async () => {
    await applyLocale('fr')
    const fr = mount(FileUpload, { props: { maxFiles: 1 } })
    await pick(fr, [fileOf('a.zip', 'application/zip'), fileOf('b.zip', 'application/zip')])
    expect(errorsOf(fr)[0]).toBe('Vous ne pouvez ajouter que 1 fichier de plus')
    await applyLocale('en')
    const en = mount(FileUpload, { props: { maxFiles: 2 } })
    await pick(en, [fileOf('a.zip', 'application/zip'), fileOf('b.zip', 'application/zip'), fileOf('c.zip', 'application/zip')])
    expect(errorsOf(en)[0]).toBe('Only 2 more files can be uploaded')
  })
})

describe('ActionMenu', () => {
  const Harness = defineComponent({
    setup() {
      const { t } = useI18n()
      return () =>
        h(
          ActionMenu,
          {
            label: t('common.language'),
            items: [
              { id: 'a', label: t('common.edit') },
              { id: 'b', label: t('common.delete'), separated: true },
            ],
          },
          { default: () => 'x' },
        )
    },
  })

  it('shows caller-supplied labels in French and re-renders on a live switch', async () => {
    const wrapper = mount(Harness)
    await wrapper.find('button').trigger('click')
    expect(wrapper.find('button').attributes('aria-label')).toBe('Language')
    expect(wrapper.findAll('.item-label').map((n) => n.text())).toEqual(['Edit', 'Delete'])
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('button').attributes('aria-label')).toBe('Langue')
    expect(wrapper.findAll('.item-label').map((n) => n.text())).toEqual(['Modifier', 'Supprimer'])
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.findAll('.item-label').map((n) => n.text())).toEqual(['Edit', 'Delete'])
  })
})

describe('GuidanceTextarea', () => {
  it('takes translated label/hint from its caller and translates its own toggle', async () => {
    const wrapper = mount(GuidanceTextarea, {
      props: { modelValue: '', label: 'L', hint: 'H', example: 'ex' },
      global: { stubs: { 'font-awesome-icon': true } },
    })
    expect(wrapper.find('.example-toggle').text()).toBe('See an example')
    await applyLocale('fr')
    await flushPromises()
    expect(wrapper.find('.example-toggle').text()).toBe('Voir un exemple')
    await wrapper.find('.example-toggle').trigger('click')
    expect(wrapper.find('.example-toggle').text()).toBe("Masquer l'exemple")
    expect(wrapper.find('.example-use').text()).toBe('Utiliser comme point de départ')
    await applyLocale('en')
    await flushPromises()
    expect(wrapper.find('.example-toggle').text()).toBe('Hide example')
  })
})
