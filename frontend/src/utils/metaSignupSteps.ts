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
 * What to tap in Meta's window, for the steps shown while a one-click connect
 * runs (the dashboard's dialog and the Shopify app). Meta's last WhatsApp
 * page ("Your account is connected") sends its window back to ChatterMate
 * only through "Continue to feature setup", which also opens WhatsApp Manager
 * in a tab of its own. Back closes a phone's tab with nothing sent back.
 */

import type { SignupChannel, SignupVariant } from '@/utils/metaSdk'
import { i18n } from '@/i18n'

/** Text resolved when the steps are asked for, so they follow the active language. */
const t = (key: string, named?: Record<string, unknown>): string => i18n.global.t(key, named ?? {})

/** The step ChatterMate takes itself, once Meta's window is done: the last one. */
export const finishStep = (steps: string[]): number => steps.length - 1

/** Where Meta's window runs: a phone's tab, Meta's SDK window, or our own window on a computer. */
export type SignupWindow = 'phone' | 'sdk' | 'computer'

/** The button on Meta's last WhatsApp page that hands our own window's login back
 *  (Meta's own English name; the steps show it in the active language, as Facebook
 *  shows it to someone using that language). */
export const WHATSAPP_LAST_BUTTON = 'Continue to feature setup'

/** The step's words for Meta's window, worded for where it runs. */
const last = (channel: SignupChannel, where: SignupWindow): string => {
  if (channel === 'whatsapp') {
    const named = {
      page: t('integrations.signup.meta.accountConnected'),
      button: t('integrations.signup.meta.lastButton'),
    }
    // The SDK has the code already; our own window only hands it over by going on
    if (where === 'phone') return t('integrations.signup.steps.whatsapp.lastPhone', named)
    if (where === 'sdk') return t('integrations.signup.steps.whatsapp.lastSdk', named)
    return t('integrations.signup.steps.whatsapp.lastComputer', named)
  }
  if (where === 'phone') return t(`integrations.signup.steps.${channel}.lastPhone`)
  return t(`integrations.signup.steps.${channel}.lastWindow`)
}

/** ChatterMate's own step, after Meta's window: in ours, WhatsApp's last button takes the person to WhatsApp Manager. */
const ours = (channel: SignupChannel, where: SignupWindow): string =>
  channel === 'whatsapp' && where !== 'sdk'
    ? t('integrations.signup.steps.fromManager')
    : t('integrations.signup.steps.finishes')

/** What to say when our own WhatsApp window closed with nothing sent back (Back on its last page, often). */
export const whatsAppNothingBack = (where: SignupWindow): string =>
  t(where === 'phone' ? 'integrations.signup.steps.nothingBackTap' : 'integrations.signup.steps.nothingBackClick',
    { button: t('integrations.signup.meta.lastButton') })

/** Where a WhatsApp signup runs on this device (as useMetaSignup and the Shopify app choose). */
export const whatsAppSignupWindow = (touch: boolean, sdkLoaded: boolean): SignupWindow =>
  touch ? 'phone' : sdkLoaded ? 'sdk' : 'computer'

/** The steps, worded for where Meta's window runs (tap on a phone):
 *  the channel's (or a variant's own) up to Meta's last page, that page, then ChatterMate's. */
export function signupSteps(channel: SignupChannel, where: SignupWindow, variant?: SignupVariant | null): string[] {
  const tap = where === 'phone' ? 'Tap' : 'Click'
  const key = (n: number) => `integrations.signup.steps.${channel}.first${n}${n === 2 ? tap : ''}`
  const button = t(channel === 'whatsapp'
    ? 'integrations.signup.meta.continueOrNext'
    : 'integrations.signup.meta.continue')
  const first = [t(key(1)), t(key(2), { button })]
  const before = variant?.steps?.(where === 'phone') ?? first
  return [...before, last(channel, where), ours(channel, where)]
}
