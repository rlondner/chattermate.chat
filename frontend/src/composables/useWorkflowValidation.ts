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

import type { Node } from '@vue-flow/core'
import { workflowCacheStorage } from '@/utils/storage'
import { ExitCondition } from '@/types/workflow'
import { i18n } from '@/i18n'
import { nodeTypeName } from '@/composables/useWorkflowLabels'

type Params = Record<string, unknown>
// Messages are built when validation runs (a toast), in the language active at that moment.
// Node names come from the admin and are passed as parameters, never compiled as messages.
const tv = (key: string, params?: Params) => i18n.global.t(`workflow.validation.${key}`, params ?? {})

export interface ValidationResult {
  isValid: boolean
  errors: string[]
}

export interface NodeTypeInfo {
  type: string
  label: string
  icon: string
  color: string
  description: string
}

export function useWorkflowValidation() {
  
  // Get node data with latest cache values
  const getNodeDataWithCache = (node: Node, workflowId: string) => {
    // Get cached workflow data
    const workflowCache = workflowCacheStorage.getWorkflowCache(workflowId)
    
    // Merge node data with cache data, prioritizing cache
    const nodeData = { ...node.data }
    
    if (workflowCache && workflowCache.nodes) {
      // Find this node in the cache
      const cachedNode = workflowCache.nodes.find((n: any) => n.id === node.id)
      if (cachedNode) {
        // Update name from cache
        if (cachedNode.name) nodeData.cleanName = cachedNode.name
        
        // Update config values from cache
        if (cachedNode.config) {
          Object.assign(nodeData, cachedNode.config)
          nodeData.config = cachedNode.config
        }
      }
    }
    
    return nodeData
  }

  const displayName = (nodeData: any): string => nodeData.cleanName || tv('unnamed')

  // Validate a single node based on its type
  const validateNode = (nodeType: string, nodeData: any): string[] => {
    const errors: string[] = []
    
    switch (nodeType) {
      case 'message':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        const messageText = nodeData.message_text || nodeData.config?.message_text
        if (!messageText || messageText.trim() === '') {
          errors.push(tv('messageRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        break
      
      case 'llm':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        const systemPrompt = nodeData.system_prompt || nodeData.config?.system_prompt
        if (!systemPrompt || systemPrompt.trim() === '') {
          errors.push(tv('promptRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        break
      
      case 'condition':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        
        // Check for condition expression
        const conditionExpression = nodeData.condition_expression || nodeData.config?.condition_expression
        if (!conditionExpression || conditionExpression.trim() === '') {
          errors.push(tv('expressionRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        
        // Check for valid condition groups and rules
        const conditionGroups = nodeData.condition_groups || nodeData.config?.condition_groups
        if (conditionGroups && Array.isArray(conditionGroups)) {
          let hasValidRule = false
          
          for (let groupIndex = 0; groupIndex < conditionGroups.length; groupIndex++) {
            const group = conditionGroups[groupIndex]
            if (group.rules && Array.isArray(group.rules)) {
              for (let ruleIndex = 0; ruleIndex < group.rules.length; ruleIndex++) {
                const rule = group.rules[ruleIndex]
                
                // Check if rule has all required fields
                if (rule.variable && rule.operator && rule.value) {
                  hasValidRule = true
                } else {
                  // Only show error for incomplete rules if they have any field filled
                  if (rule.variable || rule.operator || rule.value) {
                    const missingFields: string[] = []
                    if (!rule.variable) missingFields.push(i18n.global.t('workflow.fields.variable'))
                    if (!rule.operator) missingFields.push(i18n.global.t('workflow.fields.operator'))
                    if (!rule.value) missingFields.push(i18n.global.t('workflow.fields.value'))
                    
                    errors.push(tv('ruleMissing', { type: nodeTypeName(nodeType), name: displayName(nodeData), group: groupIndex + 1, rule: ruleIndex + 1, fields: missingFields.join(', ') }))
                  }
                }
              }
            }
          }
          
          // If no valid rules found, add error
          if (!hasValidRule) {
            errors.push(tv('oneCompleteRule', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
          }
        } else {
          // No condition groups found, this is an error for the new structured format
          errors.push(tv('oneRule', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        break
      
      case 'form':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        const formFields = nodeData.form_fields || nodeData.config?.form_fields || []
        if (!formFields || formFields.length === 0) {
          errors.push(tv('oneFormField', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        } else {
          for (let i = 0; i < formFields.length; i++) {
            const field = formFields[i]
            if (!field.name || field.name.trim() === '') {
              errors.push(tv('fieldNameRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData), index: i + 1 }))
            }
            if (!field.label || field.label.trim() === '') {
              errors.push(tv('fieldLabelRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData), index: i + 1 }))
            }
          }
        }
        break
      
      case 'action':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        const actionType = nodeData.action_type || nodeData.config?.action_type
        if (!actionType || actionType.trim() === '') {
          errors.push(tv('actionTypeRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        const actionUrl = nodeData.action_url || nodeData.config?.action_url
        if (!actionUrl || actionUrl.trim() === '') {
          errors.push(tv('actionUrlRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        break
      
      case 'humanTransfer':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        break
      
      case 'wait':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        const waitDuration = nodeData.wait_duration || nodeData.config?.wait_duration
        if (!waitDuration || waitDuration < 1) {
          errors.push(tv('waitMin', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        const waitUnit = nodeData.wait_unit || nodeData.config?.wait_unit
        if (!waitUnit || waitUnit.trim() === '') {
          errors.push(tv('timeUnitRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        break
      
      case 'landingPage':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        const landingPageHeading = nodeData.landing_page_heading || nodeData.config?.landing_page_heading
        if (!landingPageHeading || landingPageHeading.trim() === '') {
          errors.push(tv('headingRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        const landingPageContent = nodeData.landing_page_content || nodeData.config?.landing_page_content
        if (!landingPageContent || landingPageContent.trim() === '') {
          errors.push(tv('contentRequired', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        break
      
      case 'userInput':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        // Removed prompt_message validation - it's now optional
        break
      
      case 'guardrails':
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        const enabledGuardrails = nodeData.enabled_guardrails || nodeData.config?.enabled_guardrails || []
        if (!enabledGuardrails || enabledGuardrails.length === 0) {
          errors.push(tv('oneGuardrail', { type: nodeTypeName(nodeType), name: displayName(nodeData) }))
        }
        break
      
      default:
        if (!nodeData.cleanName || nodeData.cleanName.trim() === '') {
          errors.push(tv('nameRequired', { type: nodeTypeName(nodeType) }))
        }
        break
    }
    
    return errors
  }

  // Check if a node has validation errors (simplified to use validateNode)
  const hasNodeValidationErrors = (nodeType: string, nodeData: any): boolean => {
    return validateNode(nodeType, nodeData).length > 0
  }

  // Validate all nodes in a workflow and return detailed error messages
  const validateAllNodes = (nodes: Node[], workflowId: string, edges?: any[]): ValidationResult => {
    const errors: string[] = []
    
    for (const node of nodes) {
      const nodeType = node.data.nodeType
      const nodeData = getNodeDataWithCache(node, workflowId)
      const nodeErrors = validateNode(nodeType, nodeData)
      errors.push(...nodeErrors)
    }
    
    // Workflow-level validation: Check for LLM nodes with continuous execution that have outgoing connections
    if (edges) {
      for (const node of nodes) {
        if (node.data.nodeType === 'llm') {
          const nodeData = getNodeDataWithCache(node, workflowId)
          const exitCondition = nodeData.config?.exit_condition || nodeData.exit_condition
          
          if (exitCondition === ExitCondition.CONTINUOUS_EXECUTION) {
            // Check if this LLM node has any outgoing edges
            const hasOutgoingConnections = edges.some(edge => edge.source === node.id)
            
            if (hasOutgoingConnections) {
              const nodeName = nodeData.cleanName || nodeData.label || tv('unnamedLlm')
              errors.push(tv('llmContinuousOutgoing', { name: nodeName }))
            }
          }
        }
        
        // Validate condition node connections
        if (node.data.nodeType === 'condition') {
          const nodeData = getNodeDataWithCache(node, workflowId)
          const nodeName = nodeData.cleanName || nodeData.label || tv('unnamedCondition')
          const outgoingConnections = edges.filter(edge => edge.source === node.id)
          
          // Condition nodes must have exactly 2 outgoing connections
          if (outgoingConnections.length === 0) {
            errors.push(tv('conditionNoOutgoing', { name: nodeName }))
          } else if (outgoingConnections.length === 1) {
            const existingLabel = outgoingConnections[0].label
            const missingLabel = existingLabel === 'true' ? 'false' : 'true'
            errors.push(tv('conditionMissingPath', { name: nodeName, path: tv(missingLabel === 'true' ? 'pathTrue' : 'pathFalse') }))
          } else if (outgoingConnections.length > 2) {
            errors.push(tv('conditionTooMany', { name: nodeName, count: outgoingConnections.length }))
          } else {
            // Check that we have both true and false labels
            const labels = outgoingConnections.map(edge => edge.label).filter(Boolean)
            const hasTrue = labels.includes('true')
            const hasFalse = labels.includes('false')
            
            if (!hasTrue && !hasFalse) {
              errors.push(tv('conditionNoLabels', { name: nodeName }))
            } else if (!hasTrue) {
              errors.push(tv('conditionMissingPath', { name: nodeName, path: tv('pathTrue') }))
            } else if (!hasFalse) {
              errors.push(tv('conditionMissingPath', { name: nodeName, path: tv('pathFalse') }))
            }
          }
        }
      }
    }
    
    return { isValid: errors.length === 0, errors }
  }

  // Check if a specific node has connection-related validation errors
  const hasNodeConnectionErrors = (node: Node, workflowId: string, edges: any[]): boolean => {
    if (node.data.nodeType !== 'condition') {
      return false
    }
    
    const outgoingConnections = edges.filter(edge => edge.source === node.id)
    
    // Check for connection errors
    if (outgoingConnections.length !== 2) {
      return true
    }
    
    const labels = outgoingConnections.map(edge => edge.label).filter(Boolean)
    const hasTrue = labels.includes('true')
    const hasFalse = labels.includes('false')
    
    return !hasTrue || !hasFalse
  }

  // Quick check if workflow has any validation errors (without detailed messages)
  const hasWorkflowValidationErrors = (nodes: Node[], workflowId: string): boolean => {
    for (const node of nodes) {
      const nodeType = node.data.nodeType
      const nodeData = getNodeDataWithCache(node, workflowId)
      if (hasNodeValidationErrors(nodeType, nodeData)) {
        return true
      }
    }
    return false
  }

  // Apply error styling to nodes with validation errors
  const highlightNodesWithErrors = (nodes: Node[], workflowId: string, availableNodeTypes: NodeTypeInfo[], edges: any[] = []) => {
    // Update node styles to show validation errors
    nodes.forEach(node => {
      const nodeType = node.data.nodeType
      const nodeData = getNodeDataWithCache(node, workflowId)
      const hasPropertyError = hasNodeValidationErrors(nodeType, nodeData)
      const hasConnectionError = hasNodeConnectionErrors(node, workflowId, edges)
      const hasError = hasPropertyError || hasConnectionError
      
      // Update node style based on validation
      if (hasError) {
        node.style = {
          ...node.style,
          borderColor: '#EF4444',
          borderWidth: '2px',
          borderStyle: 'solid',
          boxShadow: '0 0 0 2px rgba(239, 68, 68, 0.2)'
        }
      } else {
        // Reset to original style
        const nodeTypeInfo = availableNodeTypes.find(t => t.type === node.data.nodeType)
        node.style = {
          backgroundColor: nodeTypeInfo?.color || '#6B7280',
          color: 'white',
          borderColor: nodeTypeInfo?.color || '#6B7280'
        }
      }
    })
  }

  // Reset a specific node's validation styling
  const resetNodeValidationStyle = (node: Node, availableNodeTypes: NodeTypeInfo[]) => {
    const nodeTypeInfo = availableNodeTypes.find(t => t.type === node.data.nodeType)
    node.style = {
      backgroundColor: nodeTypeInfo?.color || '#6B7280',
      color: 'white',
      borderColor: nodeTypeInfo?.color || '#6B7280'
    }
  }

  // Reset all nodes validation styling
  const resetAllNodesValidationStyle = (nodes: Node[], availableNodeTypes: NodeTypeInfo[]) => {
    nodes.forEach(node => {
      resetNodeValidationStyle(node, availableNodeTypes)
    })
  }

  return {
    validateAllNodes,
    validateNode,
    hasNodeValidationErrors,
    hasNodeConnectionErrors,
    hasWorkflowValidationErrors,
    highlightNodesWithErrors,
    resetNodeValidationStyle,
    resetAllNodesValidationStyle,
    getNodeDataWithCache
  }
} 