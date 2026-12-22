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
import { computed, ref } from 'vue'
import { i18n } from '@/i18n'
import type { Agent } from '@/types/agent'
import { agentService } from '@/services/agent'

export function useAgentCreate() {
  const agentName = ref('')
  const useWorkflow = ref(false)
  const isCreating = ref(false)
  // The validation problem is kept as a key (a language switch re-translates it); API text is shown as received
  const problem = ref<{ key: string } | { text: string } | null>(null)
  const error = computed(() => {
    if (!problem.value) return ''
    return 'key' in problem.value ? i18n.global.t(problem.value.key) : problem.value.text
  })

  const validateForm = () => {
    if (!agentName.value.trim()) {
      problem.value = { key: 'agents.create.nameRequired' }
      return false
    }
    return true
  }

  const createAgent = async () => {
    if (!validateForm()) return null
    
    try {
      isCreating.value = true
      problem.value = null
      const newAgent = await agentService.createAgent({
        name: agentName.value.trim(),
        display_name: agentName.value.trim(),
        agent_type: 'custom',
        instructions: ['I am an AI assistant here to help with questions.'],
        is_active: true,
        use_workflow: useWorkflow.value
      })
      
      return newAgent
    } catch (err: any) {
      problem.value = { text: apiErrorMessage(err, 'errors.fallback.createAgent') }
      return null
    } finally {
      isCreating.value = false
    }
  }

  return {
    agentName,
    useWorkflow,
    isCreating,
    error,
    createAgent
  }
} 