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

import { computed, ref } from 'vue'
import type { ChatScopeFields, User } from '@/types/user'
import { listUsers, createUser, updateUser, deleteUser, resetUserPassword } from '@/services/users'
import { toast } from 'vue-sonner'
import { i18n } from '@/i18n'
import { apiErrorMessage } from '@/i18n/apiErrors'

export function useUsers() {
  const users = ref<User[]>([])
  const loading = ref(false)
  // The failure is kept as a key plus parameters and translated on read,
  // so a live language switch re-translates a message already on screen.
  const errorState = ref<{ key: string; params?: Record<string, unknown> } | null>(null)
  const error = computed<string | null>(() =>
    errorState.value ? i18n.global.t(errorState.value.key, errorState.value.params ?? {}) : null,
  )
  const showEditModal = ref(false)
  const showDeleteModal = ref(false)
  const selectedUser = ref<User | null>(null)
  const showCreateModal = ref(false)
  const showResetPasswordModal = ref(false)
  const resettingPassword = ref(false)

  const fetchUsers = async () => {
    try {
      loading.value = true
      users.value = await listUsers()
    } catch (err: any) {
      errorState.value = { key: 'humanAgents.users.errors.load', params: { reason: apiErrorMessage(err, 'errors.fallback.tryAgain') } }
      console.error('Error loading users:', err?.response?.data?.detail)
    } finally {
      loading.value = false
    }
  }

  const handleEditUser = (user: User) => {
    selectedUser.value = user
    showEditModal.value = true
  }

  const handleUpdateUser = async (userData: Partial<User> & ChatScopeFields) => {
    if (!selectedUser.value) return

    try {
      loading.value = true
      errorState.value = null
      const updatedUser = await updateUser(selectedUser.value.id, userData)
      
      // Update local users list
      const index = users.value.findIndex(u => u.id === updatedUser.id)
      if (index !== -1) {
        users.value[index] = updatedUser
      }
      
      showEditModal.value = false
      selectedUser.value = null
      toast.success(i18n.global.t('humanAgents.toast.success'), {
        description: i18n.global.t('humanAgents.users.toast.updated'),
        duration: 4000,
        closeButton: true
      })
    } catch (err: any) {
      errorState.value = { key: 'humanAgents.users.errors.update' }
      console.error('Error updating user:', err?.response?.data?.detail)
      toast.error(i18n.global.t('humanAgents.toast.error'), {
        description: i18n.global.t('humanAgents.users.toast.updateFailed', { reason: apiErrorMessage(err, 'errors.fallback.tryAgain') }),
        duration: 4000,
        closeButton: true
      })
    } finally {
      loading.value = false
    }
  }

  const handleResetPassword = (user: User) => {
    selectedUser.value = user
    showResetPasswordModal.value = true
  }

  const confirmResetPassword = async (newPassword: string) => {
    if (!selectedUser.value) return

    try {
      resettingPassword.value = true
      errorState.value = null
      await resetUserPassword(selectedUser.value.id, newPassword)

      showResetPasswordModal.value = false
      selectedUser.value = null
      toast.success(i18n.global.t('auth.adminReset.successTitle'), {
        description: i18n.global.t('auth.adminReset.done'),
        duration: 4000,
        closeButton: true
      })
    } catch (err: any) {
      const detail = err.response?.data?.detail
      // A rejected password comes back as FastAPI's validation-error array: its first
      // message names the rule that failed, so it is kept as the backend wrote it
      // (a documented English exception). Other failures are mapped to the active language.
      const validationMessage = Array.isArray(detail) ? detail[0]?.msg : undefined
      const description = validationMessage ?? (detail ? apiErrorMessage(err, 'errors.fallback.resetPassword') : undefined)
      errorState.value = { key: 'auth.adminReset.failed' }
      // Never the raw axios error: its `config.data` carries the plaintext
      // password, which would land in the browser console on a network failure.
      console.error('Error resetting password:', validationMessage ?? (typeof detail === 'string' ? detail : undefined) ?? err.message)
      toast.error(i18n.global.t('auth.adminReset.errorTitle'), {
        description: description
          ? i18n.global.t('auth.adminReset.failedWithReason', { reason: description })
          : i18n.global.t('auth.adminReset.failed'),
        duration: 4000,
        closeButton: true
      })
    } finally {
      resettingPassword.value = false
    }
  }

  const handleDeleteUser = async (user: User) => {
    selectedUser.value = user
    showDeleteModal.value = true
  }

  const confirmDeleteUser = async () => {
    if (!selectedUser.value) return

    try {
      loading.value = true
      errorState.value = null
      await deleteUser(selectedUser.value.id)
      
      // Remove user from local list
      users.value = users.value.filter(u => u.id !== selectedUser.value?.id)
      
      showDeleteModal.value = false
      selectedUser.value = null
      toast.success(i18n.global.t('humanAgents.toast.success'), {
        description: i18n.global.t('humanAgents.users.toast.deleted'),
        duration: 4000,
        closeButton: true
      })
    } catch (err: any) {
      errorState.value = { key: 'humanAgents.users.errors.delete' }
      console.error('Error deleting user:', err?.response?.data?.detail)
      toast.error(i18n.global.t('humanAgents.toast.error'), {
        description: i18n.global.t('humanAgents.users.toast.deleteFailed', { reason: apiErrorMessage(err, 'errors.fallback.tryAgain') }),
        duration: 4000,
        closeButton: true
      })
    } finally {
      loading.value = false
    }
  }

  const handleCreateUser = async (userData: Partial<User> & ChatScopeFields & { password?: string }) => {
    try {
      loading.value = true
      errorState.value = null
      const newUser = await createUser(userData)
      users.value.unshift(newUser) // Add to start of list
      showCreateModal.value = false
      toast.success(i18n.global.t('humanAgents.toast.success'), {
        description: i18n.global.t('humanAgents.users.toast.created'),
        duration: 4000,
        closeButton: true
      })
    } catch (err: any) {
      errorState.value = { key: 'humanAgents.users.errors.create' }
      console.error('Error creating user:', err?.response?.data?.detail)
      toast.error(i18n.global.t('humanAgents.toast.error'), {
        description: i18n.global.t('humanAgents.users.toast.createFailed', { reason: apiErrorMessage(err, 'errors.fallback.tryAgain') }),
        duration: 4000,
        closeButton: true
      })
    } finally {
      loading.value = false
    }
  }

  return {
    users,
    loading,
    error,
    showEditModal,
    showDeleteModal,
    selectedUser,
    showCreateModal,
    showResetPasswordModal,
    resettingPassword,
    fetchUsers,
    handleEditUser,
    handleUpdateUser,
    handleDeleteUser,
    confirmDeleteUser,
    handleCreateUser,
    handleResetPassword,
    confirmResetPassword
  }
} 