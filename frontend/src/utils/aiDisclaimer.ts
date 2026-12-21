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

/**
 * The footer line disclosing that replies are AI-generated.
 *
 * Copy and visibility rule live here, not in each template, so the live widget,
 * the dashboard preview and the settings description cannot drift apart.
 *
 * AI_DISCLAIMER_TEXT is `let`, not `const`: setAiDisclaimerLanguage() reassigns
 * it, and ES module imports are live bindings, so every importer sees the change
 * without being changed itself (same mechanism as new-chat.ts). Call it once,
 * before the widget's first render (see useWidgetCustomization.ts).
 *
 * The admin dashboard (AgentCustomizationView.vue's settings description) must
 * import AI_DISCLAIMER_TEXT_EN instead, not this mutable export — it shares the
 * same module graph as the live widget/preview and must stay pinned to English
 * regardless of any bot's configured language (see copy.ts's COPY_EN for the
 * same pattern, fixed for the same reason).
 */
export const AI_DISCLAIMER_TEXT_EN = 'AI can make mistakes. Check important info.'
const AI_DISCLAIMER_TEXT_FR = "L'IA peut faire des erreurs. Vérifiez les informations importantes."

export let AI_DISCLAIMER_TEXT = AI_DISCLAIMER_TEXT_EN

export function setAiDisclaimerLanguage(language: string | undefined): void {
    AI_DISCLAIMER_TEXT = language === 'FR' ? AI_DISCLAIMER_TEXT_FR : AI_DISCLAIMER_TEXT_EN
}

/**
 * Whether the disclosure should be rendered.
 *
 * Two deliberate choices:
 *
 * - `!== false` rather than `=== true`. A widget served before this setting
 *   existed sends no value at all, and missing configuration must fail towards
 *   disclosing rather than towards hiding.
 * - Hidden once a human agent takes the conversation over. From that point the
 *   replies are written by a person, so the line would simply be untrue.
 */
export function shouldShowAiDisclaimer(
  enabled: boolean | undefined | null,
  handedOverToHuman = false,
): boolean {
  return enabled !== false && !handedOverToHuman
}
