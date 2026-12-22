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
import { formatNumber } from '@/i18n/format'
import type { InvestigationDetail } from '@/types/ticket'
import HypothesisCard from './HypothesisCard.vue'
import InvestigationNoteForm from './InvestigationNoteForm.vue'

const { t } = useI18n()

const props = defineProps<{
  investigation: InvestigationDetail
  /** Whether this user can start another run right now. */
  canReinvestigate?: boolean
  /** Why they can't, shown as a tooltip on the disabled button. */
  reinvestigateBlockedReason?: string | null
  /** Gates the deep link to settings, which needs manage_organization. */
  canEditSettings?: boolean
}>()

const emit = defineEmits<{ (e: 'reinvestigate', note: string): void }>()

// A guided re-run belongs here rather than only in the L2 approval banner:
// below autonomy 2 no proposal is ever created, so that banner never renders
// and an L1 operator had no way to correct a run short of editing the ticket
// description (#318).
const isNoting = ref(false)

function submitRerun(note: string) {
  isNoting.value = false
  emit('reinvestigate', note)
}

const run = computed(() => props.investigation.run)
const isActive = computed(() => ['pending', 'running'].includes(run.value?.status || ''))

const RUN_STATUS_COLORS: Record<string, string> = {
  pending: 'var(--c-neutral)',
  running: 'var(--c-info)',
  completed: 'var(--c-positive)',
  failed: 'var(--c-danger)',
  cancelled: 'var(--c-neutral)',
  budget_exceeded: 'var(--c-warn)',
}
const statusMeta = computed(() => {
  const status = run.value?.status || ''
  const known = Object.prototype.hasOwnProperty.call(RUN_STATUS_COLORS, status)
  return {
    // Unknown statuses read as queued, as before.
    label: t(`tickets.runStatus.${known ? status : 'pending'}`),
    color: known ? RUN_STATUS_COLORS[status] : RUN_STATUS_COLORS.pending,
  }
})

// "What the AI is doing now": the newest event, phrased for humans.
const tickerLine = computed(() => {
  if (!isActive.value) return null
  const events = props.investigation.events
  const latest = events[events.length - 1]
  if (!latest) return t('tickets.investigation.starting')
  if (latest.event_type === 'phase') return latest.label
  return t('tickets.investigation.querying', {
    connector: latest.connector_name || t('tickets.investigation.connector'),
    tool: latest.tool_name,
  })
})

const toolCallCount = computed(
  () => props.investigation.events.filter((e) => e.event_type === 'tool_call').length,
)

// Compact token total for the run header, e.g. "1.2k tokens". Only shown once
// the run has recorded usage.
const tokenLabel = computed(() => {
  const total = (run.value?.input_tokens || 0) + (run.value?.output_tokens || 0)
  if (!total) return ''
  return total >= 1000
    ? t('tickets.investigation.tokensK', { value: formatNumber(total / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })
    : t('tickets.investigation.tokens', { count: formatNumber(total) })
})

// How many of the run's tool calls failed. Surfaced because a verdict resting
// on failed queries is worth nothing, however confident it reads (#318).
const erroredCalls = computed(() => run.value?.connector_status?.tool_calls_failed || 0)
const totalCalls = computed(() => run.value?.connector_status?.tool_calls || 0)
const allCallsFailed = computed(() => totalCalls.value > 0 && erroredCalls.value === totalCalls.value)

// A run that finished with fewer MCP connectors than configured produced its
// answer without the evidence those tools were meant to gather. So did a run
// whose connectors all came up but whose tools the provider refused — that one
// reports every connector loaded, so it needs its own check (#303).
const connectorWarning = computed(() => {
  const status = run.value?.connector_status
  if (!status) return null
  const missingConnectors = status.loaded < status.configured
  const refusedTools = !!status.provider_errors?.length
  // A connector can come up, load its tools, and then error on every query.
  // That reports loaded === configured with no provider errors, so it needs
  // its own check or the run renders as healthy (#318).
  if (!missingConnectors && !refusedTools && !erroredCalls.value) return null
  return status
})
</script>

<template>
  <div v-if="run" class="investigation-panel">
    <div class="panel-head">
      <div class="head-left">
        <span class="panel-title">{{ $t('tickets.investigation.title') }}</span>
        <span class="run-chip" :style="{ color: statusMeta.color, borderColor: statusMeta.color }">
          <span v-if="isActive" class="pulse-dot" :style="{ background: statusMeta.color }"></span>
          {{ statusMeta.label }}
        </span>
      </div>
      <div class="head-meta mono">
        <span>{{ $t('tickets.investigation.hypotheses', { count: investigation.hypotheses.length }, investigation.hypotheses.length) }}</span>
        <span>·</span>
        <span>{{ $t('tickets.investigation.toolCalls', { used: toolCallCount, max: run.max_tool_calls || '—' }) }}</span>
        <span v-if="run.llm_calls">· {{ $t('tickets.investigation.llmCalls', { count: run.llm_calls }, run.llm_calls) }}</span>
        <span v-if="tokenLabel">· {{ tokenLabel }}</span>
        <span v-if="run.model_name">· {{ run.model_name }}</span>
      </div>
    </div>

    <div v-if="tickerLine" class="ticker">
      <span class="ticker-dot"></span>
      {{ tickerLine }}
    </div>

    <div v-if="run.status === 'failed' && run.error" class="run-error">
      {{ run.error }}
    </div>

    <div v-if="connectorWarning" class="connector-warning">
      <div v-if="connectorWarning.loaded < connectorWarning.configured">
        {{ $t('tickets.investigation.partialConnectors', { loaded: connectorWarning.loaded, configured: connectorWarning.configured }, connectorWarning.configured) }}
      </div>
      <div v-else>
        {{ $t('tickets.investigation.toolsUnusable') }}
      </div>
      <ul v-if="connectorWarning.failed.length" class="connector-warning__list">
        <li v-for="f in connectorWarning.failed" :key="f.name">
          <strong>{{ f.name }}</strong>: {{ f.error }}
        </li>
      </ul>
      <ul v-if="connectorWarning.provider_errors?.length" class="connector-warning__list">
        <li v-for="reason in connectorWarning.provider_errors" :key="reason">{{ reason }}</li>
      </ul>
      <div v-if="erroredCalls" class="connector-warning__calls">
        {{ $t('tickets.investigation.callsErrored', { errored: erroredCalls, total: totalCalls }, totalCalls) }}<template
          v-if="allCallsFailed"
        > {{ $t('tickets.investigation.nothingGathered') }}</template>
      </div>
    </div>

    <div v-if="investigation.hypotheses.length" class="hypothesis-list">
      <HypothesisCard
        v-for="hypothesis in investigation.hypotheses"
        :key="hypothesis.id"
        :hypothesis="hypothesis"
        :events="investigation.events"
      />
    </div>
    <p v-else-if="!isActive" class="empty-note">{{ $t('tickets.investigation.noHypotheses') }}</p>

    <div v-if="canReinvestigate" class="panel-foot">
      <button
        v-if="!isNoting"
        class="rerun-btn"
        :disabled="!!reinvestigateBlockedReason"
        :title="reinvestigateBlockedReason || $t('tickets.investigation.rerunTitle')"
        @click="isNoting = true"
      >
        <font-awesome-icon :icon="['fas', 'rotate-right']" />
        {{ $t('tickets.investigation.rerun') }}
      </button>
      <template v-else>
        <InvestigationNoteForm
:placeholder="$t('tickets.investigation.rerunPlaceholder')"
          :submit-label="$t('tickets.investigation.rerunSubmit')"
          @cancel="isNoting = false"
          @submit="submitRerun"
        />
        <p class="rerun-scope">
          {{ $t('tickets.investigation.rerunScope') }}
          <router-link v-if="canEditSettings" to="/settings/ticketing">{{ $t('tickets.settings.title') }}</router-link>
          <span v-else>{{ $t('tickets.settings.title') }}</span>.
        </p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.panel-foot {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--o07);
}
.rerun-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  background: transparent;
  border: 1px solid var(--o12);
  color: var(--text3);
  border-radius: 10px;
  font-size: 12.5px;
  cursor: pointer;
}
.rerun-btn:hover:not(:disabled) {
  color: var(--text);
}
.rerun-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.rerun-scope {
  margin: 8px 0 0;
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.5;
}
.connector-warning__calls {
  margin-top: 6px;
  font-weight: var(--font-weight-semibold);
}
.investigation-panel {
  background: var(--surface);
  border: 1px solid var(--o08);
  border-radius: 15px;
  padding: 16px 18px;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.head-left {
  display: flex;
  align-items: center;
  gap: 10px;
}
.panel-title {
  font-family: var(--font-display);
  font-weight: var(--font-weight-bold);
  font-size: 14.5px;
  color: var(--text);
}
.run-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.04em;
  border: 1px solid;
  padding: 2px 9px;
  border-radius: 20px;
}
.pulse-dot,
.ticker-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  animation: inv-pulse 1.3s ease-in-out infinite;
}
.ticker-dot {
  background: var(--c-info);
  flex-shrink: 0;
}
@keyframes inv-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
.head-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: var(--faint);
}
.mono {
  font-family: var(--font-mono);
}
.ticker {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 12px;
  background: color-mix(in srgb, var(--c-info) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--c-info) 30%, transparent);
  border-radius: 10px;
  font-size: 12px;
  color: var(--text3);
  font-family: var(--font-mono);
}
.run-error {
  margin-top: 12px;
  padding: 9px 12px;
  background: color-mix(in srgb, var(--c-danger) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--c-danger) 35%, transparent);
  border-radius: 10px;
  font-size: 12px;
  color: var(--c-danger);
}
.connector-warning {
  margin-top: 12px;
  padding: 9px 12px;
  background: color-mix(in srgb, var(--c-warn) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--c-warn) 35%, transparent);
  border-radius: 10px;
  font-size: 12px;
  color: var(--c-warn);
}
.connector-warning__list {
  margin: 6px 0 0;
  padding-left: 18px;
}
.connector-warning__list li {
  word-break: break-word;
}
.hypothesis-list {
  margin-top: 13px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.empty-note {
  margin: 12px 0 0;
  font-size: 12.5px;
  color: var(--faint);
}
</style>
