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
/** Where users drop off in one journey, and who is stuck on a step. */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { journeysService } from '@/services/journeys'
import { apiErrorMessage } from '@/i18n/apiErrors'
import { formatRelative } from '@/i18n/format'
import type { Funnel, Journey, StuckUser } from '@/types/journeys'
import { formatDuration } from './journeyModel'

const { t } = useI18n()
const props = defineProps<{ agentId: string; journey: Journey }>()
const emit = defineEmits<{ (e: 'back'): void; (e: 'openStep', stepId: string): void }>()

const DAY_OPTIONS = [7, 30, 90]
const days = ref(30)
const funnel = ref<Funnel | null>(null)
const error = ref<string | null>(null)
const stuckStep = ref<string | null>(null)
const stuck = ref<StuckUser[]>([])

async function load() {
  error.value = null
  try {
    funnel.value = await journeysService.funnel(props.agentId, props.journey.id, days.value)
  } catch (e) {
    error.value = apiErrorMessage(e, 'errors.fallback.loadFunnel')
  }
}
onMounted(load)
watch(days, load)

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

/** The step that loses the most users, to point at. */
const worst = computed(() => {
  const steps = funnel.value?.steps ?? []
  const ranked = [...steps].filter((s) => s.reached).sort((a, b) => b.dropped / b.reached - a.dropped / a.reached)
  return ranked[0] && ranked[0].dropped ? ranked[0].step_id : null
})

async function showStuck(stepId: string) {
  stuckStep.value = stepId
  stuck.value = []
  try {
    const users = await journeysService.stuckUsers(props.agentId, props.journey.id, stepId)
    // Another step was picked while this one loaded.
    if (stuckStep.value === stepId) stuck.value = users
  } catch {
    if (stuckStep.value === stepId) error.value = apiErrorMessage(null, 'errors.fallback.loadStuck')
  }
}

async function downloadCsv() {
  if (!stuckStep.value) return
  const blob = await journeysService.stuckUsersCsv(props.agentId, props.journey.id, stuckStep.value)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${props.journey.key}-${stuckStep.value}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="funnel">
    <header class="head">
      <button type="button" class="btn ghost" @click="emit('back')">{{ t('agentActions.journeys.funnel.back') }}</button>
      <h3>{{ journey.name }}</h3>
      <span class="spacer"></span>
      <select v-model.number="days" class="input days" :aria-label="t('agentActions.journeys.funnel.period')">
        <option v-for="d in DAY_OPTIONS" :key="d" :value="d">{{ t('agentActions.journeys.funnel.lastDays', { d: d }) }}</option>
      </select>
    </header>

    <p v-if="error" class="error">{{ error }}</p>
    <template v-else-if="funnel">
      <div class="kpis">
        <div class="kpi" role="group" :aria-label="t('agentActions.journeys.funnel.started')"><span>{{ t('agentActions.journeys.funnel.started') }}</span><b>{{ funnel.started }}</b></div>
        <div class="kpi" role="group" :aria-label="t('agentActions.journeys.funnel.finishedAll')"><span>{{ t('agentActions.journeys.funnel.finishedAll') }}</span><b>{{ funnel.finished }}</b><small>{{ t('agentActions.journeys.funnel.ofStarted', { pct: percent(funnel.finished, funnel.started) }) }}</small></div>
        <div class="kpi" role="group" :aria-label="t('agentActions.journeys.funnel.goalReached')"><span>{{ t('agentActions.journeys.funnel.goalReached') }}</span><b>{{ funnel.goal_reached }}</b><small>{{ journey.goal_event || t('agentActions.journeys.funnel.noGoal') }}</small></div>
        <div class="kpi" role="group" :aria-label="t('agentActions.journeys.funnel.median')"><span>{{ t('agentActions.journeys.funnel.median') }}</span><b>{{ formatDuration(funnel.median_seconds_to_finish) }}</b></div>
      </div>

      <table class="table">
        <thead>
          <tr><th>{{ t('agentActions.journeys.funnel.step') }}</th><th>{{ t('agentActions.journeys.funnel.reachedDone') }}</th><th class="num">{{ t('agentActions.journeys.funnel.reached') }}</th><th class="num">{{ t('agentActions.journeys.funnel.done') }}</th><th class="num">{{ t('agentActions.journeys.funnel.dropoff') }}</th><th class="num">{{ t('agentActions.journeys.funnel.medianTime') }}</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="step in funnel.steps" :key="step.step_id" :class="{ worst: step.step_id === worst }">
            <td><button type="button" class="link" @click="emit('openStep', step.step_id)">{{ step.title }}</button>
              <span v-if="step.step_id === worst" class="worst-tag">{{ t('agentActions.journeys.funnel.mostLost') }}</span></td>
            <td>
              <div class="bar" role="img" :aria-label="t('agentActions.journeys.funnel.doneOf', { done: step.done, reached: step.reached })">
                <span class="reach" :style="{ width: percent(step.reached, funnel.started) + '%' }"></span>
                <span class="done" :style="{ width: percent(step.done, funnel.started) + '%' }"></span>
              </div>
            </td>
            <td class="num">{{ step.reached }}</td>
            <td class="num">{{ step.done }}</td>
            <td class="num">{{ percent(step.dropped, step.reached) }}%</td>
            <td class="num">{{ formatDuration(step.median_seconds) }}</td>
            <td><button v-if="step.dropped" type="button" class="link" @click="showStuck(step.step_id)">{{ t('agentActions.journeys.funnel.whoStuck') }}</button></td>
          </tr>
        </tbody>
      </table>
      <p class="hint">{{ t('agentActions.journeys.funnel.note') }}</p>

      <section v-if="stuckStep" class="stuck" :aria-label="t('agentActions.journeys.funnel.stuckAria')">
        <div class="stuck-head">
          <h4>{{ t('agentActions.journeys.funnel.stuckHead', { count: stuck.length }) }}</h4>
          <button type="button" class="btn" :disabled="!stuck.length" @click="downloadCsv">{{ t('agentActions.journeys.funnel.csv') }}</button>
        </div>
        <p v-if="!stuck.length" class="hint">{{ t('agentActions.journeys.funnel.nobody') }}</p>
        <ul v-else>
          <li v-for="user in stuck" :key="user.customer_id">
            <span>{{ user.name || user.email || t('agentActions.journeys.funnel.anonymous') }}</span>
            <span class="muted">{{ user.email }}</span>
            <span class="muted">{{ t('agentActions.journeys.funnel.lastSeen', { when: formatRelative(user.last_seen_at) }) }}</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped src="../actions/actions.css"></style>
<style scoped>
.funnel { display: flex; flex-direction: column; gap: 16px; }
.head { display: flex; align-items: center; gap: 10px; }
.head h3 { margin: 0; font-size: 17px; }
.spacer { flex: 1; }
.days { width: auto; }
.error { color: var(--c-coral); }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.kpi { border: 1px solid var(--border-color); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px; font-size: 12.5px; color: var(--muted); }
.kpi b { font-size: 24px; color: var(--text); }
.kpi small { color: var(--muted2); }
.table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.table th { text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted2); padding: 8px; }
.table td { padding: 10px 8px; border-top: 1px solid var(--o06); }
.table .num { text-align: right; font-family: var(--font-mono); }
tr.worst { background: var(--coral-bg); }
.worst-tag { margin-left: 6px; font-size: 10.5px; font-weight: 700; text-transform: uppercase; color: var(--c-coral); }
.bar { position: relative; height: 16px; min-width: 120px; }
.bar span { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 5px; }
.reach { background: var(--o08); }
.done { background: var(--accent-solid); opacity: 0.85; }
.link { background: none; border: none; padding: 0; color: var(--accent-ink); cursor: pointer; font: inherit; }
.hint { margin: 0; font-size: 12.5px; color: var(--muted2); }
.stuck { border: 1px solid var(--border-color); border-radius: 14px; padding: 14px 16px; }
.stuck-head { display: flex; align-items: center; justify-content: space-between; }
.stuck h4 { margin: 0; }
.stuck ul { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.stuck li { display: flex; gap: 12px; font-size: 13px; flex-wrap: wrap; }
.muted { color: var(--muted2); }
@media (max-width: 768px) {
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .table th:nth-child(2), .table td:nth-child(2) { display: none; }
}
</style>
