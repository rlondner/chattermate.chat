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
import { apiErrorMessage } from '@/i18n/apiErrors'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import channelsService, { type ChannelAccount } from '@/services/channels'
import NoAgentNotice from './NoAgentNotice.vue'
import AgentKnowledgeNotice from './AgentKnowledgeNotice.vue'
import { useChannelAgentPicker } from '@/composables/useChannelAgentPicker'

const { t } = useI18n()

const props = defineProps<{
  existingAccount?: ChannelAccount | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'connected', account: ChannelAccount): void
}>()

const botToken = ref('')
const connecting = ref(false)
const account = ref<ChannelAccount | null>(props.existingAccount ?? null)

const { agents, selectedAgentId, leaveLabel } = useChannelAgentPicker(account)
const savingAgent = ref(false)

const connect = async () => {
  if (!botToken.value.trim()) {
    toast.error(t('integrations.telegram.pasteToken', { botfather: '@BotFather' }))
    return
  }
  try {
    connecting.value = true
    account.value = await channelsService.connectTelegram(botToken.value.trim())
    toast.success(t('integrations.signup.toast.connected', {
      name: account.value.display_name || t('integrations.channelNames.telegram'),
    }))
  } catch (error: any) {
    const detail = apiErrorMessage(error, 'errors.fallback.connectTelegram')
    toast.error(detail)
  } finally {
    connecting.value = false
  }
}

const saveAgent = async () => {
  if (!account.value || !selectedAgentId.value) return
  try {
    savingAgent.value = true
    const updated = await channelsService.setAccountAgent(account.value.id, selectedAgentId.value)
    toast.success(t('integrations.telegram.agentLive'))
    emit('connected', updated)
  } catch (error: any) {
    toast.error(apiErrorMessage(error, 'errors.fallback.assignAgent'))
  } finally {
    savingAgent.value = false
  }
}
</script>

<template>
  <div class="tg-modal" @click.self="emit('close')">
    <div class="tg-modal-content">
      <div class="tg-modal-header">
        <h3>{{ t('integrations.telegram.title') }}</h3>
        <button class="tg-close-btn" @click="emit('close')">×</button>
      </div>

      <!-- Step 1: bot token -->
      <div v-if="!account" class="tg-modal-body">
        <ol class="tg-steps">
          <li>
            <i18n-t keypath="integrations.telegram.step1" scope="global">
              <template #botfather><strong>@BotFather</strong></template>
              <template #command><code>/newbot</code></template>
            </i18n-t>
          </li>
          <li>{{ t('integrations.telegram.step2') }}</li>
          <li>{{ t('integrations.telegram.step3') }}</li>
        </ol>
        <label class="tg-label" for="tg-token">{{ t('integrations.telegram.botToken') }}</label>
        <input
          id="tg-token"
          v-model="botToken"
          type="password"
          class="tg-input"
          placeholder="123456789:AAF…"
          name="tg-bot-token"
          autocomplete="new-password"
          @keyup.enter="connect"
        />
        <div class="tg-actions">
          <button class="tg-btn tg-btn-secondary" @click="emit('close')">{{ t('integrations.common.cancel') }}</button>
          <button class="tg-btn tg-btn-primary" :disabled="connecting" @click="connect">
            {{ connecting ? t('integrations.common.connecting') : t('integrations.common.connect') }}
          </button>
        </div>
      </div>

      <!-- Step 2: route to an agent -->
      <div v-else class="tg-modal-body">
        <div v-if="account.needs_reconnect" class="tg-reconnect" data-testid="telegram-reconnect">
          <p>{{ t('integrations.telegram.reconnectNote') }}</p>
          <button class="tg-btn tg-btn-primary" @click="account = null">{{ t('integrations.common.reconnect') }}</button>
        </div>
        <p class="tg-connected-note">
          <i18n-t keypath="integrations.telegram.connectedChoose" scope="global">
            <template #name><strong>{{ account.display_name }}</strong></template>
          </i18n-t>
        </p>
        <NoAgentNotice v-if="!account.agent_id" />
        <label class="tg-label" for="tg-agent">{{ t('integrations.common.aiAgent') }}</label>
        <select id="tg-agent" v-model="selectedAgentId" class="tg-input">
          <option v-for="agent in agents" :key="String(agent.id)" :value="String(agent.id)">
            {{ agent.display_name || agent.name }}
          </option>
        </select>
        <AgentKnowledgeNotice v-if="selectedAgentId" :agent-id="selectedAgentId" />
        <div class="tg-actions">
          <button class="tg-btn tg-btn-secondary" @click="emit('connected', account)">{{ leaveLabel }}</button>
          <button class="tg-btn tg-btn-primary" :disabled="savingAgent || !selectedAgentId" @click="saveAgent">
            {{ savingAgent ? t('integrations.common.saving') : t('integrations.common.assignAgent') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tg-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.tg-modal-content {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg, 12px);
  width: min(440px, calc(100vw - 32px));
  padding: 24px;
}

.tg-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.tg-modal-header h3 {
  margin: 0;
  font-family: var(--font-display);
}

.tg-close-btn {
  background: none;
  border: none;
  font-size: 22px;
  cursor: pointer;
  color: var(--muted);
}

.tg-steps {
  margin: 0 0 16px;
  padding-left: 20px;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.7;
}

.tg-steps code {
  font-family: var(--font-mono);
  background: var(--background-mute);
  padding: 1px 5px;
  border-radius: 4px;
}

.tg-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.tg-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-btn, 8px);
  background: var(--background-soft);
  color: inherit;
  font-size: 14px;
}

.tg-connected-note {
  margin: 0 0 16px;
  color: var(--muted);
  font-size: 14px;
}

.tg-reconnect {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 16px;
  padding: 12px;
  border-radius: var(--radius-md, 8px);
  background: var(--error-bg);
}

.tg-reconnect p {
  margin: 0;
  flex: 1;
  color: var(--error-color);
  font-size: 14px;
  line-height: 1.5;
}

.tg-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

.tg-btn {
  padding: 9px 16px;
  border-radius: var(--radius-btn, 8px);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--border-color);
  background: var(--background-soft);
  color: inherit;
}

.tg-btn-primary {
  background: var(--accent-solid);
  color: var(--on-accent-solid);
  border-color: transparent;
}

.tg-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
