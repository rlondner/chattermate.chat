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

import { describe, it, expect, vi, afterEach } from 'vitest'


import { panelFrameFor, useWidgetCustomization } from '@/composables/useWidgetCustomization'
import { AI_DISCLAIMER_TEXT, setAiDisclaimerLanguage } from '@/utils/aiDisclaimer'
import { PANEL_COPY, setPanelLanguage } from '@/webclient/copy'
import { NEW_CHAT_LABEL, setNewChatLanguage } from '@/webclient/new-chat'

describe('useWidgetCustomization', () => {
    afterEach(() => {
        vi.restoreAllMocks()
        delete (window as any).__INITIAL_DATA__
        setPanelLanguage('EN')
        setNewChatLanguage('EN')
        setAiDisclaimerLanguage('EN')
    })

    it('forwards widget_display to the parent in CUSTOMIZATION_UPDATE', () => {
        const postMessage = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {})
        const { applyCustomization } = useWidgetCustomization()

        applyCustomization({
            chat_bubble_color: '#123456',
            customization_metadata: { widget_display: { mode: 'sidebar-left', width: 420 } },
        } as any)

        const message = postMessage.mock.calls.at(-1)![0] as any
        expect(message.type).toBe('CUSTOMIZATION_UPDATE')
        expect(message.data.chat_bubble_color).toBe('#123456')
        expect(message.data.widget_display).toEqual({ mode: 'sidebar-left', width: 420 })
    })

    it('forwards the launcher and its logo', () => {
        const postMessage = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {})
        const { applyCustomization } = useWidgetCustomization()

        applyCustomization({
            customization_metadata: { launcher: { size: 'sm' } },
            launcher_logo_url: 'https://cdn.example/logo.webp',
        } as any)

        const message = postMessage.mock.calls.at(-1)![0] as any
        expect(message.data.launcher).toEqual({ size: 'sm' })
        expect(message.data.launcher_logo_url).toBe('https://cdn.example/logo.webp')
    })

    it('sends no widget_display when the metadata has none', () => {
        const postMessage = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {})
        const { applyCustomization } = useWidgetCustomization()

        applyCustomization({ customization_metadata: { avatar_style: 'orb' } } as any)

        const message = postMessage.mock.calls.at(-1)![0] as any
        expect(message.type).toBe('CUSTOMIZATION_UPDATE')
        expect(message.data.widget_display).toBeUndefined()
    })

    it('frames the panel with its theme\'s radius, shadow, glow and backdrop', () => {
        const postMessage = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {})
        const { applyCustomization } = useWidgetCustomization()
        // An agent that once chose the classic widget gets the panel all the same
        applyCustomization({ chat_style: 'GLASS', customization_metadata: { widget_ui: { version: 1 } } } as any)
        const panel = (postMessage.mock.calls.at(-1)![0] as any).data.panel
        expect(panel).toEqual({ ui: 2, radius: 22, elevation: 'dark', glow: 'rgba(157,140,255,.26)', glass: true })

        applyCustomization({ chat_style: 'SUNRISE' } as any)
        const sunrise = (postMessage.mock.calls.at(-1)![0] as any).data.panel
        expect(sunrise).toMatchObject({ ui: 2, radius: 24, elevation: 'light', glass: false })
        expect(panelFrameFor({})).toMatchObject({ ui: 2 })
    })

    it('sets the panel copy language from window.__INITIAL_DATA__', () => {
        (window as any).__INITIAL_DATA__ = {
            widgetId: 'w1',
            agentName: 'Support',
            customization: { language: 'FR' },
            customerId: '',
            customer: {},
        }

        const { initializeFromData } = useWidgetCustomization()
        initializeFromData()

        expect(PANEL_COPY.poweredBy).toBe('Propulsé par')
    })

    it('leaves PANEL_COPY in English when no language is set', () => {
        (window as any).__INITIAL_DATA__ = {
            widgetId: 'w1',
            agentName: 'Support',
            customization: {},
            customerId: '',
            customer: {},
        }

        const { initializeFromData } = useWidgetCustomization()
        initializeFromData()

        expect(PANEL_COPY.poweredBy).toBe('Powered by')
    })

    it('also wires setNewChatLanguage from window.__INITIAL_DATA__', () => {
        (window as any).__INITIAL_DATA__ = {
            widgetId: 'w1',
            agentName: 'Support',
            customization: { language: 'FR' },
            customerId: '',
            customer: {},
        }

        const { initializeFromData } = useWidgetCustomization()
        initializeFromData()

        expect(NEW_CHAT_LABEL).toBe('Démarrer une nouvelle conversation')
    })

    it('also wires setAiDisclaimerLanguage from window.__INITIAL_DATA__', () => {
        (window as any).__INITIAL_DATA__ = {
            widgetId: 'w1',
            agentName: 'Support',
            customization: { language: 'FR' },
            customerId: '',
            customer: {},
        }

        const { initializeFromData } = useWidgetCustomization()
        initializeFromData()

        expect(AI_DISCLAIMER_TEXT).toBe("L'IA peut faire des erreurs. Vérifiez les informations importantes.")
    })

})
