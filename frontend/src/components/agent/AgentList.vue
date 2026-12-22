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

import type { Agent } from '@/types/agent';
import { agentStatusToast } from '@/utils/agentStatus'
import { useI18n } from 'vue-i18n'
import type { Widget } from '@/types/widget';
import { resolveUploadUrl } from '@/config/api'
import { WIDGET_INSTALL_GUIDE_URL } from '@/config/docs'
import { resolveOrbStyle } from '@/utils/orb'
import { useAgentStorage, useSubscriptionStorage } from '@/utils/storage'
import { onMounted, onUnmounted, ref, computed } from 'vue';
import { agentService } from '@/services/agent'
import { permissionChecks } from '@/utils/permissions'
import AgentDetail from './AgentDetail.vue'
import CreateAgentModal from './CreateAgentModal.vue'
import DeleteAgentModal from './DeleteAgentModal.vue'
import { apiErrorMessage } from '@/i18n/apiErrors'
import UpgradeModal from '@/components/common/UpgradeModal.vue'
import { widgetService } from '@/services/widget'
import { toast } from 'vue-sonner'
import { useEnterpriseFeatures } from '@/composables/useEnterpriseFeatures'
import { buildWidgetEmbed } from '@/utils/widgetEmbed'
import { AGENT_CHANGED_EVENT } from '@/utils/setupEvents'
import { useOnboardingState } from '@/composables/useOnboardingState'
import { userService } from '@/services/user'

const { t } = useI18n()
const agentStorage = useAgentStorage()
const subscriptionStorage = useSubscriptionStorage()
const { hasEnterpriseModule, enterpriseComponent, moduleImports } = useEnterpriseFeatures()
// With the enterprise module, its setup bar takes the place of this banner
const SetupProgressBar = enterpriseComponent(moduleImports.setupProgressBar)

const agents = ref<Agent[]>([])
const selectedAgent = ref<Agent | null>(null)
const showCreateModal = ref(false)
const showUpgradeModal = ref(false)
const widgetLoadingMap = ref<Record<string, boolean>>({})
const widgetMap = ref<Record<string, Widget | null>>({})
const searchQuery = ref('')

// Per-card kebab menu
const openMenuId = ref<string | null>(null)
const togglingActiveId = ref<string | null>(null)

const toggleMenu = (agentId: string) => {
    openMenuId.value = openMenuId.value === agentId ? null : agentId
}
const closeMenu = () => { openMenuId.value = null }

const toggleAgentActive = async (agent: Agent) => {
    closeMenu()
    togglingActiveId.value = agent.id
    try {
        const updated = await agentService.updateAgent(agent.id, { is_active: !agent.is_active })
        const idx = agents.value.findIndex(a => a.id === agent.id)
        if (idx !== -1) agents.value[idx] = updated
        toast.success(agentStatusToast(updated.is_active))
    } catch (err) {
        console.error('Failed to toggle agent status:', err)
        toast.error(t('agents.list.toast.statusFailed'))
    } finally {
        togglingActiveId.value = null
    }
}

// Duplicate counts against the plan's agent limit, like Create
const duplicatingId = ref<string | null>(null)
const duplicateAgent = async (agent: Agent) => {
    closeMenu()
    if (isAgentCreationLocked.value && hasEnterpriseModule) { showUpgradeModal.value = true; return }
    duplicatingId.value = agent.id
    try {
        const copy = await agentService.duplicateAgent(agent.id)
        await agentService.getOrganizationAgents()
        await refreshAgents()
        toast.success(t('agents.list.toast.created', { name: copy.name }))
    } catch (err) {
        console.error('Failed to duplicate agent:', err)
        toast.error(apiErrorMessage(err, 'errors.fallback.duplicateAgent'))
    } finally {
        duplicatingId.value = null
    }
}

// The org's only agent stays: every surface that answers customers needs one
const agentToDelete = ref<Agent | null>(null)
const isOnlyAgent = computed(() => agents.value.length <= 1)
const askToDelete = (agent: Agent) => {
    closeMenu()
    agentToDelete.value = agent
}
const onAgentDeleted = async (agent: Agent) => {
    agentToDelete.value = null
    agents.value = agents.value.filter(a => a.id !== agent.id)
    await refreshAgents()
}

const copyAgentId = async (agent: Agent) => {
    closeMenu()
    try {
        await navigator.clipboard.writeText(agent.id)
        toast.success(t('agents.list.toast.idCopied'))
    } catch (err) {
        console.error('Failed to copy agent ID:', err)
        toast.error(t('agents.list.toast.idCopyFailed'))
    }
}

const emit = defineEmits<{
    (e: 'toggle-fullscreen', isFullscreen: boolean): void
    (e: 'resume-onboarding'): void
}>()

// Resume-setup banner: shown when an onboarding run was started but not finished
const onboarding = useOnboardingState()
const orgId = userService.getCurrentUser()?.organization_id || ''
const onboardingRecord = ref(onboarding.get(orgId))
const showResumeBanner = computed(() => onboarding.hasUnfinishedRun(orgId) && !bannerDismissed.value)
const bannerDismissed = ref(false)
const checklistProgress = computed(() => {
    const done = onboardingRecord.value.completedSteps.length
    return t('agents.list.stepsComplete', { done, total: onboarding.ONBOARDING_STEPS.length })
})
const dismissBanner = () => {
    onboarding.skip(orgId)
    bannerDismissed.value = true
}

const currentSubscription = computed(() => subscriptionStorage.getCurrentSubscription())
const planLimits = computed(() => subscriptionStorage.getPlanLimits())
const isSubscriptionActive = computed(() => subscriptionStorage.isSubscriptionActive())
const currentAgentCount = computed(() => agents.value.length)

const onlineCount = computed(() => agents.value.filter(a => a.is_active).length)

const filteredAgents = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    if (!q) return agents.value
    return agents.value.filter(a =>
        (a.display_name || a.name).toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        (a.description || '').toLowerCase().includes(q)
    )
})

// A view_agents role can read the list; it cannot create. Gating only the
// first-run wizard left these three doing the same job for the same user.
const canManageAgents = permissionChecks.canManageAgents()

const isAgentCreationLocked = computed(() => {
    if (!hasEnterpriseModule) return false
    if (!currentSubscription.value || !isSubscriptionActive.value) return true
    const maxAgents = planLimits.value.maxAgents
    if (maxAgents === null) return false
    return currentAgentCount.value >= maxAgents
})

const closeUpgradeModal = () => { showUpgradeModal.value = false }
const handleUpgrade = () => { window.location.href = '/settings/subscription' }

const refreshAgents = async () => {
    agents.value = agentStorage.getAgents()
    await loadWidgetsForAgents()
}

const loadWidgetsForAgents = async () => {
    try {
        const widgets = await widgetService.getWidgets()
        agents.value.forEach(agent => {
            widgetLoadingMap.value[agent.id] = false
            const widget = widgets.find((w: Widget) => w.agent_id === agent.id)
            widgetMap.value[agent.id] = widget || null
        })
    } catch (error) {
        console.error('Failed to load widgets:', error)
    }
}

const copyWidgetCode = async (agent: Agent) => {
    const widget = widgetMap.value[agent.id]
    if (!widget) {
        try {
            widgetLoadingMap.value[agent.id] = true
            const newWidget = await widgetService.createWidget({
                name: `${agent.name} Widget`,
                agent_id: agent.id
            })
            widgetMap.value[agent.id] = newWidget
            await copyWidgetCodeToClipboard(newWidget, agent.require_token_auth)
        } catch (error) {
            console.error('Failed to create widget:', error)
            toast.error(t('agents.list.toast.widgetCreateFailed'))
        } finally {
            widgetLoadingMap.value[agent.id] = false
        }
    } else {
        await copyWidgetCodeToClipboard(widget, agent.require_token_auth)
    }
}

const copyWidgetCodeToClipboard = async (widget: Widget, requireTokenAuth?: boolean) => {
    const code = buildWidgetEmbed(widget.id, requireTokenAuth)
    try {
        await navigator.clipboard.writeText(code)
        toast.success(t('agents.list.toast.widgetCopied'), { duration: 3000 })
    } catch (error) {
        console.error('Failed to copy widget code:', error)
        toast.error(t('agents.list.toast.widgetCopyFailed'))
    }
}

const openWidgetHelp = () => window.open(WIDGET_INSTALL_GUIDE_URL, '_blank')

onMounted(async () => {
    await refreshAgents()
    window.addEventListener('click', closeMenu)

    // Restore the detail view after a browser refresh (?agent=<id>)
    const agentId = new URLSearchParams(window.location.search).get('agent')
    if (agentId) {
        const found = agents.value.find(a => a.id === agentId)
        if (found) selectedAgent.value = found
        else setAgentParam(null) // stale id → clean the URL
    }
})

onUnmounted(() => {
    window.removeEventListener('click', closeMenu)
    window.removeEventListener(AGENT_CHANGED_EVENT, reloadChangedAgent)
})

// Changed from outside this page (the assistant in the help drawer): the open
// agent is read again and its page rebuilt from it, so a later save here
// doesn't put the old values back.
const detailKey = ref(0)
async function reloadChangedAgent(event: Event) {
    const agentId = (event as CustomEvent<{ agentId?: string }>).detail?.agentId
    if (!agentId || selectedAgent.value?.id !== agentId) return
    try {
        selectedAgent.value = await agentService.getAgentById(agentId)
        detailKey.value += 1
    } catch (error) {
        console.error('Failed to reload the changed agent:', error)
    }
}
window.addEventListener(AGENT_CHANGED_EVENT, reloadChangedAgent)

// Keep the open agent in the URL so a browser refresh restores the detail view
const setAgentParam = (id: string | null) => {
    const url = new URL(window.location.href)
    if (id) {
        url.searchParams.set('agent', id)
    } else {
        url.searchParams.delete('agent')
        url.searchParams.delete('tab')
    }
    window.history.replaceState({}, '', url.toString())
}

const handleAgentClose = async () => {
    // Re-sync from the backend so detail edits (photo, name, status) reflect
    // immediately. With S3 storage the authoritative signed photo URL only
    // comes back from GET /agent/list, not from localStorage.
    try {
        await agentService.getOrganizationAgents()
    } catch (e) {
        console.error('Failed to refresh agents from server:', e)
    }
    await refreshAgents()
    selectedAgent.value = null
    setAgentParam(null)
}

const handleCreateAgent = () => {
    if (isAgentCreationLocked.value) {
        if (hasEnterpriseModule) { showUpgradeModal.value = true; return }
    }
    showCreateModal.value = true
}

const handleAgentCreated = async (agent: Agent) => {
    await refreshAgents()
    showCreateModal.value = false
    selectedAgent.value = agent
    setAgentParam(agent.id)
    if (agent.use_workflow) {
        const url = new URL(window.location.href)
        url.searchParams.set('tab', 'general')
        window.history.replaceState({}, '', url.toString())
    }
}

const handleAgentClick = (agent: Agent) => {
    selectedAgent.value = agent
    setAgentParam(agent.id)
    if (agent.use_workflow) {
        const url = new URL(window.location.href)
        url.searchParams.set('tab', 'general')
        window.history.replaceState({}, '', url.toString())
    }
}

// Only called when a photo exists — the orb covers the no-photo case.
const getAgentPhotoUrl = (agent: Agent) => resolveUploadUrl(agent.customization?.photo_url)

const handleFullscreenToggle = (isFullscreen: boolean) => {
    emit('toggle-fullscreen', isFullscreen)
}

// Colorful gradient orb per agent. Uses the shared palettes rather than a local
// copy, so the orb here matches the one on the agent's detail page.
const getOrbStyle = (agent: Agent): Record<string, string> => {
    if (agent.customization?.photo_url) return {}
    return resolveOrbStyle(agent.name, agent.customization?.customization_metadata?.orb_variant)
}
</script>

<template>
    <div class="agent-list" :class="{ 'showing-detail': selectedAgent }">
        <div v-if="!selectedAgent">
            <!-- Resume guided setup -->
            <SetupProgressBar v-if="hasEnterpriseModule" />
            <div v-else-if="showResumeBanner" class="resume-banner">
                <div class="resume-info">
                    <div class="resume-text">
                        <div class="resume-title">{{ t('agents.list.finishSetup') }}</div>
                        <div class="resume-progress">{{ checklistProgress }}</div>
                    </div>
                </div>
                <div class="resume-actions">
                    <button class="resume-dismiss" @click="dismissBanner">{{ t('agents.list.dismiss') }}</button>
                    <button
                        v-if="canManageAgents"
                        class="resume-cta"
                        @click="emit('resume-onboarding')"
                    >{{ t('agents.list.resume') }}</button>
                </div>
            </div>

            <!-- Search + Create header -->
            <div class="list-header">
                <div class="search-wrap">
                    <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                    </svg>
                    <input
                        v-model="searchQuery"
                        type="text"
                        :placeholder="t('agents.list.search')"
                        class="search-input"
                    />
                </div>
                <button
                    v-if="canManageAgents"
                    class="create-agent-button"
                    :class="{ 'locked': isAgentCreationLocked }"
                    :disabled="isAgentCreationLocked"
                    @click="handleCreateAgent"
                    :title="isAgentCreationLocked ? t('agents.list.limitReached', { count: currentAgentCount, max: planLimits.maxAgents }) : t('agents.list.createTitle')"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                        <path d="M12 5v14M5 12h14"/>
                    </svg>
                    {{ t('agents.list.create') }}
                    <font-awesome-icon v-if="hasEnterpriseModule && isAgentCreationLocked" icon="fa-solid fa-lock" class="lock-icon" />
                </button>
            </div>

            <!-- KPI Strip -->
            <div class="kpi-strip">
                <div class="kpi-card">
                    <div class="kpi-label">{{ t('agents.list.kpi.active') }}</div>
                    <div class="kpi-value">{{ agents.length }}</div>
                    <div class="kpi-sub kpi-lime">{{ t('agents.list.kpi.online', { count: onlineCount }) }}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">{{ t('agents.list.kpi.conversations') }}</div>
                    <div class="kpi-value">—</div>
                    <div class="kpi-sub kpi-lime">{{ t('agents.list.kpi.soon') }}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">{{ t('agents.list.kpi.resolution') }}</div>
                    <div class="kpi-value">—</div>
                    <div class="kpi-sub kpi-teal">{{ t('agents.list.kpi.selfServed') }}</div>
                </div>
                <div class="kpi-card">
                    <div class="kpi-label">{{ t('agents.list.kpi.handoffs') }}</div>
                    <div class="kpi-value">—</div>
                    <div class="kpi-sub kpi-coral">{{ t('agents.list.kpi.conversationsUnit') }}</div>
                </div>
            </div>

            <!-- Agent Grid -->
            <div v-if="filteredAgents.length > 0" class="agents-grid">
                <div
                    v-for="agent in filteredAgents"
                    :key="agent.id"
                    class="agent-card"
                    :class="{ 'workflow-agent': agent.use_workflow }"
                >
                    <!-- Card top: orb + name/slug + menu -->
                    <div class="card-top">
                        <div class="agent-orb" :style="getOrbStyle(agent)">
                            <img
                                v-if="agent.customization?.photo_url"
                                :src="getAgentPhotoUrl(agent)"
                                :alt="agent.name"
                            />
                        </div>
                        <div class="agent-meta">
                            <h4 class="agent-display-name">{{ agent.display_name || agent.name }}</h4>
                            <span class="agent-slug">{{ agent.name }}</span>
                        </div>
                        <div class="card-menu-wrap" @click.stop>
                            <button
                                class="card-menu-btn"
                                :class="{ active: openMenuId === agent.id }"
                                @click.stop="toggleMenu(agent.id)"
                                :title="t('agents.list.moreOptions')"
                                :aria-label="t('agents.list.moreOptionsFor', { name: agent.name })"
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                                    <circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/>
                                </svg>
                            </button>
                            <div v-if="openMenuId === agent.id" class="card-menu" role="menu">
                                <button class="card-menu-item" role="menuitem" @click="closeMenu(); handleAgentClick(agent)">{{ t('agents.list.menu.configure') }}</button>
                                <button class="card-menu-item" role="menuitem" @click="closeMenu(); copyWidgetCode(agent)">{{ t('agents.list.menu.copyWidget') }}</button>
                                <button class="card-menu-item" role="menuitem" @click="copyAgentId(agent)">{{ t('agents.list.menu.copyId') }}</button>
                                <div class="card-menu-divider"></div>
                                <button
                                    class="card-menu-item"
                                    role="menuitem"
                                    :disabled="togglingActiveId === agent.id"
                                    @click="toggleAgentActive(agent)"
                                >
                                    {{ agent.is_active ? t('agents.list.menu.setOffline') : t('agents.list.menu.setOnline') }}
                                </button>
                                <template v-if="canManageAgents">
                                    <button
                                        class="card-menu-item"
                                        role="menuitem"
                                        :disabled="duplicatingId === agent.id"
                                        @click="duplicateAgent(agent)"
                                    >
                                        {{ duplicatingId === agent.id ? t('agents.list.menu.duplicating') : t('agents.list.menu.duplicate') }}
                                    </button>
                                    <div class="card-menu-divider"></div>
                                    <button
                                        class="card-menu-item card-menu-item-danger"
                                        role="menuitem"
                                        :disabled="isOnlyAgent"
                                        :title="isOnlyAgent ? t('agents.list.menu.onlyAgent') : undefined"
                                        @click="askToDelete(agent)"
                                    >
                                        {{ t('common.delete') }}
                                    </button>
                                </template>
                            </div>
                        </div>
                    </div>

                    <!-- Status + integration badges -->
                    <div class="badges-row">
                        <span class="badge-status" :class="{ online: agent.is_active }">
                            <span class="status-dot"></span>
                            {{ agent.is_active ? t('common.online') : t('common.offline') }}
                        </span>
                        <span class="badge-integration">{{ t('agents.list.badge.web') }}</span>
                        <!-- It answers only from linked sources: with none, only general answers -->
                        <span v-if="!agent.knowledge?.length" class="badge-no-kb" :title="t('agents.list.badge.noKnowledgeTitle')">
                            {{ t('agents.list.badge.noKnowledge') }}
                        </span>
                        <span v-if="agent.use_workflow" class="badge-workflow">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18"/></svg>
                            {{ t('agents.list.badge.workflow') }}
                        </span>
                    </div>

                    <!-- Description -->
                    <p class="agent-description">{{ agent.description || t('agents.list.noDescription') }}</p>

                    <!-- Stats -->
                    <div class="stats-divider"></div>
                    <div class="stats-row">
                        <div class="stat-item">
                            <span class="stat-value">—</span>
                            <span class="stat-label">{{ t('agents.list.stat.chats') }}</span>
                        </div>
                        <div class="stat-item">
                            <span class="stat-value">—</span>
                            <span class="stat-label">{{ t('agents.list.stat.resolved') }}</span>
                        </div>
                        <div class="stat-item">
                            <span class="stat-value">{{ agent.knowledge?.length ?? 0 }}</span>
                            <span class="stat-label">{{ t('agents.list.stat.sources') }}</span>
                        </div>
                    </div>

                    <!-- Action buttons -->
                    <div class="card-actions" @click.stop>
                        <button class="btn-configure" @click="handleAgentClick(agent)">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/>
                            </svg>
                            {{ t('agents.list.configure') }}
                        </button>
                        <button
                            class="btn-copy-widget"
                            :class="{ loading: widgetLoadingMap[agent.id] }"
                            :disabled="widgetLoadingMap[agent.id]"
                            @click="copyWidgetCode(agent)"
                            :title="t('agents.list.copyWidgetTitle')"
                        >
                            <div v-if="widgetLoadingMap[agent.id]" class="loading-spinner"></div>
                            <template v-else>{{ t('agents.list.copyWidget') }}</template>
                        </button>
                    </div>
                </div>
            </div>

            <!-- Empty search result -->
            <div v-else-if="searchQuery && agents.length > 0" class="empty-search">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <i18n-t keypath="agents.list.noMatch" tag="p"><template #query><strong>{{ searchQuery }}</strong></template></i18n-t>
            </div>

            <!-- Empty state: no agents at all -->
            <div v-else-if="agents.length === 0" class="empty-state">
                <div class="empty-orb"></div>
                <h3>{{ t('agents.list.empty.title') }}</h3>
                <p>{{ t('agents.list.empty.body') }}</p>
                <button v-if="canManageAgents" class="create-agent-button" @click="handleCreateAgent">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
                    {{ t('agents.list.create') }}
                </button>
            </div>
        </div>

        <AgentDetail
            v-else-if="selectedAgent"
            :key="`${selectedAgent.id}-${detailKey}`"
            :agent="selectedAgent"
            @close="handleAgentClose"
            @toggle-fullscreen="handleFullscreenToggle"
        />

        <CreateAgentModal
            v-if="showCreateModal"
            @close="showCreateModal = false"
            @created="handleAgentCreated"
        />

        <DeleteAgentModal
            v-if="agentToDelete"
            :agent="agentToDelete"
            @close="agentToDelete = null"
            @deleted="onAgentDeleted"
        />

        <UpgradeModal
            v-if="hasEnterpriseModule && showUpgradeModal"
            :title="t('agents.list.limitModal.title')"
            :description="t('agents.list.limitModal.description', { count: planLimits.maxAgents ?? 0 }, planLimits.maxAgents ?? 0)"
            @close="closeUpgradeModal"
            @upgrade="handleUpgrade"
        />
    </div>
</template>

<style scoped>
/* ─── Container ─────────────────────────────────────────────────── */
.agent-list {
    padding: var(--space-lg);
    max-width: 1280px;
    margin: 0 auto;
}

/* Detail view fills the area edge-to-edge (no list grid padding / width cap) */
.agent-list.showing-detail {
    padding: 0;
    max-width: none;
}

/* ─── Resume guided setup banner ────────────────────────────────── */
.resume-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    background: linear-gradient(120deg, var(--purple-bg), var(--accent-bg-08));
    border: 1px solid var(--o10);
    border-radius: 16px;
    padding: 18px 22px;
    margin-bottom: 22px;
}

.resume-title {
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 16px;
    color: var(--text);
}

.resume-progress {
    font-size: 13.5px;
    color: var(--muted);
    margin-top: 2px;
}

.resume-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
}

.resume-dismiss {
    background: none;
    border: none;
    color: var(--muted2);
    font-size: 13.5px;
    font-family: var(--font-sans);
    cursor: pointer;
    transition: var(--transition-fast);
}

.resume-dismiss:hover {
    color: var(--text3);
}

.resume-cta {
    padding: 10px 18px;
    background: var(--accent-solid);
    color: var(--on-accent-solid);
    border: none;
    border-radius: var(--radius-btn);
    font-size: 14px;
    font-weight: 600;
    font-family: var(--font-sans);
    cursor: pointer;
    transition: var(--transition-fast);
}

.resume-cta:hover {
    filter: brightness(1.05);
}

/* ─── Header: search + create ───────────────────────────────────── */
.list-header {
    display: flex;
    gap: var(--space-md);
    align-items: center;
    margin-bottom: var(--space-xl);
}

.search-wrap {
    flex: 1;
    position: relative;
    max-width: 360px;
}

.search-icon {
    position: absolute;
    left: 14px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--faint);
    pointer-events: none;
    flex-shrink: 0;
}

.search-input {
    width: 100%;
    padding: 11px 14px 11px 40px;
    background: var(--surface);
    border: 1px solid var(--o10);
    border-radius: 12px;
    font-family: var(--font-sans);
    font-size: var(--text-sm);
    color: var(--text);
    transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
    box-sizing: border-box;
}

.search-input::placeholder { color: var(--faint); }

.search-input:focus {
    outline: none;
    border-color: var(--accent-ink);
    box-shadow: var(--ring-focus);
}

.create-agent-button {
    background: var(--accent-solid);
    color: var(--on-accent-solid);
    border: none;
    border-radius: 12px;
    padding: 11px 22px;
    font-family: var(--font-sans);
    font-weight: 700;
    font-size: var(--text-sm);
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 8px;
    transition: opacity var(--transition-fast), transform var(--transition-fast), box-shadow var(--transition-fast);
    flex-shrink: 0;
    letter-spacing: -0.01em;
}

.create-agent-button:hover:not(:disabled) {
    opacity: 0.88;
    transform: translateY(-1px);
    box-shadow: 0 6px 20px rgba(201,242,78,.25);
}

.create-agent-button.locked {
    background: var(--o08);
    color: var(--muted);
    cursor: not-allowed;
}

.create-agent-button.locked:hover { opacity: 1; transform: none; box-shadow: none; }
.lock-icon { font-size: 11px; color: var(--warning-color); }

/* ─── KPI Strip ─────────────────────────────────────────────────── */
.kpi-strip {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-md);
    margin-bottom: var(--space-xl);
}

.kpi-card {
    background: var(--surface);
    border: 1px solid var(--o08);
    border-radius: 18px;
    padding: 22px 24px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: border-color var(--transition-fast);
}

.kpi-card:hover { border-color: var(--o14); }

.kpi-label {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--faint);
    text-transform: uppercase;
}

.kpi-value {
    font-family: var(--font-display);
    font-size: 36px;
    font-weight: 700;
    letter-spacing: -0.03em;
    color: var(--text);
    line-height: 1;
}

.kpi-sub {
    font-size: var(--text-sm);
    font-weight: 500;
}

.kpi-lime { color: var(--accent-ink); }
.kpi-teal { color: var(--c-teal); }
.kpi-coral { color: var(--c-coral); }

/* ─── Agent Grid ─────────────────────────────────────────────────── */
.agents-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--space-lg);
}

.agent-card {
    background: var(--surface);
    border: 1px solid var(--o08);
    border-radius: 22px;
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    transition: border-color var(--transition-normal), box-shadow var(--transition-normal), transform var(--transition-normal);
    position: relative;
}

.agent-card:hover {
    border-color: var(--o16);
    box-shadow: 0 8px 32px rgba(0,0,0,.35);
    transform: translateY(-2px);
}

.workflow-agent { border-color: rgba(201,242,78,.2); }
.workflow-agent:hover { border-color: rgba(201,242,78,.4); box-shadow: 0 8px 32px rgba(201,242,78,.08); }

/* Card top row */
.card-top {
    display: flex;
    align-items: flex-start;
    gap: 14px;
}

.agent-orb {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    overflow: hidden;
    flex-shrink: 0;
    background: var(--o06);
    position: relative;
}

.agent-orb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    border-radius: 50%;
}

.agent-meta {
    flex: 1;
    min-width: 0;
    padding-top: 2px;
}

.agent-display-name {
    font-family: var(--font-display);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text);
    margin: 0 0 4px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.agent-slug {
    display: block;
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.card-menu-btn {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--o05);
    border: 1px solid var(--o10);
    color: var(--muted);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: all var(--transition-fast);
}

.card-menu-btn:hover,
.card-menu-btn.active { background: var(--o10); color: var(--text); border-color: var(--o16); }

.card-menu-wrap {
    position: relative;
    flex-shrink: 0;
}

.card-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 20;
    min-width: 180px;
    padding: 6px;
    background: var(--surface);
    border: 1px solid var(--o12);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-lg);
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.card-menu-item {
    width: 100%;
    text-align: left;
    padding: 9px 12px;
    background: none;
    border: none;
    border-radius: var(--radius-sm);
    color: var(--text);
    font-family: var(--font-sans);
    font-size: 13.5px;
    cursor: pointer;
    transition: background var(--transition-fast);
}

.card-menu-item:hover:not(:disabled) { background: var(--o06); }
.card-menu-item:disabled { opacity: 0.55; cursor: not-allowed; }
.card-menu-item-danger { color: var(--c-danger); }

.card-menu-divider {
    height: 1px;
    margin: 4px 0;
    background: var(--o08);
}

/* Badges row */
.badges-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}

.badge-status,
.badge-integration,
.badge-no-kb,
.badge-workflow {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
}

.badge-status {
    background: var(--o07);
    border: 1px solid var(--o12);
    color: var(--muted);
}

.badge-status.online {
    background: rgba(95,227,214,.1);
    border-color: rgba(95,227,214,.25);
    color: var(--c-teal);
}

.status-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    flex-shrink: 0;
}

.badge-status.online .status-dot {
    box-shadow: 0 0 6px rgba(95,227,214,.6);
    animation: pulse-online 2.5s infinite;
}

@keyframes pulse-online {
    0%, 100% { box-shadow: 0 0 5px rgba(95,227,214,.5); }
    50% { box-shadow: 0 0 10px rgba(95,227,214,.8); }
}

.badge-integration {
    background: var(--o07);
    border: 1px solid var(--o12);
    color: var(--muted);
}

.badge-workflow {
    background: rgba(201,242,78,.08);
    border: 1px solid rgba(201,242,78,.2);
    color: var(--accent-ink);
}

.badge-no-kb {
    background: var(--warning-bg);
    border: 1px solid var(--warning-border);
    color: var(--warning);
}

/* Description */
.agent-description {
    color: var(--muted);
    font-size: var(--text-sm);
    line-height: 1.55;
    margin: 0;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

/* Stats */
.stats-divider {
    height: 1px;
    background: var(--o07);
    flex-shrink: 0;
}

.stats-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-sm);
}

.stat-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    text-align: center;
}

.stat-value {
    font-family: var(--font-display);
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text);
    line-height: 1;
}

.stat-label {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: var(--faint);
    text-transform: uppercase;
}

/* Action buttons */
.card-actions {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
    margin-top: 2px;
}

.btn-configure {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    padding: 11px 16px;
    background: var(--accent-solid);
    color: var(--on-accent-solid);
    border: none;
    border-radius: 12px;
    font-family: var(--font-sans);
    font-weight: 700;
    font-size: var(--text-sm);
    cursor: pointer;
    transition: opacity var(--transition-fast), transform var(--transition-fast);
    white-space: nowrap;
}

.btn-configure:hover {
    opacity: 0.88;
    transform: translateY(-1px);
}

.btn-copy-widget {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 11px 16px;
    background: var(--o07);
    border: 1px solid var(--o12);
    border-radius: 12px;
    font-family: var(--font-sans);
    font-weight: 600;
    font-size: var(--text-sm);
    color: var(--text3);
    cursor: pointer;
    transition: all var(--transition-fast);
    white-space: nowrap;
}

.btn-copy-widget:hover:not(:disabled) {
    background: var(--o12);
    border-color: var(--o20);
    color: var(--text);
}

.btn-copy-widget:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-copy-widget.loading { pointer-events: none; }

.loading-spinner {
    width: 14px;
    height: 14px;
    border: 2px solid var(--o12);
    border-radius: 50%;
    border-top-color: var(--accent-ink);
    animation: spin 0.8s linear infinite;
}

@keyframes spin { to { transform: rotate(360deg); } }

/* ─── Empty states ───────────────────────────────────────────────── */
.empty-search {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-md);
    padding: var(--space-3xl);
    color: var(--muted);
    text-align: center;
}

.empty-search svg { color: var(--faint); }
.empty-search p { margin: 0; font-size: var(--text-sm); }
.empty-search strong { color: var(--text3); }

.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-md);
    padding: var(--space-3xl);
    text-align: center;
}

.empty-orb {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background: radial-gradient(circle at 40% 40%, var(--c-purple), var(--c-teal), var(--accent-solid));
    opacity: 0.4;
    filter: blur(8px);
    margin-bottom: var(--space-sm);
}

.empty-state h3 {
    font-family: var(--font-display);
    font-size: var(--text-xl);
    font-weight: 700;
    color: var(--text);
    margin: 0;
}

.empty-state p {
    color: var(--muted);
    font-size: var(--text-sm);
    margin: 0 0 var(--space-md);
    max-width: 340px;
}

/* ─── Responsive ─────────────────────────────────────────────────── */
@media (max-width: 1200px) {
    .kpi-strip { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 1024px) {
    .agents-grid { grid-template-columns: 1fr; }
}

@media (max-width: 768px) {
    .agent-list { padding: var(--space-md); }
    .list-header { flex-wrap: wrap; }
    .search-wrap { max-width: 100%; flex: 1 1 100%; order: 2; }
    .create-agent-button { order: 1; }
    .kpi-strip { grid-template-columns: repeat(2, 1fr); gap: var(--space-sm); }
    .agents-grid { gap: var(--space-md); }
    .agent-card { padding: var(--space-lg); border-radius: 18px; }
}

@media (max-width: 480px) {
    .kpi-strip { grid-template-columns: 1fr; }
    .kpi-value { font-size: 28px; }
}

</style>
