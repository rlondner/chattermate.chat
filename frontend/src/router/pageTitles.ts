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

import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { formatBadgeCount } from '@/utils/badgeCount'
import { i18n } from '@/i18n'

export const APP_NAME = 'ChatterMate'

/**
 * The message key of every dashboard page's name, keyed by its route path pattern.
 * Keys, not text: the name is resolved when asked for (see `pageTitle`), so a
 * language switch applies without a reload.
 *
 * One source for the sidebar label, the header breadcrumb and the browser tab
 * title, so the three cannot disagree. A path missing here (login, setup, the
 * Shopify views) gets the plain app name in the tab and no breadcrumb.
 */
export const PAGE_TITLES = {
  '/ai-agents': 'nav.pages.aiAgents',
  '/human-agents': 'nav.pages.humanAgents',
  '/conversations': 'nav.pages.inbox',
  '/tickets': 'nav.pages.tickets',
  '/tickets/:id': 'nav.pages.ticket',
  '/people': 'nav.pages.people',
  '/knowledge': 'nav.pages.knowledge',
  '/faq': 'nav.pages.helpCenter',
  '/analytics': 'nav.pages.analytics',
  '/settings/organization': 'nav.pages.organization',
  '/settings/subscription': 'nav.pages.subscription',
  '/settings/subscription/setup/:planId': 'nav.pages.subscription',
  '/settings/ticketing': 'nav.pages.ticketing',
  '/settings/saved-replies': 'nav.pages.savedReplies',
  '/settings/integrations': 'nav.pages.integrations',
  '/settings/app-integrations': 'nav.pages.appIntegrations',
  '/settings/widget-apps': 'nav.pages.widgetApps',
  '/settings/ai-config': 'nav.pages.aiConfig',
  '/settings/user': 'nav.pages.userSettings',
  '/settings/access-tokens': 'nav.pages.accessTokens',
} as const satisfies Readonly<Record<string, string>>

/** A route path pattern that has a page title. */
export type PagePath = keyof typeof PAGE_TITLES

type PageTitleKey = (typeof PAGE_TITLES)[PagePath]

const TITLE_KEY_BY_PATH: Readonly<Record<string, PageTitleKey>> = PAGE_TITLES

// Resolved at call time against the current locale; reading the locale inside a
// computed or watchEffect makes that effect re-run when the language changes.
const translate = (key: PageTitleKey): string => i18n.global.t(key)

/** A titled page's name in the current language. Typed, so a nav link to an untitled page fails the build. */
export const pageTitle = (path: PagePath): string => translate(PAGE_TITLES[path])

/** The current page's name, from the deepest matched route record. */
export function routePageTitle(route: Pick<RouteLocationNormalizedLoaded, 'matched'>): string | undefined {
  const record = route.matched[route.matched.length - 1]
  const key = record ? TITLE_KEY_BY_PATH[record.path] : undefined
  return key ? translate(key) : undefined
}

/**
 * The browser tab title: "Analytics · ChatterMate", "(3) Inbox · ChatterMate"
 * when there is something waiting, or just the app name off the dashboard.
 */
export function documentTitle(page?: string, count?: number | null): string {
  if (!page) return APP_NAME
  const prefix = count ? `(${formatBadgeCount(count)}) ` : ''
  return `${prefix}${page} · ${APP_NAME}`
}
