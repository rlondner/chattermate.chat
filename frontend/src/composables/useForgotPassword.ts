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

import { apiErrorMessage } from '@/i18n/apiErrors'
import { i18n } from '@/i18n'
import { ref, watch } from 'vue'
import api from '@/services/api'
import { validatePassword } from '@/utils/validators'
import type { AxiosError } from 'axios'

interface ValidationError {
  type: string
  loc: (string | number)[]
  msg: string
  input?: any
  ctx?: Record<string, any>
}

interface ErrorResponse {
  detail: string | ValidationError[]
}

export function useForgotPassword() {
  // Resolved at call time so messages follow the active locale
  const t = (key: string, params?: Record<string, unknown>, plural?: number): string =>
    plural === undefined ? i18n.global.t(key, params ?? {}) : i18n.global.t(key, params ?? {}, plural)
  const isLoading = ref(false)
  const error = ref('')
  const success = ref('')
  const currentStep = ref(1) // 1: email, 2: otp + new password
  
  const email = ref('')
  const otp = ref('')
  const newPassword = ref('')
  const confirmPassword = ref('')
  const passwordValidation = ref({
    score: 0,
    hasMinLength: false,
    hasUpperCase: false,
    hasLowerCase: false,
    hasNumber: false,
    hasSpecialChar: false
  })

  // Live update password validation as user types
  watch(newPassword, (val) => {
    passwordValidation.value = validatePassword(val)
  })

  /**
   * Text for the backend's `detail` (string or validation array), in the active
   * locale. Known details are translated by apiErrorMessage; matching further down
   * still looks at the raw backend detail, never at this translated text.
   */
  const detailText = (detail: string | ValidationError[]): string => {
    if (Array.isArray(detail) && detail.length > 0) {
      // Email problems get a specific message; any other validation error a generic one
      if (detail[0].loc?.includes('email')) return t('auth.forgot.invalidEmail')
    }
    if (!detail || (Array.isArray(detail) && detail.length === 0)) return t('auth.forgot.invalidInput')
    return apiErrorMessage({ response: { data: { detail } } }, 'auth.forgot.invalidInput')
  }

  /**
   * Request password reset OTP
   */
  const requestPasswordReset = async () => {
    try {
      isLoading.value = true
      error.value = ''
      success.value = ''

      await api.post('/enterprise/signup/forgot-password/request', {
        email: email.value
      })

      success.value = t('auth.forgot.codeSent')
      currentStep.value = 2
      return true
    } catch (err) {
      const axiosError = err as AxiosError<ErrorResponse>
      const detail = axiosError.response?.data?.detail
      
      if (detail) {
        error.value = detailText(detail)
      } else {
        error.value = apiErrorMessage(err, 'errors.fallback.sendCode')
      }
      
      console.error('Password reset request error:', err)
      return false
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Verify OTP and reset password
   */
  const verifyAndResetPassword = async () => {
    try {
      isLoading.value = true
      error.value = ''
      success.value = ''

      // Validate passwords match
      if (newPassword.value !== confirmPassword.value) {
        error.value = t('auth.forgot.mismatch')
        return false
      }

      // Validate password strength using shared validator
      passwordValidation.value = validatePassword(newPassword.value)
      if (passwordValidation.value.score < 5) {
        error.value = t('auth.forgot.weakPassword')
        return false
      }

      await api.post('/enterprise/signup/forgot-password/verify', {
        email: email.value,
        otp: otp.value,
        new_password: newPassword.value
      })

      success.value = t('auth.forgot.resetDone')
      return true
    } catch (err) {
      const axiosError = err as AxiosError<ErrorResponse>
      const detail = axiosError.response?.data?.detail
      
      // The backend's own wording decides what happened, so classify on the raw
      // detail (always English); only what is shown is translated.
      const raw = typeof detail === 'string' ? detail : ''

      // Wrong code with attempts left: show how many
      if (raw.includes('Invalid code') && raw.includes('attempt')) {
        const left = Number(/(\d+)/.exec(raw)?.[1])
        error.value = left > 0 ? t('auth.forgot.invalidCodeAttempts', { count: left }, left) : t('auth.forgot.invalidCode')
        return false
      }

      // Terminal states: say so and go back to step 1
      if (
        raw.includes('Maximum attempts reached') ||
        raw.includes('No active OTP found') ||
        raw.includes('OTP has expired')
      ) {
        error.value = t('auth.forgot.tooManyAttempts')
        setTimeout(() => {
          goBackToEmailStep()
        }, 1500)
        return false
      }

      // Fallback
      error.value = detail ? detailText(detail) : t('errors.fallback.resetPassword')
      console.error('Password reset verification error:', err)
      return false
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Reset the form to initial state
   */
  const resetForm = () => {
    email.value = ''
    otp.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    error.value = ''
    success.value = ''
    currentStep.value = 1
    isLoading.value = false
  }

  /**
   * Go back to previous step
   */
  const goBackToEmailStep = () => {
    currentStep.value = 1
    otp.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    error.value = ''
    success.value = ''
  }

  return {
    // State
    isLoading,
    error,
    success,
    currentStep,
    email,
    otp,
    newPassword,
    confirmPassword,
    passwordValidation,
    
    // Methods
    requestPasswordReset,
    verifyAndResetPassword,
    resetForm,
    goBackToEmailStep
  }
}
