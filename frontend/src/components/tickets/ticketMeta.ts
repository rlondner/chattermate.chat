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

Shared display metadata for ticket statuses / priorities / AI states.
Colors come from the design tokens so both themes work.
*/

import { i18n } from '@/i18n'
import type { HypothesisStatus, TicketAiState, TicketPriority, TicketStatus } from '@/types/ticket'

export interface ChipMeta {
  label: string
  color: string
}

type ColorMeta = { color: string }

/**
 * Display label for a stored enum value (`tickets.status.open`). The stored value
 * is never changed; an unknown value falls back to itself, never a raw key.
 * Resolved at call time so a computed that calls it follows the active language.
 */
export function enumLabel(group: string, value: string | null | undefined): string {
  if (!value) return ''
  const key = `tickets.${group}.${value}`
  return i18n.global.te(key) ? i18n.global.t(key) : value
}

export const STATUS_META: Record<TicketStatus, ColorMeta> = {
  open: { color: 'var(--c-info)' },
  triaging: { color: 'var(--c-info)' },
  investigating: { color: 'var(--c-info)' },
  awaiting_approval: { color: 'var(--c-warn)' },
  in_progress: { color: 'var(--c-teal)' },
  resolved_pending_confirmation: { color: 'var(--c-positive)' },
  resolved: { color: 'var(--c-positive)' },
  closed: { color: 'var(--c-neutral)' },
  reopened: { color: 'var(--c-coral)' },
}

export const PRIORITY_META: Record<TicketPriority, ColorMeta> = {
  urgent: { color: 'var(--c-danger)' },
  high: { color: 'var(--c-coral)' },
  medium: { color: 'var(--c-warn)' },
  low: { color: 'var(--c-neutral)' },
}

export const AI_STATE_META: Record<TicketAiState, ColorMeta & { pulse: boolean }> = {
  investigating: { color: 'var(--c-info)', pulse: true },
  awaiting: { color: 'var(--c-warn)', pulse: false },
  human: { color: 'var(--c-neutral)', pulse: false },
  resolved: { color: 'var(--c-positive)', pulse: false },
}

// Human-selectable statuses for the detail dropdown, in lifecycle order.
// Triaging/investigating are AI-driven and not directly selectable.
export const SELECTABLE_STATUSES: TicketStatus[] = [
  'open',
  'in_progress',
  'awaiting_approval',
  'resolved_pending_confirmation',
  'resolved',
  'closed',
  'reopened',
]

export const PRIORITIES: TicketPriority[] = ['urgent', 'high', 'medium', 'low']

export function statusMeta(status: TicketStatus): ChipMeta {
  return { label: enumLabel('status', status), color: STATUS_META[status]?.color || 'var(--c-neutral)' }
}

export function priorityMeta(priority: TicketPriority): ChipMeta {
  return { label: enumLabel('priority', priority), color: PRIORITY_META[priority]?.color || 'var(--c-neutral)' }
}

export function aiStateMeta(state?: TicketAiState | null): ChipMeta & { pulse: boolean } {
  const key: TicketAiState = (state && AI_STATE_META[state] ? state : 'human')
  return { label: enumLabel('aiState', key), ...AI_STATE_META[key] }
}

export const HYPOTHESIS_STATUS_META: Record<HypothesisStatus, ColorMeta> = {
  pending: { color: 'var(--c-neutral)' },
  testing: { color: 'var(--c-info)' },
  validated: { color: 'var(--c-positive)' },
  invalidated: { color: 'var(--c-danger)' },
  inconclusive: { color: 'var(--c-warn)' },
}

export function hypothesisMeta(status: HypothesisStatus): ChipMeta {
  return { label: enumLabel('hypothesisStatus', status), color: HYPOTHESIS_STATUS_META[status]?.color || 'var(--c-neutral)' }
}

export function ticketInitials(name?: string | null): string {
  if (!name) return i18n.global.t('tickets.actors.aiTag')
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export function formatSlaCountdown(slaDueAt?: string | null, resolvedAt?: string | null): ChipMeta {
  if (resolvedAt || !slaDueAt) return { label: '—', color: 'var(--faint)' }
  const remainingMs = new Date(slaDueAt).getTime() - Date.now()
  const { t } = i18n.global
  if (remainingMs <= 0) return { label: t('tickets.sla.breached'), color: 'var(--c-danger)' }
  const minutes = Math.floor(remainingMs / 60000)
  const label =
    minutes >= 60 * 24
      ? t('tickets.sla.daysHours', { d: Math.floor(minutes / (60 * 24)), h: Math.floor((minutes % (60 * 24)) / 60) })
      : minutes >= 60
        ? t('tickets.sla.hoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 })
        : t('tickets.sla.minutes', { m: minutes })
  const color =
    minutes < 10 ? 'var(--c-danger)' : minutes < 30 ? 'var(--c-warn)' : 'var(--muted2)'
  return { label, color }
}
