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

import { useI18n } from 'vue-i18n'

/**
 * What a knowledge source's `type` (or a queue item's `source_type`) is called on
 * screen. Only the label is translated: the value stays what the backend sent, and a
 * type this build has no word for is shown as it arrived.
 */
export function useKnowledgeTypeLabel() {
  const { t, te } = useI18n()
  return (type: string | null | undefined): string => {
    if (!type) return ''
    return /^[A-Za-z_]+$/.test(type) && te(`knowledge.types.${type}`) ? t(`knowledge.types.${type}`) : type
  }
}
