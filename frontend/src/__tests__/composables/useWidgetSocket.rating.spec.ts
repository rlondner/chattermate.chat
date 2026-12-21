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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** The system note dropped into the transcript once a rating submits. */
describe('widget: rating-submitted system note', () => {
  type Handler = (...args: any[]) => void
  const handlers = new Map<string, Handler[]>()
  const fire = (event: string, ...args: any[]) => (handlers.get(event) || []).forEach((h) => h(...args))

  vi.mock('socket.io-client', () => ({ io: () => (globalThis as any).__ratingSocket }))

  beforeEach(() => {
    handlers.clear()
    ;(globalThis as any).__ratingSocket = {
      active: true, connected: false, connect: vi.fn(), disconnect: vi.fn(), emit: vi.fn(), off: vi.fn(),
      removeAllListeners: vi.fn(() => handlers.clear()),
      on: vi.fn((event: string, handler: Handler) => { handlers.set(event, [...(handlers.get(event) || []), handler]) }),
    }
  })

  afterEach(async () => {
    const { setPanelLanguage } = await import('@/webclient/copy')
    setPanelLanguage('EN')
    vi.resetModules()
  })

  it('thanks the visitor in English by default', async () => {
    const { useWidgetSocket } = await import('@/composables/useWidgetSocket')
    const w = useWidgetSocket()
    w.setToken('t')
    w.connect()

    fire('rating_submitted', { success: true, message: 'ok' })

    expect(w.messages.value.at(-1)?.message).toBe('Thank you for your feedback!')
  })

  it('thanks the visitor in French for a French bot', async () => {
    const { setPanelLanguage } = await import('@/webclient/copy')
    setPanelLanguage('FR')
    const { useWidgetSocket } = await import('@/composables/useWidgetSocket')
    const w = useWidgetSocket()
    w.setToken('t')
    w.connect()

    fire('rating_submitted', { success: true, message: 'ok' })

    expect(w.messages.value.at(-1)?.message).toBe('Merci pour votre avis !')
  })

  it('adds nothing when the submission failed', async () => {
    const { useWidgetSocket } = await import('@/composables/useWidgetSocket')
    const w = useWidgetSocket()
    w.setToken('t')
    w.connect()

    fire('rating_submitted', { success: false, message: 'nope' })

    expect(w.messages.value).toHaveLength(0)
  })
})
