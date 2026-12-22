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
import { ref, computed } from 'vue'
import { toast } from 'vue-sonner'
import { workflowService } from '@/services/workflow'
import type { WorkflowResponse, WorkflowCreate } from '@/types/workflow'

export function useAgentWorkflow(agentId: string) {
  const workflow = ref<WorkflowResponse | null>(null)
  const workflowLoading = ref(false)
  const workflowError = ref('')
  const createWorkflowLoading = ref(false)

  const hasWorkflow = computed(() => workflow.value !== null)

  const fetchWorkflow = async () => {
    try {
      workflowLoading.value = true
      workflowError.value = ''
      workflow.value = await workflowService.getWorkflowByAgent(agentId)
    } catch (error: any) {
      console.error('Error fetching workflow:', error)
      
      // Don't show error toast for 404 - it means agent doesn't have a workflow yet (normal state)
      if (error.response?.status !== 404) {
        workflowError.value = apiErrorMessage(error, 'errors.fallback.fetchWorkflow')
        toast.error(i18n.global.t('agentTools.workflowTab.toast.fetchFailed'), {
          duration: 4000,
          closeButton: true
        })
      } else {
        // For 404, just log and set workflow to null
        console.log('No workflow found for agent - agent has no workflow yet')
        workflow.value = null
        workflowError.value = ''
      }
    } finally {
      workflowLoading.value = false
    }
  }

  const createWorkflow = async (data: Omit<WorkflowCreate, 'agent_id'>) => {
    try {
      createWorkflowLoading.value = true
      workflowError.value = ''
      
      const workflowData: WorkflowCreate = {
        ...data,
        agent_id: agentId
      }
      
      const newWorkflow = await workflowService.createWorkflow(workflowData)
      workflow.value = newWorkflow
      
      toast.success(i18n.global.t('agentTools.workflowTab.toast.created'), {
        duration: 4000,
        closeButton: true
      })
      
      return newWorkflow
    } catch (error: any) {
      console.error('Error creating workflow:', error)
      workflowError.value = apiErrorMessage(error, 'errors.fallback.createWorkflow')
      toast.error(i18n.global.t('agentTools.workflowTab.toast.createFailed'), {
        duration: 4000,
        closeButton: true
      })
      throw error
    } finally {
      createWorkflowLoading.value = false
    }
  }

  const updateWorkflow = async (workflowId: string, data: Partial<WorkflowCreate>) => {
    try {
      workflowLoading.value = true
      workflowError.value = ''
      
      const updatedWorkflow = await workflowService.updateWorkflow(workflowId, data)
      workflow.value = updatedWorkflow
      
      toast.success(i18n.global.t('agentTools.workflowTab.toast.updated'), {
        duration: 4000,
        closeButton: true
      })
      
      return updatedWorkflow
    } catch (error: any) {
      console.error('Error updating workflow:', error)
      workflowError.value = apiErrorMessage(error, 'errors.fallback.updateWorkflow')
      toast.error(i18n.global.t('agentTools.workflowTab.toast.updateFailed'), {
        duration: 4000,
        closeButton: true
      })
      throw error
    } finally {
      workflowLoading.value = false
    }
  }

  const deleteWorkflow = async (workflowId: string) => {
    try {
      workflowLoading.value = true
      workflowError.value = ''
      
      await workflowService.deleteWorkflow(workflowId)
      workflow.value = null
      
      toast.success(i18n.global.t('agentTools.workflowTab.toast.deleted'), {
        duration: 4000,
        closeButton: true
      })
    } catch (error: any) {
      console.error('Error deleting workflow:', error)
      workflowError.value = apiErrorMessage(error, 'errors.fallback.deleteWorkflow')
      toast.error(i18n.global.t('agentTools.workflowTab.toast.deleteFailed'), {
        duration: 4000,
        closeButton: true
      })
      throw error
    } finally {
      workflowLoading.value = false
    }
  }

  return {
    workflow,
    workflowLoading,
    workflowError,
    createWorkflowLoading,
    hasWorkflow,
    fetchWorkflow,
    createWorkflow,
    updateWorkflow,
    deleteWorkflow
  }
} 