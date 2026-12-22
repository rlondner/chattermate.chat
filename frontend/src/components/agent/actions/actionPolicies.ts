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

import { i18n } from '@/i18n'
import type { ActionConfirmPolicy, AgentActionInput } from '@/types/agentActions'

/** One place for how each confirm policy is named in the UI. */
export const CONFIRM_POLICIES: { value: ActionConfirmPolicy }[] = [
  { value: 'never' },
  { value: 'always' },
  { value: 'when_overwriting' },
]

export function policyLabel(policy: ActionConfirmPolicy): string {
  const key = `agentActions.policy.${policy}.label`
  return i18n.global.te(key) ? i18n.global.t(key) : policy
}

export function policyHint(policy: ActionConfirmPolicy): string {
  const key = `agentActions.policy.${policy}.hint`
  return i18n.global.te(key) ? i18n.global.t(key) : ''
}

/** Same rule as the server, so bad names are caught before saving. */
export const ACTION_NAME_PATTERN = /^[a-z][a-z0-9_]{0,63}$/

/** Same cap as the server's ACTION_CONFIRM_TEXT_MAX_CHARS default. */
export const CONFIRM_TEXT_MAX_CHARS = 500

/** How confirm text names a value the page sent with setContext (filled on the server). */
export const CONFIRM_TEXT_CONTEXT_EXAMPLE = '{{ctx.terms_url}}'

export const EMPTY_PARAMETERS = { type: 'object', properties: {} }

export function blankAction(): AgentActionInput {
  return {
    name: '',
    label: '',
    description: '',
    parameters: { ...EMPTY_PARAMETERS, properties: {} },
    confirm: 'never',
    confirm_text: null,
    sensitive_form: false,
    enabled: true,
  }
}

/** Parse the schema text box. Returns an error message instead of throwing. */
export function parseParameters(text: string): { value?: Record<string, unknown>; error?: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { error: i18n.global.t('agentActions.params.invalidJson') }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: i18n.global.t('agentActions.params.notObject') }
  }
  if ((parsed as Record<string, unknown>).type !== 'object') {
    return { error: i18n.global.t('agentActions.params.needType') }
  }
  return { value: parsed as Record<string, unknown> }
}
