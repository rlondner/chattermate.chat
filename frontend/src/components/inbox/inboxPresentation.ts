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

import type { CustomerInfo, TransferReason } from '@/types/chat'
import { chatHandler, type HandlerCandidate } from '@/utils/chatState'
import { WAITING_LATE_MINUTES, elapsedLabel, minutesSince } from './inboxTime'
import { formatDate as formatLocaleDate } from '@/i18n/format'
import { i18n } from '@/i18n'

/** Who the conversation is with, by the best thing we know about them. */
export function customerName(customer?: Partial<CustomerInfo> | null): string {
  return customer?.full_name || customer?.email || customer?.phone || i18n.global.t('inbox.visitor')
}

/** A details panel row (DetailsFacts) */
export interface DetailsFact {
  label: string
  value: string
  /** waiting | ai | a sentiment: colours the value */
  tone?: string
}

export type RowChipKind = 'ai' | 'person' | 'waiting' | 'closed' | 'negative' | 'snoozed' | 'paused' | 'imported'

export interface RowChip {
  kind: RowChipKind
  text: string
  /** A wait past WAITING_LATE_MINUTES */
  late?: boolean
}

export interface RowCandidate extends HandlerCandidate {
  agent?: { name?: string; display_name?: string | null; ai_replies_enabled?: boolean } | null
  handed_over_at?: string | null
  updated_at?: string
  sentiment_label?: string | null
  imported_at?: string | null
  snoozed_until?: string | null
}

/**
 * The chips under a conversation: who has it (the AI, a person, nobody yet)
 * and whether the customer is unhappy. Red is never used: a wait is amber, a
 * bad mood is neutral with a face.
 */
export function rowChips(conv: RowCandidate, currentUserId: string | null, now: Date = new Date()): RowChip[] {
  const { t } = i18n.global
  const handler = chatHandler(conv, currentUserId, now)
  const chips: RowChip[] = []
  if (handler.kind === 'ai') {
    chips.push({ kind: 'ai', text: t('inbox.chips.ai', { name: conv.agent?.display_name || conv.agent?.name || t('inbox.chips.agentFallback') }) })
  } else if (handler.kind === 'human') {
    chips.push({ kind: 'person', text: handler.label })
  } else if (handler.kind === 'waiting') {
    const since = conv.handed_over_at || conv.updated_at
    const minutes = since ? minutesSince(since, now) : 0
    const late = minutes >= WAITING_LATE_MINUTES
    const waited = since ? elapsedLabel(since, now) : ''
    chips.push({ kind: 'waiting', late, text: [waited ? t('inbox.chips.waitingFor', { time: waited }) : t('inbox.chips.waiting'), late ? t('inbox.chips.late') : ''].filter(Boolean).join(' · ') })
  } else if (handler.kind === 'paused') {
    chips.push({ kind: 'paused', text: handler.label })
  } else {
    chips.push({ kind: 'closed', text: t('inbox.chips.closed') })
  }
  if (conv.imported_at) chips.push({ kind: 'imported', text: t('inbox.chips.imported') })
  if (conv.sentiment_label === 'negative') chips.push({ kind: 'negative', text: t('inbox.chips.negative') })
  if (conv.snoozed_until && new Date(conv.snoozed_until) > now) {
    const until = new Date(conv.snoozed_until)
    const sameDay = until.toDateString() === now.toDateString()
    const when = formatLocaleDate(until, sameDay
      ? { hour: '2-digit', minute: '2-digit' }
      : { weekday: 'short', hour: '2-digit', minute: '2-digit' })
    chips.push({ kind: 'snoozed', text: t('inbox.chips.snoozed', { when }) })
  }
  return chips
}

const AVATAR_TONES = ['var(--teal-bg)', 'var(--purple-bg)', 'var(--coral-bg)', 'var(--o12)']

/** A steady avatar tint per conversation, from its id. */
export function avatarTone(seed: string): string {
  let hash = 0
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_TONES[hash % AVATAR_TONES.length]
}

const TRANSFER_REASONS: Record<TransferReason, string> = {
  UNABLE_TO_ANSWER: 'inbox.transferReason.unableToAnswer',
  NEED_MORE_INFO: 'inbox.transferReason.needMoreInfo',
  KNOWLEDGE_GAP: 'inbox.transferReason.knowledgeGap',
  NEED_TO_CALL: 'inbox.transferReason.needToCall',
  NEED_TO_EMAIL: 'inbox.transferReason.needToEmail',
  NEED_TO_MEET: 'inbox.transferReason.needToMeet',
  FRUSTRATED: 'inbox.transferReason.frustrated',
  REPEAT_INSTRUCTIONS: 'inbox.transferReason.repeatInstructions',
  DIRECT_REQUEST: 'inbox.transferReason.directRequest',
  HIGH_PRIORITY_ISSUE: 'inbox.transferReason.highPriority',
  COMPLIANCE_ISSUE: 'inbox.transferReason.compliance',
}

/** Why it was handed over, in words; an unknown reason is shown as stored. */
export function transferReasonLabel(reason?: string | null): string | null {
  if (!reason) return null
  const key = TRANSFER_REASONS[reason as TransferReason]
  return key ? i18n.global.t(key) : reason
}
