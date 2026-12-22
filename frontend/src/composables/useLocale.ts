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

import type { Ref } from 'vue'
import { applyLocale, i18n, LOCALE_STORAGE_KEY } from '@/i18n'
import { normalizeLocale, toApiLanguage, type Locale } from '@/i18n/locale'
import { userService } from '@/services/user'
import type { User } from '@/types/user'

/** Set when a language is picked while signed out; the next sign-in saves it. */
export const LOCALE_PENDING_KEY = 'cm-locale-pending'

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // storage unavailable: nothing to persist
  }
}

async function saveLanguage(locale: Locale): Promise<boolean> {
  try {
    await userService.updateLanguage(toApiLanguage(locale))
    return true
  } catch (err) {
    console.error('[i18n] failed to save language preference', err)
    return false
  }
}

/** Reconciles the UI language with a freshly loaded user. Never throws. */
export async function syncLocaleFromUser(user: User): Promise<void> {
  const fromUser = normalizeLocale(user.language)
  if (fromUser) {
    try {
      await applyLocale(fromUser, { remember: true })
    } catch (err) {
      console.error('[i18n] failed to apply the user language, keeping the current one', err)
    }
    writeStorage(LOCALE_PENDING_KEY, null)
    return
  }
  // No saved language: only an explicit choice made while signed out is saved.
  // A cached or browser-guessed locale alone may belong to someone else.
  if (readStorage(LOCALE_PENDING_KEY)) {
    const cached = normalizeLocale(readStorage(LOCALE_STORAGE_KEY))
    if (!cached) {
      writeStorage(LOCALE_PENDING_KEY, null)
    } else if (await saveLanguage(cached)) {
      writeStorage(LOCALE_PENDING_KEY, null)
    }
  }
}

export function useLocale(): { locale: Ref<Locale>; choose: (locale: Locale) => Promise<void> } {
  const choose = async (locale: Locale) => {
    try {
      await applyLocale(locale, { remember: true })
    } catch (err) {
      console.error('[i18n] failed to load locale, staying on the current language', err)
      return
    }
    if (userService.isAuthenticated()) {
      await saveLanguage(locale)
    } else {
      writeStorage(LOCALE_PENDING_KEY, '1')
    }
  }
  return { locale: i18n.global.locale as Ref<Locale>, choose }
}
