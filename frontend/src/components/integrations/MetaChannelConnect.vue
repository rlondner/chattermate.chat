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
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import channelsService, { type ChannelAccount } from '@/services/channels'
import NoAgentNotice from './NoAgentNotice.vue'
import AgentKnowledgeNotice from './AgentKnowledgeNotice.vue'
import SendProblemGuide from './SendProblemGuide.vue'
import WhatsAppNumberStatus from './WhatsAppNumberStatus.vue'
import MessengerPagePicker from './MessengerPagePicker.vue'
import WhatsAppNumberPicker from './WhatsAppNumberPicker.vue'
import MessengerPageNotice from './MessengerPageNotice.vue'
import MetaOwnAppWebhook from './MetaOwnAppWebhook.vue'
import SignupSteps from './SignupSteps.vue'
import SignupProgress from './SignupProgress.vue'
import { channelLabel } from '@/utils/channelGlyphs'
import type { SignupVariant } from '@/utils/metaSdk'
import { useEnterpriseFeatures } from '@/composables/useEnterpriseFeatures'
import { useMetaSignup } from '@/composables/useMetaSignup'
import { useChannelAgentPicker } from '@/composables/useChannelAgentPicker'
import { channelErrorMessage } from '@/utils/channelErrors'

const { t } = useI18n()

const props = defineProps<{
  channel: 'whatsapp' | 'messenger' | 'instagram'
  existingAccount?: ChannelAccount | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'connected', account: ChannelAccount): void
}>()

// Where the credentials are copied from — linked so it's one click, not a
// hostname to retype.
const META_APPS_URL = 'https://developers.facebook.com/apps/'

// Meta signs your own app's webhooks with its secret: without it a number or
// Page from your app can send but never receives, so it's required.
const APP_SECRET_FIELD = {
  key: 'app_secret', labelKey: 'appSecret', placeholderKey: 'appSecretPlaceholder', secret: true,
} as const
// Per-channel credential fields. The wording (title, intro, labels) is looked up
// by key in `form` below, so it follows the language; the intro carries the
// link as a slot rather than markup.
const META_FORMS = {
  whatsapp: {
    fields: [
      { key: 'phone_number_id', labelKey: 'phoneNumberId', placeholder: '1234567890', secret: false },
      { key: 'access_token', labelKey: 'accessToken', placeholder: 'EAAG…', secret: true },
      { key: 'waba_id', labelKey: 'wabaId', placeholderKey: 'wabaIdPlaceholder', secret: false, optional: true },
      APP_SECRET_FIELD,
    ],
  },
  messenger: {
    fields: [
      { key: 'page_id', labelKey: 'pageId', placeholder: '1234567890', secret: false },
      { key: 'page_access_token', labelKey: 'pageAccessToken', placeholder: 'EAAG…', secret: true },
      APP_SECRET_FIELD,
    ],
  },
  instagram: {
    fields: [
      { key: 'ig_id', labelKey: 'igId', placeholder: '17841400000000000', secret: false },
      { key: 'page_access_token', labelKey: 'linkedPageAccessToken', placeholder: 'EAAG…', secret: true },
      APP_SECRET_FIELD,
    ],
  },
} as const

const formDef = computed(() => META_FORMS[props.channel])
const formTitle = computed(() => t(`integrations.meta.title.${props.channel}`))
// Reconnecting an account that isn't from the customer's own app (one-click
// signup): its token is ChatterMate's, so there's no secret of theirs to enter.
// Own-app accounts carry their webhook address, so they're the ones without it.
const secretOptional = Boolean(props.existingAccount && !props.existingAccount.webhook_url)
const fields = computed(() => formDef.value.fields.map(def => {
  const field = {
    key: def.key,
    label: t(`integrations.meta.field.${def.labelKey}`),
    placeholder: 'placeholderKey' in def ? t(`integrations.meta.field.${def.placeholderKey}`) : def.placeholder,
    secret: def.secret,
    optional: 'optional' in def ? def.optional : false,
  }
  return def.key === APP_SECRET_FIELD.key && secretOptional
    ? { ...field, label: t('integrations.meta.field.appSecretOptional'), optional: true }
    : field
}))
const values = ref<Record<string, string>>({})
const connecting = ref(false)
const account = ref<ChannelAccount | null>(props.existingAccount ?? null)

const { enterpriseComponent, hasEnterpriseModule, moduleImports } = useEnterpriseFeatures()
const WhatsAppPhoneAppSignup = enterpriseComponent(moduleImports.whatsappPhoneAppSignup)
const WhatsAppPhoneAppSettings = enterpriseComponent(moduleImports.whatsappPhoneAppSettings)

// Expired access comes first: until it's reconnected nothing else can be
// checked. Otherwise a number Meta won't let send shows how to fix that.
const accessExpired = computed(() => !!account.value?.needs_reconnect)
const sendAdvice = computed(() =>
  accessExpired.value ? null : account.value?.send_problem_advice ?? null)

const { agents, selectedAgentId, leaveLabel } = useChannelAgentPicker(account)
const savingAgent = ref(false)

// The three one-click logins live in their own composable; this component owns
// the manual credentials form and agent assignment.
const {
  checkSignup,
  signupChecked,
  signupEnabled,
  signingUp,
  finishingConnection,
  steps: signupSteps,
  currentStep: signupStep,
  showManualForm,
  signupPages,
  signupNotice,
  signupError,
  resuming,
  resumingVariant,
  chooseVariant: chooseSignupVariant,
  connectingPage,
  numberChoice,
  connectingNumber,
  onNumberSelected,
  copy: signupCopy,
  startSignup,
  canGoBack,
  goBack,
  startBusinessSignup,
  canUseBusinessLogin,
  onPageSelected,
} = useMetaSignup({
  channel: props.channel,
  existingAccount: props.existingAccount,
  onConnected: (connected) => { account.value = connected },
})
// A login that came back while the page wasn't listening is finished on the signup pane
if (resuming) account.value = null

// Opening a connected number reads what Meta says about it now (a name
// approved, a card added since): best effort, the stored status shows meanwhile
onMounted(async () => {
  const existing = props.existingAccount
  if (props.channel !== 'whatsapp' || !existing) return
  try {
    const fresh = await channelsService.refreshNumberStatus(existing.id)
    if (account.value?.id === fresh.id) account.value = fresh
  } catch (error) {
    console.warn('Could not refresh the number status:', error)
  }
})

const connect = async () => {
  const missing = fields.value.filter(f => !f.optional && !values.value[f.key]?.trim())
  if (missing.length > 0) {
    toast.error(t('integrations.common.fillIn', { fields: missing.map(f => f.label).join(', ') }))
    return
  }
  try {
    connecting.value = true
    const payload: any = Object.fromEntries(
      fields.value
        .map(f => [f.key, values.value[f.key]?.trim()])
        .filter(([, v]) => v)
    )
    if (props.channel === 'whatsapp') {
      account.value = await channelsService.connectWhatsApp(payload)
    } else if (props.channel === 'messenger') {
      account.value = await channelsService.connectMessenger(payload)
    } else {
      account.value = await channelsService.connectInstagram(payload)
    }
    toast.success(t('integrations.signup.toast.connected', {
      name: account.value.display_name || t(`integrations.channelNames.${props.channel}`),
    }))
  } catch (error: any) {
    toast.error(channelErrorMessage(error, 'errors.fallback.connectChannel', { channel: props.channel }))
  } finally {
    connecting.value = false
  }
}

// Back to step 1, offering one-click when this deployment has it: a number
// from one-click signup has no app secret to enter in the manual form.
const reconnect = () => {
  account.value = null
  void checkSignup()
}

// A number on the owner's phone is reconnected another way than the ordinary
// one, so the button waits to hear which
const variantPending = ref(hasEnterpriseModule && (!!props.existingAccount?.phone_app || resumingVariant))
const chooseVariant = (variant: SignupVariant | null) => {
  chooseSignupVariant(variant)
  variantPending.value = false
}

const saveAgent = async () => {
  if (!account.value || !selectedAgentId.value) return
  try {
    savingAgent.value = true
    const updated = await channelsService.setAccountAgent(account.value.id, selectedAgentId.value)
    toast.success(t('integrations.common.agentAssignedChannelLive'))
    emit('connected', updated)
  } catch (error: any) {
    toast.error(channelErrorMessage(error, 'errors.fallback.assignAgent'))
  } finally {
    savingAgent.value = false
  }
}
</script>

<template>
  <div class="meta-modal" @click.self="emit('close')">
    <div class="meta-modal-content" role="dialog" aria-modal="true" :aria-label="formTitle">
      <div class="meta-modal-header">
        <h3>{{ formTitle }}</h3>
        <button class="meta-close-btn" :aria-label="t('integrations.common.close')" @click="emit('close')">×</button>
      </div>

      <!-- Step 1: credentials -->
      <div v-if="!account" class="meta-modal-body">
        <!-- Login for Business can grant several accounts at once; the customer
             picks which one this channel answers. -->
        <MessengerPageNotice
          v-if="signupNotice"
          class="meta-page-notice"
          :notice="signupNotice"
          :can-use-business-login="canUseBusinessLogin"
          :busy="signingUp"
          @business-login="startBusinessSignup"
        />
        <MessengerPagePicker
          v-if="signupPages.length"
          :pages="signupPages"
          :connecting="connectingPage"
          @select="onPageSelected"
        />
        <WhatsAppNumberPicker
          v-else-if="numberChoice"
          :numbers="numberChoice.numbers"
          :connecting="connectingNumber"
          @select="onNumberSelected"
        />

        <!-- Until we know whether one-click is offered, neither form: showing
             the manual one first makes it flash before one-click replaces it. -->
        <div v-else-if="!signupChecked" class="meta-signup-checking" role="status" :aria-label="t('integrations.common.loading')">
          <font-awesome-icon icon="fa-solid fa-spinner" spin />
        </div>

        <!-- One-click signup under ChatterMate's Meta app; the manual form
             stays available for anyone who already has their own credentials. -->
        <div v-else-if="signupEnabled && !showManualForm" class="meta-signup">
          <!-- While Meta's window is open: what is happening, and the way back -->
          <SignupProgress
            v-if="signingUp"
            :label="channelLabel(channel)"
            :steps="signupSteps"
            :current="signupStep"
            :finishing="finishingConnection"
          >
            <button v-if="canGoBack" class="meta-btn meta-signup-back" @click="goBack">{{ t('integrations.common.back') }}</button>
          </SignupProgress>
          <!-- Hidden, not removed, while it runs: the number's choice is part of the signup -->
          <div v-show="!signingUp" class="meta-signup-start">
            <p class="meta-intro">{{ signupCopy.intro }}</p>
            <component
              :is="WhatsAppPhoneAppSignup"
              v-if="channel === 'whatsapp'"
              :account="existingAccount ?? null"
              :busy="signingUp"
              @variant="chooseVariant"
            />
            <!-- Read before Meta's window takes the screen (WhatsApp's last page needs its button) -->
            <SignupSteps :steps="signupSteps" :current="signupStep" :title="t('integrations.signup.howItWorks')" />
            <p v-if="signupError" class="meta-signup-error" role="alert">{{ signupError }}</p>
            <!-- The notice's business login is the way forward, so this steps back -->
            <button
              class="meta-btn meta-signup-btn"
              :class="{ 'meta-btn-primary': !(signupNotice && canUseBusinessLogin) }"
              :disabled="signingUp || variantPending"
              @click="startSignup"
            >
              {{ signupCopy.cta }}
            </button>
            <button class="meta-link-btn" @click="showManualForm = true">
              {{ t('integrations.signup.manual') }}
            </button>
          </div>
        </div>

        <template v-else>
        <p class="meta-intro">
          <i18n-t :keypath="`integrations.meta.intro.${channel}`" scope="global">
            <template #link>
              <a
                :href="META_APPS_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="meta-intro-link"
              >developers.facebook.com</a>
            </template>
          </i18n-t>
        </p>
        <div v-for="field in fields" :key="field.key" class="meta-field">
          <label class="meta-label" :for="`meta-${field.key}`">{{ field.label }}</label>
          <input
            :id="`meta-${field.key}`"
            v-model="values[field.key]"
            :type="field.secret ? 'password' : 'text'"
            class="meta-input"
            :placeholder="field.placeholder"
            :name="`meta-${channel}-${field.key}`"
            :autocomplete="field.secret ? 'new-password' : 'off'"
          />
        </div>
        <div class="meta-actions">
          <button class="meta-btn meta-btn-secondary" @click="emit('close')">{{ t('integrations.common.cancel') }}</button>
          <button class="meta-btn meta-btn-primary" :disabled="connecting" @click="connect">
            {{ connecting ? t('integrations.common.connecting') : t('integrations.common.connect') }}
          </button>
        </div>
        </template>
      </div>

      <!-- Step 2: route to an agent -->
      <div v-else class="meta-modal-body">
        <div v-if="accessExpired" class="meta-reconnect">
          <p class="meta-reconnect-text">{{ t('integrations.meta.accessExpired') }}</p>
          <button class="meta-btn meta-btn-primary" @click="reconnect">{{ t('integrations.common.reconnect') }}</button>
        </div>
        <SendProblemGuide
          v-else-if="sendAdvice"
          class="meta-send-problem"
          :advice="sendAdvice"
          can-reconnect
          @reconnect="reconnect"
        />
        <p class="meta-intro">
          <i18n-t keypath="integrations.common.isConnected" scope="global">
            <template #name><strong>{{ account.display_name }}</strong></template>
          </i18n-t>
        </p>
        <WhatsAppNumberStatus v-if="account.number_status" :status="account.number_status" />
        <component :is="WhatsAppPhoneAppSettings" v-if="account.phone_app" :account="account" />
        <MetaOwnAppWebhook v-if="account.webhook_url && account.webhook_verify_token" :account="account" />
        <NoAgentNotice v-if="!account.agent_id" />
        <p class="meta-intro">{{ t('integrations.common.chooseAgentForMessages') }}</p>
        <label class="meta-label" for="meta-agent">{{ t('integrations.common.aiAgent') }}</label>
        <select id="meta-agent" v-model="selectedAgentId" class="meta-input">
          <option v-for="agent in agents" :key="String(agent.id)" :value="String(agent.id)">
            {{ agent.display_name || agent.name }}
          </option>
        </select>
        <AgentKnowledgeNotice v-if="selectedAgentId" :agent-id="selectedAgentId" />
        <div class="meta-actions">
          <button class="meta-btn meta-btn-secondary" @click="emit('connected', account)">
            {{ leaveLabel }}
          </button>
          <button class="meta-btn meta-btn-primary" :disabled="savingAgent || !selectedAgentId" @click="saveAgent">
            {{ savingAgent ? t('integrations.common.saving') : t('integrations.common.assignAgent') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.meta-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.meta-modal-content {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg, 12px);
  width: min(460px, calc(100vw - 32px));
  /* The fix for a blocked number can be long: scroll rather than overflow */
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  padding: 24px;
}

.meta-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.meta-modal-header h3 {
  margin: 0;
  font-family: var(--font-display);
}

.meta-close-btn {
  background: none;
  border: none;
  font-size: 22px;
  cursor: pointer;
  color: var(--muted);
}

.meta-send-problem {
  margin: 0 0 16px;
}

.meta-reconnect {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 16px;
  padding: 12px;
  border-radius: var(--radius-md, 8px);
  background: var(--error-bg);
}

.meta-reconnect-text {
  margin: 0;
  flex: 1;
  color: var(--error-color);
  font-size: 14px;
  line-height: 1.5;
}

.meta-intro {
  margin: 0 0 16px;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.6;
}

.meta-intro-link {
  /* --accent-ink, not --accent-solid: the latter is the lime fill and stays
     lime in both themes, which is unreadable as text on a light background. */
  color: var(--accent-ink);
  text-decoration: underline;
  font-weight: 600;
}

.meta-intro-link:hover {
  text-decoration: none;
}

.meta-field {
  margin-bottom: 12px;
}

.meta-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.meta-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-btn, 8px);
  background: var(--background-soft);
  color: inherit;
  font-size: 14px;
}

.meta-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

.meta-btn {
  padding: 9px 16px;
  border-radius: var(--radius-btn, 8px);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--border-color);
  background: var(--background-soft);
  color: inherit;
}

.meta-btn-primary {
  background: var(--accent-solid);
  color: var(--on-accent-solid);
  border-color: transparent;
}

.meta-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.meta-signup,
.meta-signup-start {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}

.meta-signup-start .meta-intro {
  margin: 0;
}

.meta-page-notice {
  margin-bottom: 12px;
}

.meta-signup-checking {
  display: flex;
  justify-content: center;
  padding: 24px 0;
  color: var(--text-muted);
}

.meta-signup-error {
  margin: 0;
  padding: 12px;
  border-radius: var(--radius-md, 8px);
  background: var(--error-bg);
  color: var(--error-color);
  font-size: 14px;
  line-height: 1.5;
}

.meta-signup-btn,
.meta-signup-back {
  width: 100%;
  padding: 12px;
}

.meta-link-btn {
  background: none;
  border: none;
  color: var(--muted);
  font-size: 13px;
  cursor: pointer;
  text-decoration: underline;
  padding: 4px;
}

.meta-link-btn:hover {
  color: inherit;
}
</style>
