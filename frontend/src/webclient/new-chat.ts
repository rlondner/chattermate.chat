/*
 * Copyright 2024-2026 ChatterMate
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Copy for the "New chat" control. Starting a new chat ends the current one for
 * good, so both surfaces (chat header and the Ask AI bar) ask the same question in
 * the same words, from here.
 *
 * These are `export let`, not `export const`: setNewChatLanguage() reassigns
 * them, and ES module imports are live bindings, so every importer sees the
 * change without being changed itself. Call it once, before the widget's first
 * render (see useWidgetCustomization.ts).
 */
export let NEW_CHAT_LABEL = 'Start a new chat'
export let NEW_CHAT_CONFIRM_QUESTION = 'Start a new chat? This ends the current one.'
export let NEW_CHAT_CONFIRM_ACTION = 'Start new chat'
export let NEW_CHAT_CANCEL_ACTION = 'Cancel'
export let NEW_CHAT_FAILED_TEXT = "Couldn't start a new chat. Please try again."

/** How long the confirmation stays up before it gives up on being answered. */
export const NEW_CHAT_CONFIRM_TIMEOUT_MS = 15000

export function setNewChatLanguage(language: string | undefined): void {
    const fr = language === 'FR'
    NEW_CHAT_LABEL = fr ? 'Démarrer une nouvelle conversation' : 'Start a new chat'
    NEW_CHAT_CONFIRM_QUESTION = fr
        ? 'Démarrer une nouvelle conversation ? Cela mettra fin à la conversation en cours.'
        : 'Start a new chat? This ends the current one.'
    NEW_CHAT_CONFIRM_ACTION = fr ? 'Démarrer une nouvelle conversation' : 'Start new chat'
    NEW_CHAT_CANCEL_ACTION = fr ? 'Annuler' : 'Cancel'
    NEW_CHAT_FAILED_TEXT = fr
        ? "Impossible de démarrer une nouvelle conversation. Veuillez réessayer."
        : "Couldn't start a new chat. Please try again."
}
