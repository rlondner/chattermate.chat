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

import type { BrowserKind } from '@/utils/browserKind'
import { i18n } from '@/i18n'

/** One drawn picture of a browser screen, with the thing to tap ringed. */
export type StepPicture =
  /** Toolbar with the site icon left of the address ringed */
  | { kind: 'site-icon'; icon: string; mobile?: boolean }
  /** The site popover, with its notifications control ringed */
  | { kind: 'site-setting'; control: 'toggle' | 'select' | 'clear'; icon?: string; mobile?: boolean }
  /** Toolbar with the reload button ringed */
  | { kind: 'reload'; icon?: string; mobile?: boolean }
  /** macOS menu bar: Safari > Settings… */
  | { kind: 'safari-menu' }
  /** Safari Settings > Websites > Notifications, this site set to Allow */
  | { kind: 'safari-websites' }
  /** iPhone Settings, the ChatterMate row, then the Allow Notifications switch */
  | { kind: 'ios-settings'; screen: 'apps' | 'toggle' }

export interface UnblockStep {
  text: string
  picture: StepPicture
}

export interface UnblockGuide {
  /** Shown as "In <browser>" above the steps */
  browser: string
  /** One sentence for the banner and drawer */
  summary: string
  steps: UnblockStep[]
}

/** What a step or summary says, as message keys; resolved when the guide is read so a language switch is followed. */
interface GuideDef {
  /** Browser name key, or a literal brand name when `brand` is set */
  browser: string
  brand?: boolean
  summary: string
  steps: Array<{ text: string; picture: StepPicture }>
}

const chromium = (browser: string, icon: string, control: 'toggle' | 'select'): GuideDef => ({
  browser,
  brand: true,
  summary: 'notifications.unblock.chromium.summary',
  steps: [
    { text: 'notifications.unblock.chromium.icon', picture: { kind: 'site-icon', icon } },
    {
      text: control === 'toggle' ? 'notifications.unblock.chromium.toggle' : 'notifications.unblock.chromium.select',
      picture: { kind: 'site-setting', control, icon },
    },
    { text: 'notifications.unblock.reloadIfNeeded', picture: { kind: 'reload', icon } },
  ],
})

const GUIDE_DEFS: Record<BrowserKind, GuideDef> = {
  chrome: chromium('Chrome', 'fa-solid fa-sliders', 'toggle'),
  brave: chromium('Brave', 'fa-solid fa-sliders', 'toggle'),
  edge: chromium('Edge', 'fa-solid fa-lock', 'select'),
  firefox: {
    browser: 'Firefox',
    brand: true,
    summary: 'notifications.unblock.firefox.summary',
    steps: [
      { text: 'notifications.unblock.firefox.bell', picture: { kind: 'site-icon', icon: 'fa-solid fa-bell-slash' } },
      { text: 'notifications.unblock.firefox.clear', picture: { kind: 'site-setting', control: 'clear', icon: 'fa-solid fa-bell-slash' } },
      { text: 'notifications.unblock.firefox.reload', picture: { kind: 'reload', icon: 'fa-solid fa-bell-slash' } },
    ],
  },
  safari: {
    browser: 'Safari',
    brand: true,
    summary: 'notifications.unblock.safari.summary',
    steps: [
      { text: 'notifications.unblock.safari.menu', picture: { kind: 'safari-menu' } },
      { text: 'notifications.unblock.safari.websites', picture: { kind: 'safari-websites' } },
      { text: 'notifications.unblock.reloadPage', picture: { kind: 'reload' } },
    ],
  },
  android: {
    browser: 'Chrome',
    brand: true,
    summary: 'notifications.unblock.android.summary',
    steps: [
      { text: 'notifications.unblock.android.icon', picture: { kind: 'site-icon', icon: 'fa-solid fa-sliders', mobile: true } },
      { text: 'notifications.unblock.android.permissions', picture: { kind: 'site-setting', control: 'toggle', icon: 'fa-solid fa-sliders', mobile: true } },
      { text: 'notifications.unblock.reloadIfNeeded', picture: { kind: 'reload', icon: 'fa-solid fa-sliders', mobile: true } },
    ],
  },
  'ios-app': {
    browser: 'notifications.unblock.ios.browser',
    summary: 'notifications.unblock.ios.summary',
    steps: [
      { text: 'notifications.unblock.ios.apps', picture: { kind: 'ios-settings', screen: 'apps' } },
      { text: 'notifications.unblock.ios.allow', picture: { kind: 'ios-settings', screen: 'toggle' } },
    ],
  },
  other: {
    browser: 'notifications.unblock.other.browser',
    summary: 'notifications.unblock.other.summary',
    steps: [
      { text: 'notifications.unblock.other.settings', picture: { kind: 'site-icon', icon: 'fa-solid fa-lock' } },
      { text: 'notifications.unblock.other.allow', picture: { kind: 'site-setting', control: 'select' } },
      { text: 'notifications.unblock.reloadPage', picture: { kind: 'reload' } },
    ],
  },
}

/** The guide for a browser, in the active language; read at call time, never cached. */
export function unblockGuide(browser: BrowserKind): UnblockGuide {
  const { t } = i18n.global
  const def = GUIDE_DEFS[browser]
  return {
    browser: def.brand ? def.browser : t(def.browser),
    summary: t(def.summary),
    steps: def.steps.map((step) => ({ text: t(step.text), picture: step.picture })),
  }
}
