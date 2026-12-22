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
import { applyLocale } from '@/i18n'

const post = vi.fn()
vi.mock('@/services/api', () => ({ default: { post: (...a: unknown[]) => post(...a) } }))

const { useForgotPassword } = await import('@/composables/useForgotPassword')
const { ssoService } = await import('@/services/sso')

const reject = (detail: unknown, status = 400) => post.mockRejectedValueOnce({ response: { status, data: { detail } } })

function readyToVerify() {
  const fp = useForgotPassword()
  fp.email.value = 'a@b.co'
  fp.otp.value = '123456'
  fp.newPassword.value = 'Passw0rd!x'
  fp.confirmPassword.value = 'Passw0rd!x'
  return fp
}

describe('useForgotPassword in both languages', () => {
  beforeEach(async () => {
    post.mockReset()
    await applyLocale('en')
  })
  afterEach(() => {
    vi.useRealTimers()
    return applyLocale('en')
  })

  it('classifies the backend detail, not the translated text: remaining attempts', async () => {
    const fp = readyToVerify()
    reject('Invalid code. 2 attempts remaining.')
    await fp.verifyAndResetPassword()
    expect(fp.error.value).toBe('Invalid code. 2 attempts remaining.')

    await applyLocale('fr')
    reject('Invalid code. 1 attempt remaining.')
    await fp.verifyAndResetPassword()
    expect(fp.error.value).toBe('Code incorrect. Il vous reste 1 tentative.')
  })

  it('goes back to step 1 for a terminal state, in French', async () => {
    vi.useFakeTimers()
    await applyLocale('fr')
    const fp = readyToVerify()
    fp.currentStep.value = 2
    reject('OTP has expired')
    await fp.verifyAndResetPassword()
    expect(fp.error.value).toContain('Nombre maximal de tentatives')
    vi.advanceTimersByTime(1600)
    expect(fp.currentStep.value).toBe(1)
  })

  it('validates locally and reports success in French', async () => {
    await applyLocale('fr')
    const fp = readyToVerify()
    fp.confirmPassword.value = 'other'
    await fp.verifyAndResetPassword()
    expect(fp.error.value).toBe('Les mots de passe ne correspondent pas')

    fp.confirmPassword.value = fp.newPassword.value
    post.mockResolvedValueOnce({ data: { message: 'Password reset successful' } })
    expect(await fp.verifyAndResetPassword()).toBe(true)
    expect(fp.success.value).toBe('Mot de passe réinitialisé')
  })

  it('translates request failures: known detail, validation array on email, status fallback', async () => {
    await applyLocale('fr')
    const fp = useForgotPassword()
    reject([{ type: 'value_error', loc: ['body', 'email'], msg: 'not a valid email address' }], 422)
    await fp.requestPasswordReset()
    expect(fp.error.value).toBe('Veuillez saisir une adresse e-mail valide')

    reject('User not found', 404)
    await fp.requestPasswordReset()
    expect(fp.error.value).not.toBe('User not found')
  })
})

describe('ssoService.errorMessage follows the locale', () => {
  afterEach(() => applyLocale('en'))
  it('translates known codes and the generic one', async () => {
    await applyLocale('fr')
    expect(ssoService.errorMessage('wrong_domain')).toBe("Cet espace de travail n'accepte que les comptes de son propre domaine Google.")
    expect(ssoService.errorMessage('something_new')).toBe("L'authentification unique a échoué. Veuillez réessayer.")
    expect(ssoService.errorMessage(null)).toBe("L'authentification unique a échoué. Veuillez réessayer.")
  })
})
