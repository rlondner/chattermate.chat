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

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { applyLocale } from '@/i18n'
import {
  accountLimitState, accountNamesSummary, accountWarning, noAgentWarning, noAgentText,
  EMAIL_INBOX, WHATSAPP_NUMBER,
} from '@/utils/channelAccounts'
import { ACCOUNT_LISTS } from '@/utils/channelAccountLists'
import { blockedReplyText } from '@/utils/sendProblem'
import { languageLabel } from '@/utils/whatsappLanguages'
import { previewTemplate, templatePreviewText } from '@/utils/whatsappTemplates'
import { signupSteps, whatsAppNothingBack } from '@/utils/metaSignupSteps'
import type { ChannelAccount } from '@/services/channels'

const account = (overrides: Partial<ChannelAccount> = {}): ChannelAccount => ({
  id: 'a1', channel_type: 'whatsapp', external_account_id: 'PN1',
  display_name: 'Support { | % }', is_active: true, agent_id: 'ag1', ...overrides,
})
const auth = { name: 'otp', category: 'AUTHENTICATION', status: 'APPROVED', language: 'en_US', components: [] } as never

describe('channel account helpers follow the active language', () => {
  beforeEach(() => applyLocale('en'))
  afterEach(() => applyLocale('en'))

  it('words warnings in English and in French, resolved at call time', async () => {
    const accounts = [account({ needs_reconnect: true })]
    expect(accountWarning(accounts)).toBe('Access expired for Support { | % } — reconnect to resume replies.')
    expect(noAgentWarning([account({ agent_id: null })])).toBe('No agent: messages wait in your inbox.')
    await applyLocale('fr')
    expect(accountWarning(accounts)).toBe('L\'accès a expiré pour Support { | % } : reconnectez-le pour reprendre les réponses.')
    expect(noAgentWarning([account({ agent_id: null })])).toBe('Aucun agent : les messages attendent dans votre boîte de réception.')
    expect(noAgentWarning([account({ agent_id: null, display_name: 'A' }), account({ display_name: 'B' })]))
      .toBe('Aucun agent sur A : les messages attendent dans votre boîte de réception.')
    expect(noAgentText()).toBe('Aucun agent : les messages attendent dans votre boîte de réception.')
    await applyLocale('en')
    expect(accountWarning(accounts)).toContain('Access expired for')
  })

  it('names the first accounts and how many more', async () => {
    const names = ['A', 'B', 'C', 'D', 'E'].map(n => account({ display_name: n }))
    expect(accountNamesSummary(names)).toBe('A, B and 3 more')
    await applyLocale('fr')
    expect(accountNamesSummary(names)).toBe('A, B et 3 autres')
  })

  it('counts against the plan limit with French singular for 0 and 1', async () => {
    expect(accountLimitState(1, 2, WHATSAPP_NUMBER).usage).toBe('1 of 2 numbers on your plan')
    await applyLocale('fr')
    expect(accountLimitState(1, 2, WHATSAPP_NUMBER).usage).toBe('1 sur 2 numéros dans votre offre')
    expect(accountLimitState(1, 1, WHATSAPP_NUMBER).usage).toBe('1 sur 1 numéro dans votre offre')
    expect(accountLimitState(0, null, WHATSAPP_NUMBER).usage).toBe('0 numéro connecté')
    expect(accountLimitState(3, null, EMAIL_INBOX).usage).toBe('3 boîtes e-mail connectées')
    expect(accountLimitState(3, 2, WHATSAPP_NUMBER).usage).toBe('3 numéros connectés · votre offre en inclut 2')
    expect(accountLimitState(2, 2, WHATSAPP_NUMBER).limitText).toBe('Votre offre inclut 2 numéros WhatsApp.')
    expect(accountLimitState(1, 1, EMAIL_INBOX).limitText).toBe('Votre offre inclut 1 boîte e-mail.')
  })

  it('words the account lists in the active language', async () => {
    const list = ACCOUNT_LISTS.whatsapp
    expect(list.title).toBe('WhatsApp numbers')
    expect(list.problem(account({ needs_reconnect: true }))).toBe('Access expired: reconnect to resume replies')
    await applyLocale('fr')
    expect(list.title).toBe('Numéros WhatsApp')
    expect(list.addLabel).toBe('Ajouter un numéro')
    expect(list.problem(account({ needs_reconnect: true }))).toBe('Accès expiré : reconnectez-le pour reprendre les réponses')
    expect(list.actionLabel(account({ needs_reconnect: true }))).toBe('Reconnecter')
    expect(ACCOUNT_LISTS.email.actionLabel(account({ agent_id: null }))).toBe('Attribuer un agent')
  })

  it('words send-problem and template helpers in the active language', async () => {
    expect(blockedReplyText()).toBe('Not delivered: Meta blocked this reply')
    expect(templatePreviewText(auth)).toBe('WhatsApp’s own verification-code message')
    expect(previewTemplate(auth, { 1: '123456' })).toBe('WhatsApp will send its verification-code message with the code 123456.')
    await applyLocale('fr')
    expect(blockedReplyText()).toBe('Non remis : Meta a bloqué cette réponse')
    expect(templatePreviewText(auth)).toBe('Le message de code de vérification propre à WhatsApp')
    expect(previewTemplate(auth, { 1: '123456' })).toBe('WhatsApp enverra son message de code de vérification avec le code 123456.')
  })

  it('names WhatsApp languages: the code stays raw, French names come from Intl, odd codes fall back', async () => {
    expect(languageLabel('en_US')).toBe('English (US)')
    expect(languageLabel('es_ES')).toBe('Spanish (SPA)')
    expect(languageLabel('xx_unknown')).toBe('xx_unknown')
    await applyLocale('fr')
    expect(languageLabel('fr')).toBe('français')
    expect(languageLabel('es_AR').toLowerCase()).toContain('espagnol')
    // Not a valid region for Intl: Meta's own name stays
    expect(languageLabel('es_CRI')).toBe('Spanish (CRI)')
    expect(languageLabel('xx_unknown')).toBe('xx_unknown')
  })

  it('words the one-click steps in French and keeps Meta’s quoted buttons visible', async () => {
    expect(signupSteps('whatsapp', 'computer')[0]).toBe('Sign in to Facebook and choose your business.')
    expect(whatsAppNothingBack('phone')).toContain('tap "Continue to feature setup"')
    await applyLocale('fr')
    const steps = signupSteps('whatsapp', 'phone')
    expect(steps[0]).toBe('Connectez-vous à Facebook et choisissez votre entreprise.')
    expect(steps[1]).toContain('appuyez sur')
    expect(steps).toHaveLength(4)
    expect(whatsAppNothingBack('computer')).toContain('cliquez sur')
  })
})
