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

/**
 * The text for a failed channel call. The channel endpoints refuse with their
 * own explanation as a validation message ("Enter your Meta app's secret") or
 * a `message`, which the person needs to read as the server worded it (backend
 * text, not translated); every other failure goes through the dashboard's
 * translated mapping, with `fallbackKey` as the last resort.
 */
export function channelErrorMessage(error: unknown, fallbackKey: string, params?: Record<string, unknown>): string {
  const data = (error as { response?: { data?: { detail?: unknown; message?: unknown } } } | null)?.response?.data
  const detail = data?.detail
  if (Array.isArray(detail)) {
    const msg = (detail as { msg?: unknown }[]).find((d) => typeof d?.msg === 'string')?.msg as string | undefined
    // Pydantic prefixes a validator's own message with "Value error, "
    if (msg) return msg.replace(/^Value error, /, '')
  }
  if (typeof detail !== 'string' && typeof data?.message === 'string' && data.message) return data.message
  return apiErrorMessage(error, fallbackKey, params)
}
