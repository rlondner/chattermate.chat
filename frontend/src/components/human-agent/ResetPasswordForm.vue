<!--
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
-->

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { User } from '@/types/user'
import { meetsPasswordPolicy, validatePassword, type PasswordStrength } from '@/utils/validators'
import PasswordStrengthMeter from '@/components/common/PasswordStrengthMeter.vue'

const { t } = useI18n()

const props = defineProps<{
  user: User
  submitting?: boolean
}>()

const emit = defineEmits<{
  submit: [newPassword: string]
  cancel: []
}>()

const password = ref('')
const confirmPassword = ref('')
const passwordTouched = ref(false)
// Stored as a key so a live language switch re-translates the message
const errorKey = ref<'mismatch' | 'weak' | ''>('')
const error = computed(() => (errorKey.value ? t(`humanAgents.userForm.errors.${errorKey.value}`) : ''))

const passwordStrength = ref<PasswordStrength>({
  score: 0,
  hasMinLength: false,
  hasUpperCase: false,
  hasLowerCase: false,
  hasNumber: false,
  hasSpecialChar: false,
})

const handlePasswordInput = () => {
  passwordTouched.value = passwordTouched.value || password.value.length > 0
  passwordStrength.value = validatePassword(password.value)
  errorKey.value = ''
}

const handleConfirmPasswordInput = () => {
  errorKey.value = confirmPassword.value && password.value !== confirmPassword.value ? 'mismatch' : ''
}

const handleSubmit = () => {
  if (password.value !== confirmPassword.value) {
    errorKey.value = 'mismatch'
    return
  }
  if (!meetsPasswordPolicy(passwordStrength.value)) {
    errorKey.value = 'weak'
    return
  }

  emit('submit', password.value)
}
</script>

<template>
  <form @submit.prevent="handleSubmit" class="reset-password-form">
    <i18n-t keypath="humanAgents.reset.intro" tag="p" class="intro" scope="global">
      <template #name><strong>{{ props.user.full_name }}</strong></template>
      <template #email>{{ props.user.email }}</template>
    </i18n-t>

    <div v-if="error" class="error-message">
      {{ error }}
    </div>

    <div class="form-group">
      <label for="newPassword">{{ t('humanAgents.reset.newPassword') }}</label>
      <input
        id="newPassword"
        v-model="password"
        type="password"
        required
        class="form-input"
        autocomplete="new-password"
        @input="handlePasswordInput"
      />
      <PasswordStrengthMeter v-if="passwordTouched" :strength="passwordStrength" />
    </div>

    <div class="form-group">
      <label for="confirmNewPassword">{{ t('humanAgents.reset.confirmPassword') }}</label>
      <input
        id="confirmNewPassword"
        v-model="confirmPassword"
        type="password"
        required
        class="form-input"
        autocomplete="new-password"
        :class="{ error: errorKey === 'mismatch' }"
        @input="handleConfirmPasswordInput"
      />
    </div>

    <div class="form-actions">
      <button type="button" class="btn btn-secondary" @click="emit('cancel')">
        {{ t('common.cancel') }}
      </button>
      <button type="submit" class="btn btn-primary" :disabled="props.submitting">
        {{ props.submitting ? t('humanAgents.reset.submitting') : t('humanAgents.reset.submit') }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.reset-password-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.intro {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text3);
}

/* Matches UserForm: the global .form-group margin plus the flex gap above
   would otherwise double the spacing between fields. */
.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 0;
}

.form-group label {
  font-size: 13.5px;
  font-weight: var(--font-weight-medium);
  color: var(--text3);
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-sm);
  margin-top: var(--space-sm);
}

.error-message {
  color: var(--error-color);
  font-size: var(--text-sm);
  padding: var(--space-sm);
  background: var(--error-soft);
  border-radius: var(--radius-sm);
}

.form-input.error {
  border-color: var(--error-color);
}

.form-input.error:focus {
  box-shadow: 0 0 0 2px var(--error-soft);
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
