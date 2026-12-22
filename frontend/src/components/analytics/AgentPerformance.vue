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

<template>
  <div class="agent-performance-container">
    <div v-if="error" class="error-state">
      {{ error }}
    </div>

    <div v-else-if="isLoading" class="loading-state">
      {{ t('analytics.agents.loading') }}
    </div>

    <div v-else class="agent-performance-tabs">
      <div class="tab-buttons">
        <button 
          :class="{ active: activeTab === 'bot' }"
          @click="activeTab = 'bot'"
        >
          {{ t('analytics.agents.botTab') }}
        </button>
        <button 
          :class="{ active: activeTab === 'human' }"
          @click="activeTab = 'human'"
        >
          {{ t('analytics.agents.humanTab') }}
        </button>
      </div>

      <div class="tab-content">
        <!-- Bot Agents Tab -->
        <div v-if="activeTab === 'bot'" class="agents-table-container">
          <div v-if="!performanceData?.bot_agents?.length" class="no-data">
            {{ t('analytics.agents.noBot') }}
          </div>
          <table v-else class="agents-table">
            <thead>
              <tr>
                <th>{{ t('analytics.agents.name') }}</th>
                <th>{{ t('analytics.agents.totalChats') }}</th>
                <th>{{ t('analytics.agents.closedChats') }}</th>
                <th>{{ t('analytics.agents.closureRate') }}</th>
                <th>{{ t('analytics.agents.avgRating') }}</th>
                <th>{{ t('analytics.agents.ratingCount') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="agent in performanceData.bot_agents" :key="agent.id">
                <td>{{ agent.name }}</td>
                <td>{{ formatNumber(agent.total_chats) }}</td>
                <td>{{ formatNumber(agent.closed_chats) }}</td>
                <td>{{ calculateClosureRate(agent.closed_chats, agent.total_chats) }}</td>
                <td>
                  <div class="rating-display">
                    <span class="stars">
                      <font-awesome-icon v-for="n in 5" :key="n" :class="{ filled: n <= Math.round(agent.avg_rating) }" icon="fa-solid fa-star" />
                    </span>
                    <span class="rating-value">{{ formatNumber(agent.avg_rating, ONE_DECIMAL) }}</span>
                  </div>
                </td>
                <td>{{ formatNumber(agent.rating_count) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Human Agents Tab -->
        <div v-if="activeTab === 'human'" class="agents-table-container">
          <div v-if="!performanceData?.human_agents?.length" class="no-data">
            {{ t('analytics.agents.noHuman') }}
          </div>
          <table v-else class="agents-table">
            <thead>
              <tr>
                <th>{{ t('analytics.agents.name') }}</th>
                <th>{{ t('analytics.agents.totalChats') }}</th>
                <th>{{ t('analytics.agents.closedChats') }}</th>
                <th>{{ t('analytics.agents.closureRate') }}</th>
                <th>{{ t('analytics.agents.avgRating') }}</th>
                <th>{{ t('analytics.agents.ratingCount') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="agent in performanceData.human_agents" :key="agent.id">
                <td>{{ agent.name }}</td>
                <td>{{ formatNumber(agent.total_chats) }}</td>
                <td>{{ formatNumber(agent.closed_chats) }}</td>
                <td>{{ calculateClosureRate(agent.closed_chats, agent.total_chats) }}</td>
                <td>
                  <div class="rating-display">
                    <span class="stars">
                      <font-awesome-icon v-for="n in 5" :key="n" :class="{ filled: n <= Math.round(agent.avg_rating) }" icon="fa-solid fa-star" />
                    </span>
                    <span class="rating-value">{{ formatNumber(agent.avg_rating, ONE_DECIMAL) }}</span>
                  </div>
                </td>
                <td>{{ formatNumber(agent.rating_count) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage } from '@/i18n/apiErrors'
import { formatNumber } from '@/i18n/format'
import { ref, onMounted, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import api from '@/services/api'

interface AgentData {
  id: string
  name: string
  total_chats: number
  closed_chats: number
  avg_rating: number
  rating_count: number
}

interface PerformanceData {
  bot_agents: AgentData[]
  human_agents: AgentData[]
  time_range: string
}

const props = defineProps<{
  timeRange: string
}>()

const emit = defineEmits<{
  (e: 'time-range-change', range: string): void
}>()

const { t } = useI18n()
const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 }
const isLoading = ref(true)
// The failure is kept, not its text, so the message follows a language switch.
const loadError = ref<unknown>(null)
const hasLoadError = ref(false)
const error = computed(() =>
  hasLoadError.value ? apiErrorMessage(loadError.value, 'errors.fallback.fetchAgentPerformance') : null,
)
const activeTab = ref('bot')
const performanceData = ref<PerformanceData | null>(null)

const calculateClosureRate = (closed: number, total: number): string => {
  const rate = total ? closed / total : 0
  return formatNumber(rate, { style: 'percent', ...ONE_DECIMAL })
}

const fetchPerformanceData = async () => {
  try {
    isLoading.value = true
    hasLoadError.value = false
    const response = await api.get('/analytics/agent-performance', {
      params: { time_range: props.timeRange }
    })
    performanceData.value = response.data
  } catch (err: any) {
    loadError.value = err
    hasLoadError.value = true
  } finally {
    isLoading.value = false
  }
}

// Watch for time range changes from parent
watch(() => props.timeRange, (newRange) => {
  fetchPerformanceData()
})

onMounted(() => {
  fetchPerformanceData()
})
</script>

<style scoped>
.agent-performance-container {
  padding: var(--space-lg);
}

.agent-performance-tabs {
  background: var(--background-soft);
  border-radius: var(--radius-lg);
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}

.tab-buttons {
  display: flex;
  border-bottom: 1px solid var(--border-color);
}

.tab-buttons button {
  padding: var(--space-md) var(--space-lg);
  background: none;
  border: none;
  cursor: pointer;
  font-size: var(--text-md);
  color: var(--text-muted);
  transition: all var(--transition-fast);
  position: relative;
}

.tab-buttons button.active {
  color: var(--primary-color);
  font-weight: 600;
}

.tab-buttons button.active::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--accent-solid);
}

.tab-content {
  padding: var(--space-lg);
}

.agents-table-container {
  overflow-x: auto;
}

.agents-table {
  width: 100%;
  border-collapse: collapse;
}

.agents-table th,
.agents-table td {
  padding: var(--space-md);
  text-align: left;
  border-bottom: 1px solid var(--border-color);
}

.agents-table th {
  font-weight: 600;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.agents-table td {
  font-size: var(--text-md);
}

.rating-display {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.stars {
  display: flex;
  gap: 2px;
}

.stars svg {
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.stars svg.filled {
  color: #FFD700;
}

.rating-value {
  font-weight: 600;
}

.error-state {
  background-color: var(--error-color);
  color: white;
  padding: var(--space-md);
  border-radius: var(--radius-md);
  margin-bottom: var(--space-lg);
}

.loading-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  color: var(--text-secondary);
}

.no-data {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 200px;
  color: var(--text-muted);
  font-size: var(--text-md);
}
</style> 