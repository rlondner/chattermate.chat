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

import type { PushOffReason } from '@/composables/usePushStatus'
import type { BrowserKind } from '@/utils/browserKind'
import { i18n } from '@/i18n'
import { unblockGuide } from './unblockSteps'

export interface PushOffCopy {
  /** Panel line and banner heading */
  title: string
  /** Panel line body */
  body: string
  /** Landing banner body, where it differs from the panel's */
  bannerBody?: string
  /** One-line version for the inbox strip */
  short: string
  /** Button label; none where there is nothing to tap */
  action?: string
  icon: string
}

const ICONS: Record<PushOffReason, string> = {
  off: 'fa-solid fa-bell-slash',
  blocked: 'fa-solid fa-bell-slash',
  install: 'fa-solid fa-mobile-screen',
  failed: 'fa-solid fa-triangle-exclamation',
}

/** The copy for this reason, in the active language, with steps that match this browser's settings. */
export function pushOffCopyFor(reason: PushOffReason, browser: BrowserKind): PushOffCopy {
  const { t, te } = i18n.global
  const key = (field: string) => `notifications.pushOff.${reason}.${field}`
  const copy: PushOffCopy = {
    title: t(key('title')),
    // Blocked has no fixed body: it is the steps for this browser
    body: reason === 'blocked' ? unblockGuide(browser).summary : t(key('body')),
    short: t(key('short')),
    icon: ICONS[reason],
  }
  if (te(key('bannerBody'))) copy.bannerBody = t(key('bannerBody'))
  if (te(key('action'))) copy.action = t(key('action'))
  // Brave turns off the Google push service FCM relies on, so registration fails
  if (reason === 'failed' && browser === 'brave') {
    copy.body = t('notifications.pushOff.failed.brave')
    copy.bannerBody = copy.body
  }
  return copy
}
