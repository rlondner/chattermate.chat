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
import {
    NEW_CHAT_LABEL,
    NEW_CHAT_CONFIRM_QUESTION,
    NEW_CHAT_CONFIRM_ACTION,
    NEW_CHAT_CANCEL_ACTION,
    NEW_CHAT_FAILED_TEXT,
    setNewChatLanguage,
} from '../../webclient/new-chat'

describe('new chat language', () => {
    it('switches all strings to French and back to English', () => {
        setNewChatLanguage('FR')
        expect(NEW_CHAT_LABEL).toBe('Démarrer une nouvelle conversation')
        expect(NEW_CHAT_CONFIRM_QUESTION).toBe(
            'Démarrer une nouvelle conversation ? Cela mettra fin à la conversation en cours.'
        )
        expect(NEW_CHAT_CONFIRM_ACTION).toBe('Démarrer une nouvelle conversation')
        expect(NEW_CHAT_CANCEL_ACTION).toBe('Annuler')
        expect(NEW_CHAT_FAILED_TEXT).toBe('Impossible de démarrer une nouvelle conversation. Veuillez réessayer.')

        setNewChatLanguage('EN')
        expect(NEW_CHAT_LABEL).toBe('Start a new chat')
        expect(NEW_CHAT_CONFIRM_QUESTION).toBe('Start a new chat? This ends the current one.')
        expect(NEW_CHAT_CONFIRM_ACTION).toBe('Start new chat')
        expect(NEW_CHAT_CANCEL_ACTION).toBe('Cancel')
        expect(NEW_CHAT_FAILED_TEXT).toBe("Couldn't start a new chat. Please try again.")
    })
})
