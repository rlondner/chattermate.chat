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

import type { AgentRemovalImpact } from '@/services/agent'
import { i18n } from '@/i18n'

export interface RemovalConsequence {
  /** Font Awesome icon for the row */
  icon: string
  text: string
}

/** What deleting an agent takes with it, one row per kind it has. */
export const removalConsequences = (impact: AgentRemovalImpact): RemovalConsequence[] => {
  const { t } = i18n.global
  const rows: RemovalConsequence[] = []
  if (impact.widgets === 1) {
    rows.push({ icon: 'fa-solid fa-code', text: t('agents.delete.removal.widget') })
  } else if (impact.widgets > 1) {
    rows.push({ icon: 'fa-solid fa-code', text: t('agents.delete.removal.widgets', { count: impact.widgets }) })
  }
  if (impact.channels === 1) {
    rows.push({ icon: 'fa-solid fa-comment-dots', text: t('agents.delete.removal.channel') })
  } else if (impact.channels > 1) {
    rows.push({ icon: 'fa-solid fa-comment-dots', text: t('agents.delete.removal.channels', { count: impact.channels }) })
  }
  if (impact.workflows === 1) {
    rows.push({ icon: 'fa-solid fa-diagram-project', text: t('agents.delete.removal.workflow') })
  } else if (impact.workflows > 1) {
    rows.push({ icon: 'fa-solid fa-diagram-project', text: t('agents.delete.removal.workflows', { count: impact.workflows }) })
  }
  return rows
}
