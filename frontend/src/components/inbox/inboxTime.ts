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

import { formatDate as formatLocaleDate } from '@/i18n/format'
import { i18n } from '@/i18n'

/** A wait longer than this is late: its chip and banner say so. */
export const WAITING_LATE_MINUTES = 8

const MINUTE = 60_000

/** Whole minutes from `from` to `now`, never negative. */
export function minutesSince(from: string | Date, now: Date = new Date()): number {
  const start = typeof from === 'string' ? new Date(from) : from
  if (Number.isNaN(start.getTime())) return 0
  return Math.max(0, Math.floor((now.getTime() - start.getTime()) / MINUTE))
}

/** "now", "6m", "3h", "2d", then a short date: the list's time column. */
export function elapsedLabel(from: string | Date, now: Date = new Date()): string {
  const minutes = minutesSince(from, now)
  const { t } = i18n.global
  if (minutes < 1) return t('inbox.time.now')
  if (minutes < 60) return t('inbox.time.minutesShort', { n: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('inbox.time.hoursShort', { n: hours })
  const days = Math.floor(hours / 24)
  if (days < 7) return t('inbox.time.daysShort', { n: days })
  const start = typeof from === 'string' ? new Date(from) : from
  return formatLocaleDate(start, { day: 'numeric', month: 'short' })
}

/** "6 minutes", "1 hour", "2 hours 5 minutes": the waiting banner's sentence. */
export function waitDuration(minutes: number): string {
  const { t } = i18n.global
  const mins = (n: number) => t('inbox.time.minutes', { n }, n)
  const hrs = (n: number) => t('inbox.time.hours', { n }, n)
  if (minutes < 60) return mins(Math.max(minutes, 1))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hrs(hours)} ${mins(rest)}` : hrs(hours)
}

/** "14:30", "14:30 tomorrow", "14:30 on Mon 15 Dec": when a pause ends. */
export function pausedUntilLabel(until: Date, now: Date = new Date()): string {
  const time = formatLocaleDate(until, { hour: 'numeric', minute: '2-digit' })
  if (until.toDateString() === now.toDateString()) return time
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const { t } = i18n.global
  if (until.toDateString() === tomorrow.toDateString()) return t('inbox.time.tomorrowAt', { time })
  return t('inbox.time.onDate', { time, date: formatLocaleDate(until, { weekday: 'short', day: 'numeric', month: 'short' }) })
}
