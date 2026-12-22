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

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  authed: { value: true },
}))

vi.mock('@/services/api', () => ({ default: { patch: mocks.patch } }))
vi.mock('@/services/sessionClock', () => ({ forgetAccessToken: vi.fn() }))
vi.mock('@/utils/sessionEvents', () => ({ notifySignedOut: vi.fn() }))

import { userService } from '@/services/user'
import { applyLocale, i18n } from '@/i18n'
import { useLocale, syncLocaleFromUser, LOCALE_PENDING_KEY } from '@/composables/useLocale'
import type { User } from '@/types/user'

const user = (language: 'EN' | 'FR' | null) => ({ id: 'u1', language }) as unknown as User

describe('locale persistence', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()
    userService.clearCurrentUser()
    mocks.patch.mockResolvedValue({ data: {} })
    await applyLocale('en')
  })
  afterEach(() => vi.restoreAllMocks())

  describe('choose', () => {
    it('signed in: applies, remembers and PATCHes the language once', async () => {
      userService.setCurrentUser(user(null))
      await useLocale().choose('fr')

      expect(i18n.global.locale.value).toBe('fr')
      expect(localStorage.getItem('cm-locale')).toBe('fr')
      expect(mocks.patch).toHaveBeenCalledTimes(1)
      expect(mocks.patch).toHaveBeenCalledWith('/users/me', { language: 'FR' })
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
    })

    it('rapid switches: the last pick wins in the UI and in the single PATCH', async () => {
      userService.setCurrentUser(user(null))
      const { choose } = useLocale()
      const first = choose('fr')
      const second = choose('en')
      await Promise.all([first, second])

      expect(i18n.global.locale.value).toBe('en')
      expect(localStorage.getItem('cm-locale')).toBe('en')
      expect(mocks.patch).toHaveBeenCalledTimes(1)
      expect(mocks.patch).toHaveBeenCalledWith('/users/me', { language: 'EN' })
    })

    it('signed out: no request, sets the pending flag', async () => {
      await useLocale().choose('fr')

      expect(mocks.patch).not.toHaveBeenCalled()
      expect(localStorage.getItem('cm-locale')).toBe('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBe('1')
    })

    it('a rejected PATCH neither throws nor reverts the language', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      userService.setCurrentUser(user(null))
      mocks.patch.mockRejectedValue(new Error('boom'))

      await expect(useLocale().choose('fr')).resolves.toBeUndefined()
      expect(i18n.global.locale.value).toBe('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBe('u1')
      expect(localStorage.getItem('cm-locale')).toBe('fr')
    })

    it('a locale load failure returns early: no save, no pending flag, language unchanged', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const i18nMod = await import('@/i18n')
      vi.spyOn(i18nMod, 'applyLocale').mockRejectedValue(new Error('chunk'))
      userService.setCurrentUser(user(null))

      await expect(useLocale().choose('fr')).resolves.toBeUndefined()

      expect(mocks.patch).not.toHaveBeenCalled()
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
      expect(i18n.global.locale.value).toBe('en')
    })
  })

  describe('syncLocaleFromUser', () => {
    it('failed signed-in save, then reload as the same user: keeps the pick and retries the save', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      userService.setCurrentUser(user('EN'))
      mocks.patch.mockRejectedValueOnce(new Error('boom'))
      await useLocale().choose('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBe('u1')

      // reload: fresh app state, stored language is still the old one
      await applyLocale('en')
      localStorage.setItem('cm-locale', 'fr')
      await syncLocaleFromUser(user('EN'))

      expect(i18n.global.locale.value).toBe('fr')
      expect(mocks.patch).toHaveBeenLastCalledWith('/users/me', { language: 'FR' })
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
    })

    it('keeps this user\'s flag when the retry fails again', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      localStorage.setItem('cm-locale', 'fr')
      localStorage.setItem(LOCALE_PENDING_KEY, 'u1')
      mocks.patch.mockRejectedValue(new Error('boom'))

      await syncLocaleFromUser(user('EN'))

      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBe('u1')
    })

    it('a stale flag holding another user id is ignored: own language, no PATCH', async () => {
      localStorage.setItem('cm-locale', 'fr')
      localStorage.setItem(LOCALE_PENDING_KEY, 'someone-else')

      await syncLocaleFromUser(user('EN'))

      expect(i18n.global.locale.value).toBe('en')
      expect(mocks.patch).not.toHaveBeenCalled()
      // cm-locale was overwritten with this user's language, so the other
      // user's flag no longer describes it and is dropped
      expect(localStorage.getItem('cm-locale')).toBe('en')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()

      await syncLocaleFromUser(user(null))
      expect(mocks.patch).not.toHaveBeenCalled()
    })

    it('keeps another user\'s flag while cm-locale is not overwritten (no saved language)', async () => {
      localStorage.setItem('cm-locale', 'fr')
      localStorage.setItem(LOCALE_PENDING_KEY, 'someone-else')

      await syncLocaleFromUser(user(null))

      expect(mocks.patch).not.toHaveBeenCalled()
      expect(localStorage.getItem('cm-locale')).toBe('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBe('someone-else')
    })

    it('u1 failed save, u2 saves a pick, u1 signs in again: u2\'s locale is never written to u1', async () => {
      const userOf = (id: string, language: 'EN' | 'FR' | null) => ({ id, language }) as unknown as User

      // u1 picks French while signed in; the save fails
      userService.setCurrentUser(userOf('u1', 'EN'))
      mocks.patch.mockRejectedValueOnce(new Error('offline'))
      vi.spyOn(console, 'error').mockImplementation(() => {})
      await useLocale().choose('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBe('u1')

      // u2 signs in on the same browser and saves English successfully
      userService.setCurrentUser(userOf('u2', 'FR'))
      await syncLocaleFromUser(userOf('u2', 'FR'))
      await useLocale().choose('en')
      expect(mocks.patch).toHaveBeenLastCalledWith('/users/me', { language: 'EN' })
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()

      // u1 signs in again: their stored language applies; nothing is written for them
      mocks.patch.mockClear()
      userService.setCurrentUser(userOf('u1', 'EN'))
      await syncLocaleFromUser(userOf('u1', 'FR'))
      expect(mocks.patch).not.toHaveBeenCalled()
      expect(i18n.global.locale.value).toBe('fr')
      expect(localStorage.getItem('cm-locale')).toBe('fr')
    })

    it('a successful signed-in choose clears a stale flag that belongs to another user', async () => {
      localStorage.setItem(LOCALE_PENDING_KEY, 'u-other')
      userService.setCurrentUser(user(null))
      await useLocale().choose('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
    })

    it('own flag but a missing cm-locale: drops the flag and applies the saved language', async () => {
      localStorage.setItem(LOCALE_PENDING_KEY, 'u1')

      await syncLocaleFromUser(user('FR'))

      expect(mocks.patch).not.toHaveBeenCalled()
      expect(i18n.global.locale.value).toBe('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
    })

    it('own flag but an invalid cm-locale: drops the flag and applies the saved language', async () => {
      localStorage.setItem(LOCALE_PENDING_KEY, 'u1')
      localStorage.setItem('cm-locale', 'klingon')

      await syncLocaleFromUser(user('FR'))

      expect(mocks.patch).not.toHaveBeenCalled()
      expect(i18n.global.locale.value).toBe('fr')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
    })

    it('a locale load failure while applying the user language is swallowed', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const i18nMod = await import('@/i18n')
      vi.spyOn(i18nMod, 'applyLocale').mockRejectedValue(new Error('chunk'))

      await expect(syncLocaleFromUser(user('FR'))).resolves.toBeUndefined()
      expect(i18n.global.locale.value).toBe('en')
    })

    it('the saved language overrides a cached one and clears the pending flag', async () => {
      localStorage.setItem('cm-locale', 'fr')
      localStorage.setItem(LOCALE_PENDING_KEY, '1')
      await applyLocale('fr')

      await syncLocaleFromUser(user('EN'))

      expect(i18n.global.locale.value).toBe('en')
      expect(localStorage.getItem('cm-locale')).toBe('en')
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
      expect(mocks.patch).not.toHaveBeenCalled()
    })

    it('no saved language and a pending flag: saves the cached locale, then clears the flag', async () => {
      localStorage.setItem('cm-locale', 'fr')
      localStorage.setItem(LOCALE_PENDING_KEY, '1')
      userService.setCurrentUser(user(null))

      await syncLocaleFromUser(user(null))

      expect(mocks.patch).toHaveBeenCalledWith('/users/me', { language: 'FR' })
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBeNull()
    })

    it('keeps the pending flag when the save fails, without throwing', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      localStorage.setItem('cm-locale', 'fr')
      localStorage.setItem(LOCALE_PENDING_KEY, '1')
      mocks.patch.mockRejectedValue(new Error('boom'))

      await expect(syncLocaleFromUser(user(null))).resolves.toBeUndefined()
      expect(localStorage.getItem(LOCALE_PENDING_KEY)).toBe('1')
    })

    it('no saved language and no flag: writes nothing (another user may have cached it)', async () => {
      localStorage.setItem('cm-locale', 'fr')

      await syncLocaleFromUser(user(null))

      expect(mocks.patch).not.toHaveBeenCalled()
    })
  })
})
