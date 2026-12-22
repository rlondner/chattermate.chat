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

import { describe, it, expect, afterEach } from 'vitest'
import { applyLocale } from '@/i18n'
import { statusMeta, priorityMeta, aiStateMeta, formatSlaCountdown, enumLabel } from './ticketMeta'
import type { TicketStatus } from '@/types/ticket'

describe('ticket display labels', () => {
  afterEach(() => applyLocale('en'))

  it('translates known values and keeps unknown ones as-is', async () => {
    expect(statusMeta('in_progress').label).toBe('In progress')
    await applyLocale('fr')
    expect(statusMeta('in_progress').label).toBe('En cours')
    expect(priorityMeta('urgent').label).toBe('Urgente')
    expect(aiStateMeta('awaiting').label).toBe("En attente d'un humain")
    // never blank, never a raw message key
    expect(statusMeta('brand_new_status' as TicketStatus).label).toBe('brand_new_status')
    expect(enumLabel('priority', 'constructor')).toBe('constructor')
    expect(enumLabel('status', null)).toBe('')
  })

  it('formats SLA countdowns in the active language', async () => {
    const inTwoHours = new Date(Date.now() + 2 * 3600_000 + 5 * 60_000 + 30_000).toISOString()
    expect(formatSlaCountdown(inTwoHours).label).toBe('2h 5m')
    await applyLocale('fr')
    expect(formatSlaCountdown(inTwoHours).label).toBe('2 h 5 min')
    expect(formatSlaCountdown(new Date(Date.now() - 1000).toISOString()).label).toBe('Dépassé')
  })
})
