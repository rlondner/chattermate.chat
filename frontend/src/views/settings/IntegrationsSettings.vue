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
import { formatNumber } from '@/i18n/format'
import { useI18n } from 'vue-i18n'
import { ref, onMounted, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import DashboardLayout from '@/layouts/DashboardLayout.vue'
import { useEnterpriseFeatures } from '@/composables/useEnterpriseFeatures'
import { checkJiraConnection, getJiraAuthUrl, disconnectJira } from '@/services/jira'
import { checkShopifyConnection, getShopifyShops } from '@/services/shopify'
import channelsService, { type ChannelAccount } from '@/services/channels'
import {
  accountNamesSummary,
  accountToManage,
  accountWarning,
  accountsWithoutAgent,
  noAgentWarning,
} from '@/utils/channelAccounts'
import { isAccountListChannel, type AccountListChannel } from '@/utils/channelAccountLists'
import crmService, { type CrmConnection, type CrmProvider } from '@/services/crm'
import TelegramConnectModal from '@/components/integrations/TelegramConnectModal.vue'
import MetaChannelConnect from '@/components/integrations/MetaChannelConnect.vue'
import { useResumedSignupDialog } from '@/composables/useResumedSignupDialog'
import { dashboardSignupsOnServer } from '@/utils/metaSignupServer'
import { isTouchDevice } from '@/utils/metaSignupHandoff'
import WhatsAppTemplateManager from '@/components/integrations/WhatsAppTemplateManager.vue'
import ChannelAccountsModal from '@/components/integrations/ChannelAccountsModal.vue'
import ChannelConnectModal from '@/components/integrations/ChannelConnectModal.vue'

// Import logos
import jiraLogo from '@/assets/jira-logo.svg'
import chattermateLogo from '@/assets/logo.svg'
import slackLogo from '@/assets/slack-logo.svg'
import zendeskLogo from '@/assets/zendesk-logo.svg'
import shopifyLogo from '@/assets/shopify-logo.svg'
import telegramLogo from '@/assets/telegram-logo.svg'
import whatsappLogo from '@/assets/whatsapp-logo.svg'
import messengerLogo from '@/assets/messenger-logo.svg'
import instagramLogo from '@/assets/instagram-logo.svg'
import emailLogo from '@/assets/email-logo.svg'
import smsLogo from '@/assets/sms-logo.svg'
import lineLogo from '@/assets/line-logo.svg'
import hubspotLogo from '@/assets/hubspot-logo.svg'
import pipedriveLogo from '@/assets/pipedrive-logo.svg'
import wordpressLogo from '@/assets/wordpress-logo.svg'
import { WORDPRESS_PLUGIN_URL } from '@/config/docs'

const { t } = useI18n()

// Define interface for Shopify shop
interface ShopifyShop {
  id: string
  shop_domain: string
  is_installed: boolean
  [key: string]: any
}

// Shopify state variables
const shopifyConnected = ref(false)
const shopifyShopDomain = ref('')
const shopifyLoading = ref(true)

// Messaging channel state (Telegram + Meta channels share one accounts list)
const channelAccounts = ref<ChannelAccount[]>([])
const channelsLoading = ref(true)
const showTelegramModal = ref(false)
// Which Meta connect modal is open (null = none)
const metaModalChannel = ref<'whatsapp' | 'messenger' | 'instagram' | null>(null)
const showTemplateManager = ref(false)
// Which channel's accounts list is open (WhatsApp numbers, email inboxes)
const accountsListChannel = ref<AccountListChannel | null>(null)
// The plan's limit per capped channel ({ whatsapp: 2, email: 1 }); absent or null = no limit
const channelLimits = ref<Partial<Record<string, number | null>>>({})
// Which credential connect modal is open (null = none)
const credentialModalChannel = ref<'email' | 'sms' | 'line' | 'slack' | null>(null)
// Account being managed (null = fresh connect). Also used for Telegram/Meta manage.
const credentialModalAccount = ref<ChannelAccount | null>(null)
const telegramModalAccount = ref<ChannelAccount | null>(null)
const metaModalAccount = ref<ChannelAccount | null>(null)

const CREDENTIAL_CHANNELS = ['email', 'sms', 'line']
const META_CHANNELS = ['whatsapp', 'messenger', 'instagram']
// Channels whose card manages connected channel accounts
const MESSAGING_CHANNELS = [...CREDENTIAL_CHANNELS, 'slack', 'telegram', ...META_CHANNELS]
const CRM_PROVIDERS: CrmProvider[] = ['hubspot', 'pipedrive']

// CRM lead-push connections
const crmConnections = ref<CrmConnection[]>([])
const crmLoading = ref(true)
// 403 from the connections endpoint = plan doesn't include crm_sync
// Kept as the error and turned into text when shown, so it follows the language
const crmUpgradeError = ref<unknown>(null)

const crmFor = (provider: CrmProvider) =>
  crmConnections.value.find(c => c.provider === provider) ?? null

const fetchCrmConnections = async () => {
  try {
    crmLoading.value = true
    crmConnections.value = await crmService.listConnections()
    crmUpgradeError.value = null
  } catch (error: any) {
    if (error?.response?.status === 403) {
      crmUpgradeError.value = error
    } else {
      console.error('Error loading CRM connections:', error)
    }
  } finally {
    crmLoading.value = false
  }
}

const connectCrm = (provider: CrmProvider) => {
  if (crmUpgradeError.value) {
    toast.error(apiErrorMessage(crmUpgradeError.value, 'errors.fallback.crmUnavailable'))
    return
  }
  window.location.href = crmService.getInstallUrl(provider)
}

const testCrm = async (provider: CrmProvider) => {
  try {
    const result = await crmService.testConnection(provider)
    if (result.ok) {
      toast.success(t('settings.integrations.toast.connectedTo', { name: result.account_name || provider }))
    } else {
      toast.error(result.error || t('errors.fallback.connectionCheck', { provider }))
    }
  } catch (error: any) {
    toast.error(apiErrorMessage(error, 'errors.fallback.connectionCheck', { provider }))
  }
}

const handleDisconnectCrm = async (provider: CrmProvider) => {
  try {
    crmLoading.value = true
    await crmService.disconnect(provider)
    crmConnections.value = crmConnections.value.filter(c => c.provider !== provider)
    toast.success(t('settings.integrations.toast.disconnected', { name: provider === 'hubspot' ? 'HubSpot' : 'Pipedrive' }))
  } catch (error: any) {
    toast.error(apiErrorMessage(error, 'errors.fallback.disconnect', { provider }))
  } finally {
    crmLoading.value = false
    showDisconnectConfirm.value = false
    disconnectingIntegration.value = null
  }
}

const crmCardWarning = (connection: CrmConnection | null): string | undefined => {
  if (!connection) return undefined
  if (connection.status !== 'active') {
    return t('settings.integrations.crm.expired')
  }
  if (connection.recent_failures > 0) {
    return t('settings.integrations.crm.failures', { count: formatNumber(connection.recent_failures) }, connection.recent_failures)
  }
  return undefined
}

// The connect/manage dialog for one messaging account, at its agent step
const openAccountDialog = (channelId: string, account: ChannelAccount | null) => {
  if (CREDENTIAL_CHANNELS.includes(channelId) || channelId === 'slack') {
    // Slack connects via OAuth; its dialog just picks the answering agent
    credentialModalAccount.value = account
    credentialModalChannel.value = channelId as 'email' | 'sms' | 'line' | 'slack'
  } else if (channelId === 'telegram') {
    telegramModalAccount.value = account
    showTelegramModal.value = true
  } else {
    metaModalAccount.value = account
    metaModalChannel.value = channelId as 'whatsapp' | 'messenger' | 'instagram'
  }
}

// "Manage" on a connected card: open the right modal for the connected account
const manageIntegration = (integration: IntegrationCard) => {
  const id = integration.id
  if (isAccountListChannel(id)) {
    // Several accounts: the list says which one to manage, and adds another.
    // The limit is read again: the plan may have changed since the page loaded.
    fetchChannelLimits()
    accountsListChannel.value = id
  } else if (MESSAGING_CHANNELS.includes(id)) {
    openAccountDialog(id, accountToManage(accountsFor(id)))
  } else if (CRM_PROVIDERS.includes(id as CrmProvider)) {
    // CRM Manage = read-only connectivity check, surfaced as a toast
    testCrm(id as CrmProvider)
  } else {
    // Jira/Shopify: re-run their connect/OAuth flow
    if (id === 'shopify') openShopifyInstallation()
    else integration.connectAction?.()
  }
}

// "Assign agent" on a card's no-agent warning: straight to the agent picker
// of the first account no agent answers (for WhatsApp, that number's form)
const assignAgent = (integration: IntegrationCard) => {
  const account = accountsWithoutAgent(accountsFor(integration.id))[0]
  if (account) openAccountDialog(integration.id, account)
}

const accountsFor = (channelType: string) =>
  channelAccounts.value.filter(a => a.channel_type === channelType)

const telegramAccounts = computed(() => accountsFor('telegram'))

// A Meta login that came back while its dialog was closed (a phone reloaded
// this page): open the dialog again, on the account it reconnects. On a phone
// a WhatsApp one still waiting opens too: Back on Meta's last page sends nothing
const resumedSignup = useResumedSignupDialog(
  (pending) => openAccountDialog(pending.channel, channelAccounts.value.find(a => a.id === pending.accountId) ?? null),
  () => metaModalChannel.value !== null,
  dashboardSignupsOnServer,
  (pending) => pending.channel === 'whatsapp' && isTouchDevice(),
)

const fetchChannelAccounts = async () => {
  try {
    channelsLoading.value = true
    channelAccounts.value = await channelsService.listAccounts()
  } catch (error) {
    console.error('Error loading channel accounts:', error)
  } finally {
    channelsLoading.value = false
  }
}

// Unknown limits read as none: the server refuses a number past the plan's anyway
const fetchChannelLimits = async () => {
  try {
    channelLimits.value = await channelsService.getAccountLimits()
  } catch (error) {
    console.error('Error loading channel limits:', error)
  }
}

const listLimit = computed(() =>
  (accountsListChannel.value && channelLimits.value[accountsListChannel.value]) ?? null)

// From an accounts list: the connect form for one account, or for a new one
const openListedAccount = (account: ChannelAccount | null) => {
  const channel = accountsListChannel.value
  if (!channel) return
  accountsListChannel.value = null
  openAccountDialog(channel, account)
}

const onListedAccountDisconnected = (account: ChannelAccount) => {
  channelAccounts.value = channelAccounts.value.filter(a => a.id !== account.id)
  if (accountsFor(account.channel_type).length === 0) accountsListChannel.value = null
}

const onChannelConnected = async () => {
  showTelegramModal.value = false
  metaModalChannel.value = null
  credentialModalChannel.value = null
  credentialModalAccount.value = null
  telegramModalAccount.value = null
  metaModalAccount.value = null
  await fetchChannelAccounts()
}

// Shared disconnect for messaging channels; Telegram also removes its webhook
const disconnectChannelAccounts = async (channelType: string, label: string) => {
  try {
    channelsLoading.value = true
    for (const account of accountsFor(channelType)) {
      if (channelType === 'telegram') {
        await channelsService.disconnectTelegram(account.id)
      } else if (channelType === 'slack') {
        await channelsService.disconnectSlack(account.id)
      } else if (channelType === 'email') {
        await channelsService.disconnectEmail(account.id)
      } else if (channelType === 'sms') {
        await channelsService.disconnectSms(account.id)
      } else if (channelType === 'line') {
        await channelsService.disconnectLine(account.id)
      } else {
        await channelsService.disconnectMeta(account.id)
      }
      // Off the list as soon as it's gone, so a later failure leaves only the rest
      channelAccounts.value = channelAccounts.value.filter(a => a.id !== account.id)
    }
    toast.success(t('settings.integrations.toast.disconnected', { name: label }))
  } catch (error: any) {
    toast.error(apiErrorMessage(error, 'errors.fallback.disconnect', { provider: label }))
  } finally {
    channelsLoading.value = false
    showDisconnectConfirm.value = false
    disconnectingIntegration.value = null
  }
}

const handleDisconnectTelegram = () => disconnectChannelAccounts('telegram', 'Telegram')
const handleDisconnectSlack = () => disconnectChannelAccounts('slack', 'Slack')
const connectSlack = () => { window.location.href = channelsService.getSlackInstallUrl() }
const handleDisconnectWhatsApp = () => disconnectChannelAccounts('whatsapp', 'WhatsApp')
const handleDisconnectMessenger = () => disconnectChannelAccounts('messenger', 'Messenger')
const handleDisconnectInstagram = () => disconnectChannelAccounts('instagram', 'Instagram')
const handleDisconnectEmail = () => disconnectChannelAccounts('email', 'Email')
const handleDisconnectSms = () => disconnectChannelAccounts('sms', 'SMS')
const handleDisconnectLine = () => disconnectChannelAccounts('line', 'LINE')


const route = useRoute()
const router = useRouter()

const jiraConnected = ref(false)
const jiraSiteUrl = ref('')
const isLoading = ref(true)
const showDisconnectConfirm = ref(false)
const disconnectingIntegration = ref<string | null>(null)
// OAuth connect error, tagged with the integration it belongs to so the banner
// renders on that card rather than always on Jira's.
// Held as a message key + params so it follows a language switch.
const connectionError = ref<{ integration: string; key: string; params: Record<string, string> } | null>(null)

// Check if Jira is connected
const fetchJiraStatus = async () => {
  try {
    isLoading.value = true
    const data = await checkJiraConnection()
    jiraConnected.value = data.connected
    jiraSiteUrl.value = data.site_url || ''
  } catch (error) {
    console.error('Error checking Jira connection:', error)
    jiraConnected.value = false
  } finally {
    isLoading.value = false
  }
}

// Connect to Jira
const connectJira = () => {
  try {
    // Clear any previous error messages
    connectionError.value = null
    window.location.href = getJiraAuthUrl()
  } catch (error) {
    console.error('Error connecting to Jira:', error)
    toast.error(t('settings.integrations.toast.jiraConnectError'))
  }
}

// Show disconnect confirmation
const showDisconnectConfirmation = (integrationId: string) => {
  disconnectingIntegration.value = integrationId
  showDisconnectConfirm.value = true
}

// Cancel disconnect
const cancelDisconnect = () => {
  showDisconnectConfirm.value = false
  disconnectingIntegration.value = null
}

// Disconnect from Jira
const handleDisconnectJira = async () => {
  try {
    isLoading.value = true
    await disconnectJira()
    jiraConnected.value = false
    jiraSiteUrl.value = ''
    toast.success(t('settings.integrations.toast.jiraDisconnected'))
  } catch (error: any) {
    console.error('Error disconnecting from Jira:', error)
    // The API's own message when it sends one
    const errorMessage = apiErrorMessage(error, 'settings.integrations.toast.jiraDisconnectError')
    
    toast.error(errorMessage)
  } finally {
    isLoading.value = false
    showDisconnectConfirm.value = false
    disconnectingIntegration.value = null
  }
}

// Check if Shopify is connected
const fetchShopifyStatus = async () => {
  try {
    shopifyLoading.value = true
    const data = await checkShopifyConnection()
    shopifyConnected.value = data.connected
    shopifyShopDomain.value = data.shop_domain || ''
  } catch (error) {
    console.error('Error checking Shopify connection:', error)
    shopifyConnected.value = false
  } finally {
    shopifyLoading.value = false
  }
}


// Open Shopify installation page
const openShopifyInstallation = () => {
  try {
    // Direct installation URL provided by Shopify
    const installUrl = 'https://admin.shopify.com/?organization_id=162380510&no_redirect=true&redirect=/oauth/redirect_from_developer_dashboard?client_id%3D280379be88b01dbdde1bcf06c027b1d4'
    
    // Open in new tab
    window.open(installUrl, '_blank')
    
    // Show helpful message
    toast.info(t('settings.integrations.toast.shopifyRedirected'))
  } catch (error: any) {
    console.error('Error opening Shopify installation:', error)
    toast.error(t('settings.integrations.toast.shopifyInstallError'))
  }
}

// Disconnect from Shopify - redirect to Shopify admin to uninstall
const handleDisconnectShopify = () => {
  try {
    // Close the modal
    showDisconnectConfirm.value = false
    disconnectingIntegration.value = null

    // Open Shopify admin apps page in a new tab where user can uninstall the app
    const shopifyAdminUrl = `https://${shopifyShopDomain.value}/admin/apps`
    window.open(shopifyAdminUrl, '_blank')

    // Show a helpful toast message
    toast.info(t('settings.integrations.toast.shopifyUninstall'))
  } catch (error: any) {
    console.error('Error opening Shopify admin:', error)
    toast.error(t('settings.integrations.toast.shopifyAdminError'))
    showDisconnectConfirm.value = false
    disconnectingIntegration.value = null
  }
}

// Define interface for IntegrationCard
interface IntegrationCard {
  id: string;
  name: string;
  description: string;
  logo: string;
  connected: boolean;
  isLoading?: boolean;
  siteUrl?: string;
  shopDomain?: string;
  teamName?: string;
  comingSoon?: boolean;
  /** The raw category id (MESSAGING, CRM…); the label shown is translated. */
  category?: string;
  color?: string;
  /** Inline warning under the description (expired connection, sync failures). */
  warning?: string;
  /** A connected account no AI agent answers; the card offers to assign one. */
  agentWarning?: string;
  connectAction?: () => void;
  disconnectAction?: () => void;
  /** An extra action on the connected card, alongside Manage/Disconnect. */
  extraActionLabel?: string;
  extraAction?: () => void;
  /** Set up outside the app (e.g. a plugin): the card links here and shows no connection state. */
  externalUrl?: string;
  externalLabel?: string;
}

// List of available integrations
const availableIntegrations = computed<IntegrationCard[]>(() => [
  {
    id: 'jira',
    name: 'Jira',
    description: t('settings.integrations.descriptions.jira'),
    logo: jiraLogo,
    category: 'PROJECT MANAGEMENT',
    color: 'purple',
    connected: jiraConnected.value,
    siteUrl: jiraSiteUrl.value,
    isLoading: isLoading.value,
    connectAction: connectJira,
    disconnectAction: handleDisconnectJira
  },
  {
    id: 'shopify',
    name: 'Shopify',
    description: t('settings.integrations.descriptions.shopify'),
    logo: shopifyLogo,
    category: 'E-COMMERCE',
    color: 'teal',
    connected: shopifyConnected.value,
    shopDomain: shopifyShopDomain.value,
    isLoading: shopifyLoading.value,
    disconnectAction: handleDisconnectShopify
  },
  {
    id: 'wordpress',
    name: 'WordPress + WooCommerce',
    description: t('settings.integrations.descriptions.wordpress'),
    logo: wordpressLogo,
    category: 'E-COMMERCE',
    color: 'accent',
    connected: false,
    externalUrl: WORDPRESS_PLUGIN_URL,
    externalLabel: t('settings.integrations.getPlugin')
  },
  {
    id: 'slack',
    name: 'Slack',
    description: t('settings.integrations.descriptions.slack'),
    logo: slackLogo,
    category: 'MESSAGING',
    color: 'accent',
    connected: accountsFor('slack').length > 0,
    teamName: accountsFor('slack').map(a => a.display_name).filter(Boolean).join(', '),
    warning: accountWarning(accountsFor('slack')),
    agentWarning: noAgentWarning(accountsFor('slack')),
    isLoading: channelsLoading.value,
    connectAction: connectSlack,
    disconnectAction: handleDisconnectSlack
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: t('settings.integrations.descriptions.telegram'),
    logo: telegramLogo,
    category: 'MESSAGING',
    color: 'accent',
    connected: telegramAccounts.value.length > 0,
    teamName: telegramAccounts.value.map(a => a.display_name).filter(Boolean).join(', '),
    warning: accountWarning(telegramAccounts.value),
    agentWarning: noAgentWarning(telegramAccounts.value),
    isLoading: channelsLoading.value,
    connectAction: () => { showTelegramModal.value = true },
    disconnectAction: handleDisconnectTelegram
  },
  ...(['whatsapp', 'messenger', 'instagram'] as const).map(channel => {
    const meta = {
      whatsapp: { name: 'WhatsApp', logo: whatsappLogo, color: 'teal',
        description: t('settings.integrations.descriptions.whatsapp'),
        disconnect: handleDisconnectWhatsApp },
      messenger: { name: 'Messenger', logo: messengerLogo, color: 'accent',
        description: t('settings.integrations.descriptions.messenger'),
        disconnect: handleDisconnectMessenger },
      instagram: { name: 'Instagram', logo: instagramLogo, color: 'purple',
        description: t('settings.integrations.descriptions.instagram'),
        disconnect: handleDisconnectInstagram },
    }[channel]
    const accounts = accountsFor(channel)
    return {
      id: channel,
      name: meta.name,
      description: meta.description,
      logo: meta.logo,
      category: 'MESSAGING',
      color: meta.color,
      connected: accounts.length > 0,
      teamName: accountNamesSummary(accounts),
      warning: accountWarning(accounts),
      agentWarning: noAgentWarning(accounts),
      isLoading: channelsLoading.value,
      connectAction: () => { metaModalChannel.value = channel },
      disconnectAction: meta.disconnect,
      // Templates are WhatsApp-only — the other Meta channels have no equivalent.
      ...(channel === 'whatsapp' && accounts.length > 0
        ? { extraActionLabel: t('settings.integrations.templates'), extraAction: () => { showTemplateManager.value = true } }
        : {})
    }
  }),
  ...(['email', 'sms', 'line'] as const).map(channel => {
    const meta = {
      email: { name: 'Email', logo: emailLogo, color: 'purple',
        description: t('settings.integrations.descriptions.email'),
        disconnect: handleDisconnectEmail },
      sms: { name: 'SMS', logo: smsLogo, color: 'coral',
        description: t('settings.integrations.descriptions.sms'),
        disconnect: handleDisconnectSms },
      line: { name: 'LINE', logo: lineLogo, color: 'teal',
        description: t('settings.integrations.descriptions.line'),
        disconnect: handleDisconnectLine },
    }[channel]
    const accounts = accountsFor(channel)
    return {
      id: channel,
      name: meta.name,
      description: meta.description,
      logo: meta.logo,
      category: 'MESSAGING',
      color: meta.color,
      connected: accounts.length > 0,
      teamName: accounts.map(a => a.display_name).filter(Boolean).join(', '),
      warning: accountWarning(accounts),
      agentWarning: noAgentWarning(accounts),
      isLoading: channelsLoading.value,
      connectAction: () => { credentialModalChannel.value = channel },
      disconnectAction: meta.disconnect
    }
  }),
  ...CRM_PROVIDERS.map(provider => {
    const meta = {
      hubspot: { name: 'HubSpot', logo: hubspotLogo, color: 'coral',
        description: t('settings.integrations.descriptions.hubspot') },
      pipedrive: { name: 'Pipedrive', logo: pipedriveLogo, color: 'teal',
        description: t('settings.integrations.descriptions.pipedrive') },
    }[provider]
    const connection = crmFor(provider)
    return {
      id: provider,
      name: meta.name,
      description: meta.description,
      logo: meta.logo,
      category: 'CRM',
      color: meta.color,
      connected: connection?.status === 'active',
      teamName: connection?.display_name || undefined,
      warning: crmCardWarning(connection),
      isLoading: crmLoading.value,
      connectAction: () => connectCrm(provider),
      disconnectAction: () => handleDisconnectCrm(provider)
    }
  }),
  // Native AI ticketing (built-in) — the card links to its settings page.
  {
    id: 'ai-ticketing',
    name: t('settings.integrations.names.aiTicketing'),
    description: t('settings.integrations.descriptions.aiTicketing'),
    logo: chattermateLogo,
    category: 'SUPPORT',
    color: 'lime',
    connected: true,
    connectAction: () => router.push('/settings/ticketing'),
    disconnectAction: () => router.push('/settings/ticketing')
  },
  // Future integrations
  {
    id: 'zendesk',
    name: 'Zendesk',
    description: t('settings.integrations.descriptions.zendesk'),
    logo: zendeskLogo,
    category: 'SUPPORT',
    color: 'coral',
    connected: false,
    comingSoon: true
  }
])

// Search + summary
const intQuery = ref('')

const CATEGORY_KEYS: Record<string, string> = {
  'PROJECT MANAGEMENT': 'projectManagement',
  'E-COMMERCE': 'ecommerce',
  MESSAGING: 'messaging',
  CRM: 'crm',
  SUPPORT: 'support',
}
/** The category as shown: translated for the known ids, as it is for any other. */
const categoryLabel = (category?: string) => {
  const key = category ? CATEGORY_KEYS[category] : undefined
  return key ? t(`settings.integrations.categories.${key}`) : (category || '')
}

const filteredIntegrations = computed(() => {
  const q = intQuery.value.trim().toLowerCase()
  if (!q) return availableIntegrations.value
  return availableIntegrations.value.filter(it =>
    it.name.toLowerCase().includes(q) ||
    it.description.toLowerCase().includes(q) ||
    categoryLabel(it.category).toLowerCase().includes(q)
  )
})

const intEmpty = computed(() => filteredIntegrations.value.length === 0)

// Plan notice for connected channels the plan no longer covers (nothing in open source)
const { enterpriseComponent, moduleImports } = useEnterpriseFeatures()
const ChannelsPausedNotice = enterpriseComponent(moduleImports.channelsPausedNotice)
const connectedChannelNames = computed(() =>
  availableIntegrations.value.filter(card => card.category === 'MESSAGING' && card.connected).map(card => card.name))

const intSummary = computed(() => {
  // Link-only cards have no connection state, so they don't count either way.
  const connectable = availableIntegrations.value.filter(it => !it.externalUrl)
  const total = connectable.length
  const connected = connectable.filter(it => it.connected).length
  return t('settings.integrations.summary', { connected, total })
})

// Display name for an ?integration= id, taken from the card list so a new
// integration never has to be named twice. Jira's callback predates the param,
// so a missing id means Jira.
const integrationName = (id?: string) => {
  const integrationId = id || 'jira'
  return availableIntegrations.value.find(it => it.id === integrationId)?.name || integrationId
}

onMounted(async () => {
  await Promise.all([
    fetchJiraStatus(),
    fetchShopifyStatus(),
    fetchChannelAccounts(),
    fetchChannelLimits(),
    fetchCrmConnections()
  ])
  resumedSignup.accountsLoaded()
  
  // Check if we're returning from an OAuth flow
  if (route.query.status) {
    if (route.query.status === 'success') {
      if (route.query.integration === 'shopify') {
        toast.success(t('settings.integrations.toast.shopifyConnected'))
      } 
      else if (route.query.integration === 'slack') {
        toast.success(t('settings.integrations.toast.slackConnected'))
        // Open the agent picker for the just-connected Slack workspace
        const slackAcc = accountsFor('slack')[0]
        if (slackAcc) {
          credentialModalAccount.value = slackAcc
          credentialModalChannel.value = 'slack'
        }
      }
      else {
        toast.success(t('settings.integrations.toast.connectSuccess', { name: integrationName(route.query.integration as string) }))
      }
      connectionError.value = null
    } else if (route.query.status === 'failure') {
      // Jira's callback omits the integration param, so a missing value means Jira.
      const failedIntegration = (route.query.integration as string) || 'jira'
      const name = integrationName(failedIntegration)
      const reason = route.query.reason as string || 'unknown'

      let failureKey = 'settings.integrations.failure.generic'
      const failureParams: Record<string, string> = { name }

      // Map common error reasons to user-friendly messages
      if (reason === 'cancelled') {
        failureKey = 'settings.integrations.failure.cancelled'
      } else if (reason === 'plan_required') {
        failureKey = 'settings.integrations.failure.planRequired'
      } else if (reason === 'invalid_state') {
        failureKey = 'settings.integrations.failure.invalidState'
      } else if (reason.includes('unauthorized')) {
        failureKey = 'settings.integrations.failure.unauthorized'
      } else if (reason) {
        failureKey = 'settings.integrations.failure.reason'
        failureParams.reason = reason.replace(/_/g, ' ')
      }

      toast.error(t(failureKey, failureParams))
      connectionError.value = { integration: failedIntegration, key: failureKey, params: failureParams }
    }
    
    // Remove the query parameters to avoid showing the toast on refresh
    window.history.replaceState({}, document.title, window.location.pathname)
  }

  // Landing-page install: arriving with ?connect=slack starts the OAuth flow
  // immediately. The router guard has already ensured the user is signed in
  // (redirecting through login if needed), so this same-domain redirect carries
  // the session cookie the install endpoint requires.
  if (route.query.connect === 'slack') {
    window.history.replaceState({}, document.title, window.location.pathname)
    if (accountsFor('slack').length === 0) {
      connectSlack()
    }
  }

  // The inbox's "Connect your number", under a reply a test number couldn't send
  if (route.query.connect === 'whatsapp') {
    window.history.replaceState({}, document.title, window.location.pathname)
    const accounts = accountsFor('whatsapp')
    if (accounts.length) accountsListChannel.value = 'whatsapp'
    else openAccountDialog('whatsapp', null)
  }
})
</script>

<template>
  <DashboardLayout>
    <div class="integrations-settings">
      <!-- Page header + search -->
      <div class="int-page-header">
        <div class="int-page-titles">
          <h1 class="int-title">{{ t('settings.integrations.title') }}</h1>
          <p class="int-subtitle">{{ t('settings.integrations.subtitle') }}</p>
        </div>
        <div class="int-search">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <circle cx="11" cy="11" r="7"></circle>
            <path d="M21 21l-4-4"></path>
          </svg>
          <input
            v-model="intQuery"
            type="search"
            name="integration-search"
            autocomplete="off"
            :aria-label="t('settings.integrations.searchLabel')"
            :placeholder="t('settings.integrations.searchPlaceholder')"
          />
        </div>
      </div>

      <ChannelsPausedNotice :connected="connectedChannelNames" />

      <!-- Summary bar -->
      <div class="int-summary-bar">
        <span class="int-summary">{{ intSummary }}</span>
      </div>

      <!-- Cards grid -->
      <div class="integration-cards">
        <div
          v-for="integration in filteredIntegrations"
          :key="integration.id"
          class="integration-card"
        >
          <div class="integration-header">
            <div class="integration-tile" :class="`tile-${integration.color}`">
              <img
                v-if="integration.logo"
                :src="integration.logo"
                :alt="t('settings.integrations.logoAlt', { name: integration.name })"
                class="integration-logo"
              />
              <span v-else>{{ integration.name.charAt(0) }}</span>
            </div>
            <div class="integration-info">
              <div class="integration-name">{{ integration.name }}</div>
              <div class="integration-cat">{{ categoryLabel(integration.category) }}</div>
            </div>
            <span
              v-if="integration.connected"
              class="status-badge connected"
            >
              <span class="status-dot"></span>
              {{ t('settings.integrations.connected') }}
            </span>
            <span
              v-else-if="!integration.comingSoon && !integration.externalUrl"
              class="status-badge not-connected"
            >
              <span class="status-dot"></span>
              {{ t('settings.integrations.notConnected') }}
            </span>
            <span
              v-else-if="integration.comingSoon"
              class="status-badge soon"
            >
              {{ t('settings.integrations.soon') }}
            </span>
          </div>

          <p class="integration-desc">{{ integration.description }}</p>

          <div v-if="integration.connected && integration.siteUrl" class="integration-meta">
            <a :href="integration.siteUrl" target="_blank" class="meta-link">{{ t('settings.integrations.visitSite', { name: integration.name }) }}</a>
          </div>
          <div v-else-if="integration.connected && integration.shopDomain" class="integration-meta">
            <span class="meta-text">{{ integration.shopDomain }}</span>
            <a :href="`https://${integration.shopDomain}/admin`" target="_blank" class="meta-link">{{ t('settings.integrations.visitShopifyAdmin') }}</a>
          </div>
          <div v-else-if="integration.connected && integration.teamName" class="integration-meta">
            <span class="meta-text">{{ integration.teamName }}</span>
          </div>
          <div v-else-if="!integration.connected && connectionError && connectionError.integration === integration.id" class="integration-meta">
            <span class="meta-error">⚠️ {{ t(connectionError.key, connectionError.params) }}</span>
          </div>
          <div v-if="integration.warning" class="integration-meta">
            <span class="meta-error">⚠️ {{ integration.warning }}</span>
          </div>
          <div
            v-if="integration.connected && integration.agentWarning && !integration.isLoading"
            class="integration-meta"
          >
            <span class="meta-error meta-error-action" :data-testid="`no-agent-${integration.id}`">
              <span>⚠️ {{ integration.agentWarning }}</span>
              <button type="button" class="meta-error-btn" @click="assignAgent(integration)">
                {{ t('settings.integrations.assignAgent') }}
              </button>
            </span>
          </div>

          <!-- Loading state -->
          <button
            v-if="integration.isLoading"
            class="int-btn int-btn-loading"
            disabled
          >
            <span class="loading-spinner"></span>
            {{ t('settings.integrations.loading') }}
          </button>

          <!-- Connected: Manage + Disconnect -->
          <div v-else-if="integration.connected" class="int-actions">
            <button class="int-btn int-btn-manage" @click="manageIntegration(integration)">{{ t('settings.integrations.manage') }}</button>
            <button
              v-if="integration.extraAction"
              class="int-btn int-btn-manage"
              @click="integration.extraAction()"
            >
              {{ integration.extraActionLabel }}
            </button>
            <button class="int-btn int-btn-disconnect" @click="showDisconnectConfirmation(integration.id)">
              {{ t('settings.integrations.disconnect') }}
            </button>
          </div>

          <!-- Coming soon -->
          <button
            v-else-if="integration.comingSoon"
            class="int-btn int-btn-soon"
            disabled
          >
            {{ t('settings.integrations.comingSoon') }}
          </button>

          <!-- Set up outside the app: open its page -->
          <a
            v-else-if="integration.externalUrl"
            :href="integration.externalUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="int-btn int-btn-connect int-btn-link"
          >
            {{ integration.externalLabel }}
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7 17 17 7M9 7h8v8"></path>
            </svg>
          </a>

          <!-- Not connected: Connect / Install -->
          <button
            v-else
            class="int-btn int-btn-connect"
            @click="integration.id === 'shopify' ? openShopifyInstallation() : integration.connectAction?.()"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M12 5v14M5 12h14"></path>
            </svg>
            {{ integration.id === 'shopify' ? t('settings.integrations.install') : t('settings.integrations.connect') }}
          </button>
        </div>
      </div>

      <!-- Empty state -->
      <div v-if="intEmpty" class="int-empty">
        {{ t('settings.integrations.empty') }}
      </div>
    </div>
  </DashboardLayout>
  
  <!-- Disconnect Confirmation Modal -->
  <div v-if="showDisconnectConfirm" class="disconnect-modal">
    <div class="disconnect-modal-content">
      <div class="disconnect-modal-header">
        <h3>{{ t('settings.integrations.disconnectModal.title') }}</h3>
        <button class="close-modal-btn" @click="cancelDisconnect">
          <span>×</span>
        </button>
      </div>
      <div class="disconnect-modal-body">
        <div class="warning-icon">⚠️</div>
        <p>{{ t('settings.integrations.disconnectModal.confirm') }}</p>
        <p class="warning-text">{{ t('settings.integrations.disconnectModal.warning') }}</p>
        
        <!-- The card's Disconnect removes every number; one at a time is in Manage -->
        <div
          v-if="disconnectingIntegration === 'whatsapp' && accountsFor('whatsapp').length > 1"
          class="integration-specific-warning"
          data-testid="whatsapp-disconnect-all"
        >
          <p>{{ t('settings.integrations.disconnectModal.allWhatsapp', { count: accountsFor('whatsapp').length }) }}</p>
        </div>
        <div
          v-if="disconnectingIntegration === 'email' && accountsFor('email').length > 1"
          class="integration-specific-warning"
          data-testid="email-disconnect-all"
        >
          <p>{{ t('settings.integrations.disconnectModal.allEmail', { count: accountsFor('email').length }) }}</p>
        </div>

        <div v-if="disconnectingIntegration === 'jira'" class="integration-specific-warning">
          <p>{{ t('settings.integrations.disconnectModal.jira.intro') }}</p>
          <ul>
            <li>{{ t('settings.integrations.disconnectModal.jira.b1') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.jira.b2') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.jira.b3') }}</li>
          </ul>
        </div>
        
        <div v-if="disconnectingIntegration === 'shopify'" class="integration-specific-warning">
          <p>{{ t('settings.integrations.disconnectModal.shopify.intro') }}</p>
          <ul>
            <li>{{ t('settings.integrations.disconnectModal.shopify.b1') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.shopify.b2') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.shopify.b3') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.shopify.b4') }}</li>
          </ul>
        </div>

        <div v-if="disconnectingIntegration === 'slack'" class="integration-specific-warning">
          <p>{{ t('settings.integrations.disconnectModal.slack.intro') }}</p>
          <ul>
            <li>{{ t('settings.integrations.disconnectModal.slack.b1') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.slack.b2') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.slack.b3') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.slack.b4') }}</li>
          </ul>
        </div>

        <div v-if="disconnectingIntegration === 'telegram'" class="integration-specific-warning">
          <p>{{ t('settings.integrations.disconnectModal.telegram.intro') }}</p>
          <ul>
            <li>{{ t('settings.integrations.disconnectModal.telegram.b1') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.telegram.b2') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.telegram.b3') }}</li>
          </ul>
        </div>

        <div v-if="disconnectingIntegration === 'whatsapp' || disconnectingIntegration === 'messenger' || disconnectingIntegration === 'instagram'" class="integration-specific-warning">
          <p>{{ t('settings.integrations.disconnectModal.meta.intro') }}</p>
          <ul>
            <li>{{ t('settings.integrations.disconnectModal.meta.b1') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.meta.b2') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.meta.b3') }}</li>
          </ul>
        </div>

        <div v-if="disconnectingIntegration === 'hubspot' || disconnectingIntegration === 'pipedrive'" class="integration-specific-warning">
          <p>{{ t('settings.integrations.disconnectModal.crm.intro') }}</p>
          <ul>
            <li>{{ t('settings.integrations.disconnectModal.crm.b1') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.crm.b2') }}</li>
            <li>{{ t('settings.integrations.disconnectModal.crm.b3') }}</li>
          </ul>
        </div>
      </div>
      <div class="disconnect-modal-actions">
        <button class="btn-cancel" @click="cancelDisconnect">{{ t('common.cancel') }}</button>
        <button 
          v-if="disconnectingIntegration === 'jira'" 
          class="btn-disconnect" 
          @click="handleDisconnectJira"
          :disabled="isLoading"
        >
          <span v-if="isLoading" class="loading-spinner"></span>
          <span v-else>{{ t('settings.integrations.disconnectModal.disconnectNamed', { name: 'Jira' }) }}</span>
        </button>
        <button
          v-if="disconnectingIntegration === 'shopify'"
          class="btn-disconnect"
          @click="handleDisconnectShopify"
        >
          <span class="btn-icon">↗</span>
          <span>{{ t('settings.integrations.disconnectModal.openShopifyAdmin') }}</span>
        </button>
        <button
          v-if="disconnectingIntegration === 'slack'"
          class="btn-disconnect"
          @click="handleDisconnectSlack"
          :disabled="channelsLoading"
        >
          <span v-if="channelsLoading" class="loading-spinner"></span>
          <span v-else>{{ t('settings.integrations.disconnectModal.disconnectNamed', { name: 'Slack' }) }}</span>
        </button>
        <button
          v-if="disconnectingIntegration === 'telegram'"
          class="btn-disconnect"
          @click="handleDisconnectTelegram"
          :disabled="channelsLoading"
        >
          <span v-if="channelsLoading" class="loading-spinner"></span>
          <span v-else>{{ t('settings.integrations.disconnectModal.disconnectNamed', { name: 'Telegram' }) }}</span>
        </button>
        <button
          v-if="disconnectingIntegration === 'email' || disconnectingIntegration === 'sms' || disconnectingIntegration === 'line'"
          class="btn-disconnect"
          @click="disconnectingIntegration === 'email' ? handleDisconnectEmail() : disconnectingIntegration === 'sms' ? handleDisconnectSms() : handleDisconnectLine()"
          :disabled="channelsLoading"
        >
          <span v-if="channelsLoading" class="loading-spinner"></span>
          <span v-else>{{ t('settings.integrations.disconnectModal.disconnectNamed', { name: disconnectingIntegration === 'email' ? 'Email' : disconnectingIntegration === 'sms' ? 'SMS' : 'LINE' }) }}</span>
        </button>
        <button
          v-if="disconnectingIntegration === 'whatsapp' || disconnectingIntegration === 'messenger' || disconnectingIntegration === 'instagram'"
          class="btn-disconnect"
          @click="disconnectingIntegration === 'whatsapp' ? handleDisconnectWhatsApp() : disconnectingIntegration === 'messenger' ? handleDisconnectMessenger() : handleDisconnectInstagram()"
          :disabled="channelsLoading"
        >
          <span v-if="channelsLoading" class="loading-spinner"></span>
          <span v-else>{{ t('settings.integrations.disconnectModal.disconnectNamed', { name: disconnectingIntegration === 'whatsapp' ? 'WhatsApp' : disconnectingIntegration === 'messenger' ? 'Messenger' : 'Instagram' }) }}</span>
        </button>
        <button
          v-if="disconnectingIntegration === 'hubspot' || disconnectingIntegration === 'pipedrive'"
          class="btn-disconnect"
          @click="handleDisconnectCrm(disconnectingIntegration as CrmProvider)"
          :disabled="crmLoading"
        >
          <span v-if="crmLoading" class="loading-spinner"></span>
          <span v-else>{{ t('settings.integrations.disconnectModal.disconnectNamed', { name: disconnectingIntegration === 'hubspot' ? 'HubSpot' : 'Pipedrive' }) }}</span>
        </button>
      </div>
    </div>
  </div>

  <!-- Telegram Connect Modal -->
  <TelegramConnectModal
    v-if="showTelegramModal"
    :existing-account="telegramModalAccount"
    @close="showTelegramModal = false; telegramModalAccount = null"
    @connected="onChannelConnected"
  />

  <!-- Meta Channel Connect Modal (WhatsApp / Messenger / Instagram) -->
  <MetaChannelConnect
    v-if="metaModalChannel"
    :channel="metaModalChannel"
    :existing-account="metaModalAccount"
    @close="metaModalChannel = null; metaModalAccount = null; fetchChannelAccounts()"
    @connected="onChannelConnected"
  />

  <!-- WhatsApp numbers / email inboxes: manage, disconnect or add one -->
  <ChannelAccountsModal
    v-if="accountsListChannel"
    :channel="accountsListChannel"
    :accounts="accountsFor(accountsListChannel)"
    :limit="listLimit"
    @close="accountsListChannel = null"
    @add="openListedAccount(null)"
    @manage="openListedAccount"
    @disconnected="onListedAccountDisconnected"
  />

  <!-- WhatsApp template management -->
  <WhatsAppTemplateManager
    v-if="showTemplateManager"
    :accounts="accountsFor('whatsapp')"
    @close="showTemplateManager = false"
  />

  <!-- Credential Connect Modal (Email / SMS / LINE) -->
  <ChannelConnectModal
    v-if="credentialModalChannel"
    :channel="credentialModalChannel"
    :existing-account="credentialModalAccount"
    @close="credentialModalChannel = null; credentialModalAccount = null"
    @connected="onChannelConnected"
    @updated="fetchChannelAccounts"
  />

</template>

<style scoped>
:root {
  --primary-color-rgb: 59, 130, 246; /* This is a typical blue color in RGB format */
  --error-color-rgb: 220, 38, 38; /* Red color in RGB format */
}

.integrations-settings {
  padding: var(--space-lg);
  max-width: 1180px;
  margin: 0 auto;
}

/* Page header + search */
.int-page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  margin-bottom: 22px;
}

.int-title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 30px;
  letter-spacing: -0.02em;
  color: var(--text);
  margin: 0 0 6px;
}

.int-subtitle {
  font-size: 15px;
  color: var(--muted);
  margin: 0;
}

.int-search {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 14px;
  background: var(--surface);
  border: 1px solid var(--o10);
  border-radius: var(--radius-btn);
  min-width: 230px;
  color: var(--muted2);
}

.int-search input {
  flex: 1;
  min-width: 0;
  background: none;
  border: none;
  outline: none;
  color: var(--text);
  font-size: 14px;
  font-family: inherit;
}

.int-search input::placeholder {
  color: var(--muted2);
}

/* Summary bar */
.int-summary-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 22px;
}

.int-summary {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--muted2);
  flex-shrink: 0;
}

/* Cards grid */
.integration-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 18px;
}

.integration-card {
  background: var(--surface);
  border: 1px solid var(--o08);
  border-radius: 18px;
  padding: 22px;
  display: flex;
  flex-direction: column;
}

.integration-header {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 14px;
}

/* Color-coded icon tile */
.integration-tile {
  width: 44px;
  height: 44px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 18px;
}

.integration-tile .integration-logo {
  width: 26px;
  height: 26px;
  object-fit: contain;
}

.tile-purple {
  background: var(--purple-bg);
  color: var(--c-purple);
}

.tile-teal {
  background: var(--teal-bg);
  color: var(--c-teal);
}

.tile-accent {
  background: var(--accent-bg-12);
  color: var(--accent-ink);
}

.tile-coral {
  background: var(--coral-bg);
  color: var(--c-coral);
}

.integration-info {
  flex: 1;
  min-width: 0;
}

.integration-name {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 16.5px;
  color: var(--text2);
}

.integration-cat {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted2);
  margin-top: 3px;
}

/* Status badge */
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: var(--radius-full);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.status-badge.connected {
  background: var(--teal-bg);
  color: var(--c-teal);
}

.status-badge.not-connected {
  background: var(--o05);
  color: var(--muted2);
}

.status-badge.soon {
  background: var(--o05);
  color: var(--faint);
}

/* Description */
.integration-desc {
  font-size: 13.5px;
  color: var(--muted);
  line-height: 1.55;
  margin: 0 0 18px;
  flex: 1;
}

/* Connected meta info */
.integration-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: -8px 0 16px;
}

.meta-text {
  font-size: 13px;
  color: var(--text2);
  font-weight: 500;
}

.meta-link {
  font-size: 12.5px;
  color: var(--c-teal);
  text-decoration: none;
  width: fit-content;
}

.meta-link:hover {
  text-decoration: underline;
}

.meta-error {
  font-size: 12px;
  color: var(--c-coral);
  background: var(--coral-bg);
  border: 1px solid var(--coral-border);
  padding: 6px 10px;
  border-radius: var(--radius-md);
  word-break: break-word;
}

.meta-error-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.meta-error-btn {
  flex-shrink: 0;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-weight: 600;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}

/* Buttons */
.int-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.int-actions {
  display: flex;
  gap: 9px;
}

.int-btn-connect {
  width: 100%;
  padding: 12px;
  background: var(--accent-solid);
  color: var(--on-accent-solid);
  border: none;
  border-radius: var(--radius-chip);
  font-size: 14px;
  font-weight: 600;
}

.int-btn-connect:hover {
  filter: brightness(1.05);
}

/* A link styled as the connect button (cards set up outside the app) */
.int-btn-link {
  box-sizing: border-box;
  text-decoration: none;
}

.int-btn-manage {
  flex: 1;
  padding: 11px;
  background: var(--o05);
  border: 1px solid var(--o14);
  border-radius: var(--radius-chip);
  color: var(--text);
}

.int-btn-manage:hover {
  background: var(--o10);
}

.int-btn-disconnect {
  flex-shrink: 0;
  padding: 11px 16px;
  background: transparent;
  border: 1px solid var(--coral-border);
  border-radius: var(--radius-chip);
  color: var(--c-coral);
}

.int-btn-disconnect:hover {
  background: var(--coral-bg);
}

.int-btn-soon {
  width: 100%;
  padding: 12px;
  background: var(--o03);
  border: 1px solid var(--o08);
  border-radius: var(--radius-chip);
  color: var(--faint);
  font-size: 14px;
  cursor: not-allowed;
}

.int-btn-loading {
  width: 100%;
  padding: 12px;
  background: var(--o03);
  border: 1px solid var(--o08);
  border-radius: var(--radius-chip);
  color: var(--muted);
  font-size: 14px;
  cursor: default;
}

.loading-spinner {
  display: inline-block;
  width: 16px;
  height: 16px;
  border: 2px solid var(--o10);
  border-top-color: var(--accent-ink);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* Empty state */
.int-empty {
  padding: 60px 20px;
  text-align: center;
  color: var(--muted2);
  font-size: 14px;
}

@media (max-width: 768px) {
  .integration-cards {
    grid-template-columns: 1fr;
  }

  .integrations-settings {
    padding: var(--space-md);
  }
}

/* Disconnect Modal Styles */
.disconnect-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.disconnect-modal-content {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg, 12px);
  width: 440px;
  max-width: calc(100vw - 32px);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
  overflow: hidden;
}

.disconnect-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 18px 22px;
  border-bottom: 1px solid var(--border-color);
}

.disconnect-modal-header h3 {
  margin: 0;
  color: var(--text-primary, var(--text));
  font-size: 16px;
  font-weight: 600;
  font-family: var(--font-display, inherit);
}

.close-modal-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 24px;
  line-height: 1;
  padding: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.close-modal-btn:hover {
  color: var(--text-primary);
}

.disconnect-modal-body {
  padding: 24px;
}

.warning-icon {
  width: 56px;
  height: 56px;
  margin: 4px auto 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  border-radius: 50%;
  background: var(--coral-bg, rgba(220, 38, 38, 0.12));
}

.disconnect-modal-body p {
  margin: 0 0 10px;
  text-align: center;
  color: var(--text-primary, var(--text));
}

.warning-text {
  color: var(--error-color);
  font-weight: 500;
  font-size: 13px;
}

.integration-specific-warning {
  margin-top: 20px;
  padding: 14px 16px;
  background: var(--background-soft);
  border-radius: var(--radius-md, 8px);
  border-left: 3px solid var(--warning, #f5a623);
}

.integration-specific-warning p {
  text-align: left;
  margin: 0 0 8px;
  font-weight: 600;
  font-size: 13px;
  color: var(--text-primary, var(--text));
}

.integration-specific-warning ul {
  margin: 0;
  padding-left: 20px;
}

.integration-specific-warning li {
  margin-bottom: 6px;
  color: var(--text-secondary, var(--muted));
  font-size: 13px;
}

.disconnect-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 16px 22px;
  border-top: 1px solid var(--border-color);
  background: var(--background-soft);
}

.btn-cancel {
  background: var(--background-mute);
  color: var(--text-primary, var(--text));
  border: 1px solid var(--border-color);
  border-radius: var(--radius-btn, 8px);
  padding: 9px 16px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
}

.btn-cancel:hover {
  background: var(--background-alt);
}

.btn-disconnect {
  background: var(--error-color);
  color: #fff;
  border: none;
  border-radius: var(--radius-btn, 8px);
  padding: 9px 16px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.btn-disconnect:hover {
  filter: brightness(1.08);
}

.btn-disconnect:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.loading-spinner {
  display: inline-block;
  width: 16px;
  height: 16px;
  border: 2px solid var(--o30);
  border-radius: 50%;
  border-top-color: var(--text);
  animation: spin 1s linear infinite;
}

.not-connected-info {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

.connection-error {
  font-size: var(--text-xs);
  color: var(--error-color);
  background-color: rgba(var(--error-color-rgb), 0.1);
  padding: var(--space-xs) var(--space-sm);
  border-radius: var(--radius-md);
  margin-top: var(--space-xs);
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  max-width: 100%;
  word-break: break-word;
}

.error-icon {
  font-size: 12px;
  flex-shrink: 0;
}

.shop-info {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
  margin-top: var(--space-xs);
}

.shop-domain {
  font-size: var(--text-sm);
  color: var(--text-secondary);
  font-weight: 500;
}

.team-info {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
  margin-top: var(--space-xs);
}

.team-name {
  font-size: var(--text-sm);
  color: var(--text-secondary);
  font-weight: 500;
}

.integration-form {
  margin-top: var(--space-sm);
  border-top: 1px solid var(--border-color);
  padding-top: var(--space-sm);
}

.form-group {
  margin-bottom: var(--space-md);
}

.form-group label {
  display: block;
  font-size: var(--text-sm);
  font-weight: 500;
  margin-bottom: var(--space-xs);
  color: var(--text-primary);
}

.input-with-label {
  display: flex;
  align-items: center;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  background-color: var(--background-color);
  overflow: hidden;
}

.input-with-label input {
  flex: 1;
  padding: var(--space-sm);
  border: none;
  font-size: var(--text-sm);
  background: transparent;
  min-width: 0;
}

.input-with-label input:focus {
  outline: none;
}

.input-suffix {
  padding: var(--space-sm) var(--space-sm) var(--space-sm) 0;
  font-size: var(--text-sm);
  color: var(--text-muted);
  white-space: nowrap;
}

.form-help {
  display: block;
  font-size: var(--text-xs);
  color: var(--text-muted);
  margin-top: var(--space-xs);
}

.form-error {
  display: block;
  font-size: var(--text-xs);
  color: var(--error-color);
  margin-top: var(--space-xs);
}
</style> 