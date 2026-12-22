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

/** Set when a pick is not yet saved: '1' if signed out, else the signed-in user's id. */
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

/**
 * Reconciles the UI language with a freshly loaded user. Never throws.
 *
 * The pending flag is either '1' (a choice made while signed out) or a user id
 * (a choice whose save failed while that user was signed in).
 *
 * The flag is only meaningful while `cm-locale` still holds that pick. Anything
 * that overwrites `cm-locale` on behalf of someone else (another user's sign-in
 * or save) therefore clears a flag that is not theirs: otherwise the first user
 * signing in again would adopt, and save, the other user's language.
 */
export async function syncLocaleFromUser(user: User): Promise<void> {
  let pending = readStorage(LOCALE_PENDING_KEY)

  if (pending !== null && pending === user.id) {
    // This user's own pick failed to save: it wins over the stored language.
    const cached = normalizeLocale(readStorage(LOCALE_STORAGE_KEY))
    if (cached) {
      try {
        await applyLocale(cached, { remember: true })
      } catch (err) {
        console.error('[i18n] failed to apply the pending language, keeping the current one', err)
      }
      if (await saveLanguage(cached)) writeStorage(LOCALE_PENDING_KEY, null)
      return
    }
    // The pick is gone (cleared or invalid cm-locale): nothing to retry, so the
    // flag is dropped and the saved language applies like for any other sign-in.
    writeStorage(LOCALE_PENDING_KEY, null)
    pending = null
  }

  const fromUser = normalizeLocale(user.language)
  if (fromUser) {
    try {
      await applyLocale(fromUser, { remember: true })
    } catch (err) {
      console.error('[i18n] failed to apply the user language, keeping the current one', err)
    }
    // applyLocale overwrote `cm-locale`, so a flag for an unsaved pick (the
    // signed-out '1', or another user's id) no longer points at that pick.
    if (pending !== null) writeStorage(LOCALE_PENDING_KEY, null)
    return
  }
  // No saved language: only an explicit choice made while signed out is saved.
  // A cached or browser-guessed locale alone may belong to someone else.
  if (pending === '1') {
    const cached = normalizeLocale(readStorage(LOCALE_STORAGE_KEY))
    if (!cached) {
      writeStorage(LOCALE_PENDING_KEY, null)
    } else if (await saveLanguage(cached)) {
      writeStorage(LOCALE_PENDING_KEY, null)
    }
  }
}

let chooseSeq = 0

export function useLocale(): { locale: Ref<Locale>; choose: (locale: Locale) => Promise<void> } {
  const choose = async (locale: Locale) => {
    // Last call wins: a pick superseded while its locale loaded neither applies nor saves.
    const seq = ++chooseSeq
    try {
      await applyLocale(locale, { remember: true })
    } catch (err) {
      // Deliberate: if the locale cannot be loaded (e.g. the French chunk
      // fails), nothing was applied, so nothing is saved and no pending flag
      // is set. The user stays on the current language and may simply retry.
      console.error('[i18n] failed to load locale, staying on the current language', err)
      return
    }
    if (seq !== chooseSeq) return
    if (userService.isAuthenticated()) {
      // A failed save is remembered for this user so the next sync retries it
      // instead of reverting to the stale stored language.
      if (await saveLanguage(locale)) {
        // Saved, and `cm-locale` now holds this user's pick: a leftover flag
        // (another user's failed save) would make them adopt it next time.
        writeStorage(LOCALE_PENDING_KEY, null)
      } else {
        writeStorage(LOCALE_PENDING_KEY, userService.getCurrentUser()?.id ?? '1')
      }
    } else {
      writeStorage(LOCALE_PENDING_KEY, '1')
    }
  }
  return { locale: i18n.global.locale as Ref<Locale>, choose }
}
