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

import type { ChannelAccount } from '@/services/channels'
import { i18n } from '@/i18n'
import { isTestNumberProblem } from './sendProblem'

// Every text below is resolved when a function is called (they run inside
// computeds), so it follows the active language and never freezes at load.
const t = (key: string, named?: Record<string, unknown>, plural?: number): string =>
  (plural === undefined
    ? i18n.global.t(key, named ?? {})
    : i18n.global.t(key, named ?? {}, plural))

const accountName = (a: ChannelAccount) => a.display_name || a.external_account_id

/** The integration-card warning for accounts that cannot send replies, or
 *  undefined when every account is healthy: ones whose platform stopped
 *  accepting their credentials, and numbers the platform won't let send. */
export const accountWarning = (accounts: ChannelAccount[]): string | undefined => {
  const expired = accounts.filter(a => a.needs_reconnect)
  const refused = accounts.filter(a => !a.needs_reconnect && a.send_problem)
  const blocked = refused.filter(a => !isTestNumberProblem(a))
  const testNumbers = refused.filter(isTestNumberProblem)
  const names = (list: ChannelAccount[]) => ({ names: list.map(accountName).join(', ') })
  const warnings = [
    expired.length ? t('integrations.accounts.warning.expired', names(expired)) : '',
    blocked.length ? t('integrations.accounts.warning.blocked', names(blocked)) : '',
    testNumbers.length ? t('integrations.accounts.warning.testNumbers', names(testNumbers)) : '',
  ].filter(Boolean)
  return warnings.length ? warnings.join(' ') : undefined
}

/** Copy shown wherever an account has no agent: inbound messages wait for the team, unanswered by the AI. */
export const noAgentText = (): string => t('integrations.noAgent.text')

/** Connected accounts no AI agent answers. */
export const accountsWithoutAgent = (accounts: ChannelAccount[]): ChannelAccount[] =>
  accounts.filter(a => !a.agent_id)

/** The card's warning for accounts no agent answers, naming them when the
 *  card holds several, or undefined when every account has one. */
export const noAgentWarning = (accounts: ChannelAccount[]): string | undefined => {
  const missing = accountsWithoutAgent(accounts)
  if (!missing.length) return undefined
  if (accounts.length === 1) return noAgentText()
  return t('integrations.accounts.noAgentOn', { names: missing.map(accountName).join(', ') })
}

/** The account a card's Manage opens: one that needs fixing first, so the
 *  card's warning leads to its fix (credentials, then sending, then a missing
 *  agent, then permissions to grant), else the first connected. */
export const accountToManage = (accounts: ChannelAccount[]): ChannelAccount | null =>
  accounts.find(a => a.needs_reconnect)
  ?? accounts.find(a => a.send_problem)
  ?? accounts.find(a => !a.agent_id)
  ?? accounts.find(a => a.permissions_outdated)
  ?? accounts[0]
  ?? null

/** The card's line of connected account names: all of them up to `shown`,
 *  else the first few and how many more ("Sales, Support and 5 more"). */
export const accountNamesSummary = (accounts: ChannelAccount[], shown = 2): string => {
  const names = accounts.map(a => a.display_name).filter(Boolean) as string[]
  if (names.length <= shown + 1) return names.join(', ')
  return t('integrations.accounts.namesSummary', {
    names: names.slice(0, shown).join(', '),
    count: names.length - shown,
  })
}

/** The capped channel's accounts, named in the plan's limit ("2 WhatsApp
 *  numbers", "1 email inbox"). Its wording lives in integrations.accounts.limit.<key>. */
export interface AccountNoun {
  key: 'whatsapp' | 'email'
}

export const WHATSAPP_NUMBER: AccountNoun = { key: 'whatsapp' }
export const EMAIL_INBOX: AccountNoun = { key: 'email' }

export interface AccountLimitState {
  /** "1 of 2 numbers on your plan", or "2 numbers connected" with no limit */
  usage: string
  /** Connected as many as the plan allows */
  atLimit: boolean
  /** "Your plan includes 2 WhatsApp numbers." (only meaningful at a limit) */
  limitText: string
}

/** How a channel's connected count reads against the plan's limit (null = none). */
export const accountLimitState = (
  connected: number, limit: number | null, noun: AccountNoun,
): AccountLimitState => {
  const base = `integrations.accounts.limit.${noun.key}`
  if (limit === null) {
    return { usage: t(`${base}.connected`, { count: connected }, connected), atLimit: false, limitText: '' }
  }
  // Past the limit after a downgrade: every account keeps working, none can be added
  const usage = connected > limit
    ? t(`${base}.overLimit`, { count: connected, limit }, connected)
    : t(`${base}.ofLimit`, { connected, limit }, limit)
  return {
    usage,
    atLimit: connected >= limit,
    limitText: t(`${base}.included`, { limit }, limit),
  }
}
