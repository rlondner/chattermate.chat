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

import channelsService, { type ChannelAccount } from '@/services/channels'
import { i18n } from '@/i18n'
import { EMAIL_INBOX, noAgentText, WHATSAPP_NUMBER, type AccountNoun } from './channelAccounts'
import { isTestNumberProblem } from './sendProblem'

// Resolved on access, never at module load: the lists are read from computeds
// and templates, which must follow the active language.
const t = (key: string): string => i18n.global.t(key)

const testNumberText = () => t('integrations.accounts.testNumber')

/** Channels a workspace connects several accounts of, each listed in its own dialog */
export type AccountListChannel = 'whatsapp' | 'email'

export const ACCOUNT_LIST_CHANNELS: readonly AccountListChannel[] = ['whatsapp', 'email']

export const isAccountListChannel = (channel: string): channel is AccountListChannel =>
  (ACCOUNT_LIST_CHANNELS as readonly string[]).includes(channel)

export interface AccountList {
  title: string
  intro: string
  noun: AccountNoun
  addLabel: string
  /** data-testid of the list; each row is `${rowTestid}-${external_account_id}` */
  testid: string
  rowTestid: string
  /** Why the account can't answer yet, or null when it can */
  problem: (account: ChannelAccount) => string | null
  /** What else the row says of an account that answers */
  detail: (account: ChannelAccount) => string | null
  /** What is left to do elsewhere once it is disconnected */
  afterDisconnect: (account: ChannelAccount) => string | null
  /** The row's button, naming the fix its problem needs */
  actionLabel: (account: ChannelAccount) => string
  disconnect: (accountId: string) => Promise<void>
}

export const ACCOUNT_LISTS: Record<AccountListChannel, AccountList> = {
  whatsapp: {
    get title() { return t('integrations.accounts.whatsapp.title') },
    get intro() { return t('integrations.accounts.whatsapp.intro') },
    noun: WHATSAPP_NUMBER,
    get addLabel() { return t('integrations.accounts.whatsapp.add') },
    testid: 'whatsapp-numbers',
    rowTestid: 'whatsapp-number',
    problem: account => {
      if (account.needs_reconnect) return t('integrations.accounts.whatsapp.expired')
      if (isTestNumberProblem(account)) return testNumberText()
      if (account.send_problem) return t('integrations.accounts.whatsapp.blocked')
      if (account.number_status?.state === 'test') return testNumberText()
      if (!account.agent_id) return noAgentText()
      return null
    },
    actionLabel: account => {
      if (account.needs_reconnect) return t('integrations.common.reconnect')
      if (!account.send_problem && !account.agent_id) return t('integrations.common.assignAgent')
      return t('integrations.common.manage')
    },
    detail: account => account.phone_app ? t('integrations.accounts.whatsapp.phoneApp') : null,
    afterDisconnect: account => account.phone_app
      ? t('integrations.accounts.whatsapp.afterDisconnect')
      : null,
    disconnect: accountId => channelsService.disconnectMeta(accountId),
  },
  email: {
    get title() { return t('integrations.accounts.email.title') },
    get intro() { return t('integrations.accounts.email.intro') },
    noun: EMAIL_INBOX,
    get addLabel() { return t('integrations.accounts.email.add') },
    testid: 'email-inboxes',
    rowTestid: 'email-inbox',
    problem: account => {
      if (account.email?.state === 'waiting') {
        // Webhook inboxes are fed by a provider, not by forwarding
        return account.email.inbound_mode === 'webhook'
          ? t('integrations.accounts.email.waitingWebhook')
          : t('integrations.accounts.email.waitingForwarding')
      }
      if (!account.agent_id) return noAgentText()
      return null
    },
    actionLabel: account => {
      if (account.email?.state === 'waiting') return t('integrations.accounts.email.finishSetup')
      if (!account.agent_id) return t('integrations.common.assignAgent')
      return t('integrations.common.manage')
    },
    detail: () => null,
    afterDisconnect: () => null,
    disconnect: accountId => channelsService.disconnectEmail(accountId),
  },
}
