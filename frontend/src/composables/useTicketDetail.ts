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

import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { toast } from 'vue-sonner'
import { i18n } from '@/i18n'
import { ticketService } from '@/services/tickets'
import { useTicketSocket } from '@/composables/useTicketSocket'
import type {
  InvestigationDetail,
  Ticket,
  TicketActivity,
  TicketDetail,
  TicketPriority,
  TicketStatus,
  TicketUpdatePayload,
} from '@/types/ticket'

// Poll fallback cadence: brisk while an AI run is active, relaxed otherwise.
const ACTIVE_POLL_MS = 3000
const IDLE_POLL_MS = 15000

const t = (key: string) => i18n.global.t(key)

export function useTicketDetail(ticketId: Ref<string>) {
  const detail = ref<TicketDetail | null>(null)
  const investigation = ref<InvestigationDetail | null>(null)
  const isLoading = ref(true)
  const error = ref<string | null>(null)
  const isSavingComment = ref(false)
  // Covers both customer-summary actions: they write the same field, and
  // sending twice delivers the message to the customer twice.
  const isRcaBusy = ref(false)

  const ticket = computed<Ticket | null>(() => detail.value?.ticket ?? null)
  const activities = computed<TicketActivity[]>(() => detail.value?.activities ?? [])
  const hasActiveRun = computed(() =>
    (detail.value?.runs ?? []).some((r) => r.status === 'pending' || r.status === 'running'),
  )

  async function refresh(silent = false) {
    if (!ticketId.value) return
    if (!silent) isLoading.value = true
    try {
      // The glass box loads alongside the ticket; its failure (e.g. plan
      // gate) must never take the whole page down.
      const [detailData, investigationData] = await Promise.all([
        ticketService.getTicket(ticketId.value),
        ticketService.getInvestigation(ticketId.value).catch(() => null),
      ])
      detail.value = detailData
      investigation.value = investigationData
      error.value = null
    } catch (e: any) {
      if (!silent) error.value = e?.message || t('errors.ticket.failedToLoadTheTicket')
    } finally {
      isLoading.value = false
    }
  }

  async function patch(patchPayload: TicketUpdatePayload, failureMessageKey: string) {
    if (!detail.value) return
    const previous = { ...detail.value.ticket }
    Object.assign(detail.value.ticket, patchPayload)
    try {
      await ticketService.updateTicket(previous.id, patchPayload)
      await refresh(true)
    } catch (e: any) {
      detail.value.ticket = previous
      toast.error(e?.message || t(failureMessageKey))
    }
  }

  const setStatus = (status: TicketStatus) => patch({ status }, 'tickets.toast.changeStatusFailed')
  const setPriority = (priority: TicketPriority) => patch({ priority }, 'tickets.toast.changePriorityFailed')
  const setSeverity = (severity: number) => patch({ severity }, 'tickets.toast.changeSeverityFailed')
  const setTitle = (title: string) => patch({ title }, 'tickets.toast.renameFailed')
  const setDescription = (description: string) =>
    patch({ description }, 'tickets.toast.updateDescriptionFailed')
  const setAssignee = (assignee_user_id: string | null) =>
    patch({ assignee_user_id }, 'tickets.toast.assignFailed')

  async function setCustomer(email: string, name?: string) {
    if (!detail.value || !email.trim()) return
    try {
      await ticketService.updateTicket(detail.value.ticket.id, {
        customer_email: email.trim(),
        customer_name: name?.trim() || undefined,
      })
      await refresh(true)
      toast.success(t('tickets.toast.customerLinked'))
    } catch (e: any) {
      toast.error(e?.message || t('tickets.toast.linkCustomerFailed'))
    }
  }

  async function addComment(body: string, isInternal = true) {
    if (!detail.value || !body.trim()) return
    isSavingComment.value = true
    try {
      await ticketService.addComment(detail.value.ticket.id, body.trim(), isInternal)
      await refresh(true)
    } catch (e: any) {
      toast.error(e?.message || t('errors.ticket.failedToPostTheComment'))
    } finally {
      isSavingComment.value = false
    }
  }

  async function resolve(payload: { outcome?: string; resolution_summary?: string; customer_message?: string }) {
    if (!detail.value) return
    try {
      await ticketService.resolveTicket(detail.value.ticket.id, payload)
      await refresh(true)
      toast.success(t('tickets.toast.resolved'))
    } catch (e: any) {
      toast.error(e?.message || t('errors.ticket.failedToResolveTheTicket'))
    }
  }

  async function reopen(reason?: string) {
    if (!detail.value) return
    try {
      await ticketService.reopenTicket(detail.value.ticket.id, reason)
      await refresh(true)
    } catch (e: any) {
      toast.error(e?.message || t('errors.ticket.failedToReopenTheTicket'))
    }
  }

  async function investigate(contextNote?: string) {
    if (!detail.value) return
    try {
      await ticketService.investigate(detail.value.ticket.id, {
        run_type: 'investigation',
        context_note: contextNote,
      })
      await refresh(true)
      toast.success(t('tickets.toast.investigationQueued'))
    } catch (e: any) {
      toast.error(e?.message || t('errors.ticket.failedToStartTheAiRun'))
    }
  }

  async function saveRcaDraft(customerSummary: string) {
    if (!detail.value || isRcaBusy.value) return
    isRcaBusy.value = true
    try {
      await ticketService.updateRca(detail.value.ticket.id, {
        customer_summary: customerSummary,
        mark_reviewed: true,
      })
      await refresh(true)
      toast.success(t('tickets.toast.draftSaved'))
    } catch (e: any) {
      toast.error(e?.message || t('tickets.toast.saveDraftFailed'))
    } finally {
      isRcaBusy.value = false
    }
  }

  async function sendRcaToCustomer(customerSummary?: string) {
    // Re-entry guard, not just a disabled button: this delivers a message to
    // a real customer, so a double-click must not send it twice.
    if (!detail.value || isRcaBusy.value) return
    isRcaBusy.value = true
    try {
      // Persist any unsaved edit first so what's sent is what's shown.
      if (customerSummary !== undefined) {
        await ticketService.updateRca(detail.value.ticket.id, {
          customer_summary: customerSummary,
          mark_reviewed: true,
        })
      }
      await ticketService.sendRcaToCustomer(detail.value.ticket.id)
      await refresh(true)
      toast.success(t('tickets.toast.summarySent'))
    } catch (e: any) {
      toast.error(e?.message || t('errors.ticket.failedToSendTheSummaryToTheCustomer'))
    } finally {
      isRcaBusy.value = false
    }
  }

  async function approveProposal() {
    if (!detail.value) return
    try {
      await ticketService.approveProposal(detail.value.ticket.id)
      await refresh(true)
      toast.success(t('tickets.toast.proposalApproved'))
    } catch (e: any) {
      toast.error(e?.message || t('errors.ticket.failedToApproveTheProposal'))
    }
  }

  async function rejectProposal(reason?: string, reinvestigate = false) {
    if (!detail.value) return
    try {
      await ticketService.rejectProposal(detail.value.ticket.id, reason, reinvestigate)
      await refresh(true)
      toast.success(reinvestigate ? t('tickets.toast.rejectedReinvestigate') : t('tickets.toast.proposalRejected'))
    } catch (e: any) {
      toast.error(e?.message || t('errors.ticket.failedToRejectTheProposal'))
    }
  }

  useTicketSocket((event) => {
    if (event.ticket_id === ticketId.value) refresh(true)
  })

  let pollTimer: ReturnType<typeof setTimeout> | null = null
  function scheduleNextPoll() {
    pollTimer = setTimeout(async () => {
      await refresh(true)
      scheduleNextPoll()
    }, hasActiveRun.value ? ACTIVE_POLL_MS : IDLE_POLL_MS)
  }

  onMounted(async () => {
    await refresh()
    scheduleNextPoll()
  })
  onBeforeUnmount(() => {
    if (pollTimer) clearTimeout(pollTimer)
  })
  watch(ticketId, () => refresh())

  return {
    detail,
    investigation,
    ticket,
    activities,
    hasActiveRun,
    isLoading,
    isSavingComment,
    isRcaBusy,
    error,
    refresh,
    setStatus,
    setPriority,
    setSeverity,
    setTitle,
    setDescription,
    setAssignee,
    setCustomer,
    addComment,
    resolve,
    reopen,
    investigate,
    saveRcaDraft,
    sendRcaToCustomer,
    approveProposal,
    rejectProposal,
  }
}
