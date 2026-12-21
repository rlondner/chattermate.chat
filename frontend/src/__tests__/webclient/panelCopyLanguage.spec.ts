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

import { describe, expect, it } from 'vitest'
import { COPY_EN, PANEL_COPY, PANEL_PRESENCE_TEXT, setPanelLanguage } from '../../webclient/copy'

describe('panel copy language', () => {
    it('defaults to English', () => {
        setPanelLanguage(undefined)
        expect(PANEL_COPY.poweredBy).toBe('Powered by')
        expect(PANEL_PRESENCE_TEXT.ai).toBe('Replies instantly')
    })

    it('switches every string to French, keys included', () => {
        setPanelLanguage('FR')
        expect(PANEL_COPY.poweredBy).toBe('Propulsé par')
        expect(PANEL_COPY.removeFile('photo.png')).toBe('Supprimer photo.png')
        expect(PANEL_PRESENCE_TEXT.ai).toBe('Répond instantanément')
        setPanelLanguage('EN') // reset for other specs sharing the module singleton
    })

    it('never mutates COPY_EN, so admin-dashboard code pinned to it stays English', () => {
        // Regression test: PANEL_COPY used to be the only export, and admin-dashboard
        // components (e.g. AgentCustomizationView.vue) imported it directly, so a
        // widget-preview switching PANEL_COPY to French leaked into the admin UI.
        // COPY_EN is a separate, never-mutated object that admin code pins to instead.
        setPanelLanguage('FR')
        expect(COPY_EN.welcomeTitle).toBe('Hi there')
        expect(COPY_EN.welcomeSubtitle).toBe('How can we help?')
        expect(COPY_EN.poweredBy).toBe('Powered by')
        // PANEL_COPY, meanwhile, really did switch to French.
        expect(PANEL_COPY.welcomeTitle).toBe('Bonjour')
        setPanelLanguage('EN') // reset for other specs sharing the module singleton
    })
})
