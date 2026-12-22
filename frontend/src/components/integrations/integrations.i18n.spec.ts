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

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, config } from '@vue/test-utils'
import { toast } from 'vue-sonner'
import { i18n, applyLocale } from '@/i18n'
import type { ChannelAccount, SendProblemAdvice } from '@/services/channels'

config.global.plugins = [...(config.global.plugins ?? []), i18n]

const svc = vi.hoisted(() => ({
  connectTelegram: vi.fn(),
  connectLine: vi.fn(),
  connectWhatsApp: vi.fn(),
  setAccountAgent: vi.fn(),
  listWhatsAppTemplates: vi.fn(),
  getWhatsAppTemplateLibraryUrl: vi.fn(),
  getEmbeddedSignupConfig: vi.fn(),
  getSlackInstallUrl: vi.fn(() => '/slack/install'),
  setSlackDmThreads: vi.fn(),
  refreshNumberStatus: vi.fn(),
  listSmsProviders: vi.fn(),
  disconnectMeta: vi.fn(),
  disconnectEmail: vi.fn(),
  getEmailStatus: vi.fn(),
  sendEmailCheck: vi.fn(),
  checkEmailAddressName: vi.fn(),
}))
vi.mock('vue-sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))
vi.mock('@/services/channels', () => ({ default: svc }))
vi.mock('@/services/knowledge', () => import('@/__tests__/stubs/knowledgeService'))
vi.mock('@/services/agent', () => ({
  agentService: { getOrganizationAgents: vi.fn().mockResolvedValue([{ id: 'ag-1', name: 'support', display_name: 'Support Bot' }]) },
}))

import TelegramConnectModal from './TelegramConnectModal.vue'
import ChannelConnectModal from './ChannelConnectModal.vue'
import MetaChannelConnect from './MetaChannelConnect.vue'
import WhatsAppTemplateManager from './WhatsAppTemplateManager.vue'
import ChannelAccountsModal from './ChannelAccountsModal.vue'
import SendProblemGuide from './SendProblemGuide.vue'
import EmailInboxSetup from './EmailInboxSetup.vue'
import NoAgentNotice from './NoAgentNotice.vue'
import CopyField from './CopyField.vue'
import WhatsAppNumberPicker from './WhatsAppNumberPicker.vue'
import { useMetaSignup } from '@/composables/useMetaSignup'
import { defineComponent, h } from 'vue'

const LITERAL = 'Acme { | % } {{1}} @x'
const stubs = { teleport: true, 'font-awesome-icon': true }
const account = (overrides: Partial<ChannelAccount> = {}): ChannelAccount => ({
  id: 'acc-1', channel_type: 'telegram', external_account_id: '1',
  display_name: LITERAL, is_active: true, agent_id: 'ag-1', ...overrides,
})

beforeEach(async () => {
  vi.clearAllMocks()
  svc.getEmbeddedSignupConfig.mockResolvedValue({ enabled: false })
  svc.listWhatsAppTemplates.mockResolvedValue([])
  svc.getWhatsAppTemplateLibraryUrl.mockResolvedValue('https://business.facebook.com/templates')
  svc.listSmsProviders.mockResolvedValue([])
  await applyLocale('en')
})
afterEach(() => applyLocale('en'))

const buttons = (w: { findAll: (s: string) => { text: () => string }[] }) => w.findAll('button').map(b => b.text())

describe('Telegram connect modal', () => {
  it('shows French chrome and keeps the bot handle literal', async () => {
    await applyLocale('fr')
    const w = mount(TelegramConnectModal, { global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('Connecter Telegram')
    expect(w.text()).toContain('Suivez les instructions pour nommer votre bot')
    expect(w.find('label').text()).toBe('Jeton du bot')
    expect(buttons(w)).toContain('Annuler')
    expect(w.find('strong').text()).toBe('@BotFather')
    expect(w.find('code').text()).toBe('/newbot')
    await w.findAll('button').find(b => b.text() === 'Connecter')!.trigger('click')
    expect(toast.error).toHaveBeenCalledWith('Collez le jeton du bot obtenu auprès de @BotFather')
  })

  it('still shows the same English', async () => {
    const w = mount(TelegramConnectModal, { global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('Connect Telegram')
    expect(w.text()).toContain('Open @BotFather in Telegram and send /newbot')
    expect(buttons(w)).toEqual(expect.arrayContaining(['Cancel', 'Connect']))
  })

  it('follows en -> fr -> en without remounting', async () => {
    const w = mount(TelegramConnectModal, { global: { stubs } })
    await flushPromises()
    expect(w.find('label').text()).toBe('Bot token')
    await applyLocale('fr'); await flushPromises()
    expect(w.find('label').text()).toBe('Jeton du bot')
    await applyLocale('en'); await flushPromises()
    expect(w.find('label').text()).toBe('Bot token')
  })

  it('renders a user-supplied bot name containing { | % } verbatim, in both languages', async () => {
    for (const locale of ['en', 'fr'] as const) {
      await applyLocale(locale)
      const w = mount(TelegramConnectModal, { props: { existingAccount: account() }, global: { stubs } })
      await flushPromises()
      expect(w.find('.tg-connected-note').text()).toContain(LITERAL)
    }
  })

  it('sends the same service calls whatever the language', async () => {
    const run = async (locale: 'en' | 'fr') => {
      await applyLocale(locale)
      vi.clearAllMocks()
      svc.connectTelegram.mockResolvedValue(account({ agent_id: null }))
      svc.setAccountAgent.mockResolvedValue(account())
      const w = mount(TelegramConnectModal, { global: { stubs } })
      await flushPromises()
      await w.find('#tg-token').setValue('  123:SECRET  ')
      await w.findAll('button').find(b => b.text() === (locale === 'en' ? 'Connect' : 'Connecter'))!.trigger('click')
      await flushPromises()
      const primary = w.findAll('button').filter(b => b.classes().includes('tg-btn-primary'))
      await primary[primary.length - 1].trigger('click')
      await flushPromises()
      return { connect: [...svc.connectTelegram.mock.calls], agent: [...svc.setAccountAgent.mock.calls] }
    }
    const en = await run('en')
    const fr = await run('fr')
    expect(en.connect).toEqual([['123:SECRET']])
    expect(fr).toEqual(en)
  })
})

describe('Slack, email, SMS and LINE connect dialog', () => {
  it('shows the Slack manage dialog in French', async () => {
    await applyLocale('fr')
    const w = mount(ChannelConnectModal, {
      props: { channel: 'slack', existingAccount: account({ channel_type: 'slack', dm_threads: false, needs_reconnect: true }) },
      global: { stubs },
    })
    await flushPromises()
    expect(w.text()).toContain('Slack n\'accepte plus cette connexion. Reconnectez-la pour reprendre les réponses.')
    expect(w.text()).toContain('Agent IA qui répond sur ce canal')
    expect(w.text()).toContain('Un fil par message privé')
    expect(buttons(w)).toContain('Attribuer un agent')
    expect(w.text()).toContain('Reconnecter')
  })

  it('shows the email form in French and the same English as before', async () => {
    await applyLocale('fr')
    let w = mount(ChannelConnectModal, { props: { channel: 'email' }, global: { stubs } })
    await flushPromises()
    expect(w.find('h3').text()).toBe('Connecter l\'e-mail')
    expect(w.text()).toContain('Adresse e-mail du support')
    expect(w.text()).toContain('Envoyer les réponses depuis mon propre serveur de messagerie')
    await applyLocale('en')
    w = mount(ChannelConnectModal, { props: { channel: 'email' }, global: { stubs } })
    await flushPromises()
    expect(w.find('h3').text()).toBe('Connect Email')
    expect(w.text()).toContain('Support email address')
  })

  it('names the missing LINE fields in French and sends identical payloads in both languages', async () => {
    await applyLocale('fr')
    let w = mount(ChannelConnectModal, { props: { channel: 'line' }, global: { stubs } })
    await flushPromises()
    await w.findAll('button').find(b => b.text() === 'Connecter')!.trigger('click')
    expect(toast.error).toHaveBeenCalledWith('Veuillez renseigner : Secret du canal, Jeton d\'accès au canal')

    const run = async (locale: 'en' | 'fr') => {
      await applyLocale(locale)
      vi.clearAllMocks()
      svc.connectLine.mockResolvedValue(account({ channel_type: 'line', agent_id: null }))
      w = mount(ChannelConnectModal, { props: { channel: 'line' }, global: { stubs } })
      await flushPromises()
      await w.find('#cc-channel_secret').setValue('sec')
      await w.find('#cc-channel_access_token').setValue('tok')
      await w.findAll('button').find(b => b.classes().includes('cc-btn-primary'))!.trigger('click')
      await flushPromises()
      return [...svc.connectLine.mock.calls]
    }
    const en = await run('en')
    expect(en).toEqual([[{ channel_secret: 'sec', channel_access_token: 'tok' }]])
    expect(await run('fr')).toEqual(en)
  })
})

describe('Meta channel connect', () => {
  it('shows the manual WhatsApp form in French and connects with identical payloads', async () => {
    await applyLocale('fr')
    let w = mount(MetaChannelConnect, { props: { channel: 'whatsapp' }, global: { stubs } })
    await flushPromises()
    expect(w.find('h3').text()).toBe('Connecter WhatsApp')
    expect(w.text()).toContain('Depuis votre application Meta (developers.facebook.com → WhatsApp → API Setup)')
    expect(w.text()).toContain('Identifiant du numéro de téléphone')
    expect(w.find('a.meta-intro-link').attributes('href')).toBe('https://developers.facebook.com/apps/')
    expect(buttons(w)).toEqual(expect.arrayContaining(['Annuler', 'Connecter']))

    const run = async (locale: 'en' | 'fr') => {
      await applyLocale(locale)
      vi.clearAllMocks()
      svc.getEmbeddedSignupConfig.mockResolvedValue({ enabled: false })
      svc.connectWhatsApp.mockResolvedValue(account({ channel_type: 'whatsapp', agent_id: 'ag-1' }))
      w = mount(MetaChannelConnect, { props: { channel: 'whatsapp' }, global: { stubs } })
      await flushPromises()
      await w.find('#meta-phone_number_id').setValue('123')
      await w.find('#meta-access_token').setValue('EAAG-secret')
      await w.find('#meta-app_secret').setValue('shh')
      await w.findAll('button').find(b => b.classes().includes('meta-btn-primary'))!.trigger('click')
      await flushPromises()
      return [...svc.connectWhatsApp.mock.calls]
    }
    const en = await run('en')
    expect(en).toEqual([[{ phone_number_id: '123', access_token: 'EAAG-secret', app_secret: 'shh' }]])
    expect(await run('fr')).toEqual(en)
  })

  it('shows a connected number and its agent step in French, and the send-problem guide', async () => {
    await applyLocale('fr')
    const advice: SendProblemAdvice = {
      code: '131026', title: LITERAL, meta_side: 'Backend side', meta_message: LITERAL,
      steps: ['Step one { | %'], notes: [], action_label: 'Open Meta', action_url: 'https://x', help_url: 'https://h', reconnect: true,
    }
    const w = mount(MetaChannelConnect, {
      props: { channel: 'whatsapp', existingAccount: account({ channel_type: 'whatsapp', agent_id: null, send_problem_advice: advice }) },
      global: { stubs },
    })
    await flushPromises()
    expect(w.text()).toContain('est connecté.')
    expect(w.text()).toContain('Aucun agent : les messages attendent dans votre boîte de réception. Assignez-en un ci-dessous.')
    expect(w.text()).toContain('Choisissez l\'agent IA qui répond à ses messages :')
    expect(buttons(w)).toEqual(expect.arrayContaining(['Ignorer pour l\'instant', 'Attribuer un agent']))
    // backend advice stays as sent
    expect(w.find('.spg-title').text()).toBe(LITERAL)
  })
})

describe('WhatsApp templates modal', () => {
  const templates = [
    { name: 'order_update', status: 'APPROVED', category: 'UTILITY', language: 'es_AR', components: [{ type: 'BODY', text: 'Hola {{1}} { | % }' }] },
    { name: 'otp', status: 'PENDING', category: 'AUTHENTICATION', language: 'en_US', components: [] },
    { name: 'odd', status: 'WEIRD_NEW', category: 'NEWCAT', language: 'xx_YY', components: [] },
  ]

  it('shows French chrome while template data stays exactly as Meta returned it', async () => {
    svc.listWhatsAppTemplates.mockResolvedValue(templates)
    await applyLocale('fr')
    const w = mount(WhatsAppTemplateManager, { props: { accounts: [account({ channel_type: 'whatsapp' })] }, global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('Modèles WhatsApp')
    expect(w.text()).toContain('Ajouter un modèle')
    expect(w.text()).toContain('Bibliothèque de modèles')
    expect(w.text()).toContain('Ouvrir WhatsApp Manager')
    const names = w.findAll('.wtm-name').map(n => n.text())
    expect(names).toEqual(['order_update', 'otp', 'odd'])
    expect(w.find('.wtm-row-body').text()).toBe('Hola {{1}} { | % }')
    const pills = w.findAll('.wtm-pill').map(n => n.text())
    expect(pills).toEqual(['APPROUVÉ', 'EN ATTENTE', 'WEIRD_NEW'])
    expect(w.text()).toContain('NEWCAT')
    expect(w.text()).toContain('xx_YY')
    expect(w.text()).toContain('Le message de code de vérification propre à WhatsApp')
  })

  it('shows the empty state in French and the same English in en', async () => {
    await applyLocale('fr')
    let w = mount(WhatsAppTemplateManager, { props: { accounts: [account({ channel_type: 'whatsapp' })] }, global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('Aucun modèle pour l\'instant.')
    await applyLocale('en')
    await flushPromises()
    expect(w.text()).toContain('No templates yet.')
    expect(w.text()).toContain('WhatsApp templates')
    w = mount(WhatsAppTemplateManager, { props: { accounts: [account()] }, global: { stubs } })
  })

  it('fetches templates with the same arguments in both languages and shows identical data', async () => {
    svc.listWhatsAppTemplates.mockResolvedValue(templates)
    const run = async (locale: 'en' | 'fr') => {
      await applyLocale(locale)
      vi.clearAllMocks()
      svc.listWhatsAppTemplates.mockResolvedValue(templates)
      svc.getWhatsAppTemplateLibraryUrl.mockResolvedValue('https://business.facebook.com/templates')
      const w = mount(WhatsAppTemplateManager, { props: { accounts: [account({ id: 'wa-1', channel_type: 'whatsapp' })] }, global: { stubs } })
      await flushPromises()
      return {
        list: [...svc.listWhatsAppTemplates.mock.calls],
        lib: [...svc.getWhatsAppTemplateLibraryUrl.mock.calls],
        names: w.findAll('.wtm-name').map(n => n.text()),
        bodies: w.findAll('.wtm-row-body').map(n => n.text()).slice(0, 1),
        href: w.find('a.wtm-guide-link').attributes('href'),
      }
    }
    const en = await run('en')
    expect(en.list).toEqual([['wa-1']])
    expect(await run('fr')).toEqual(en)
  })
})

describe('Channel accounts modal', () => {
  const rows = [account({ id: '1', channel_type: 'whatsapp', external_account_id: 'PN-1' }), account({ id: '2', channel_type: 'whatsapp', external_account_id: 'PN-2', agent_id: null })]

  it('lists numbers in French with a French plural for the plan limit', async () => {
    await applyLocale('fr')
    const w = mount(ChannelAccountsModal, { props: { channel: 'whatsapp', accounts: rows, limit: 5 }, global: { stubs } })
    await flushPromises()
    expect(w.text()).toContain('Numéros WhatsApp')
    expect(w.text()).toContain('Géré par Support Bot')
    expect(w.text()).toContain('Aucun agent : les messages attendent dans votre boîte de réception.')
    expect(w.find('[data-testid="whatsapp-numbers-usage"]').text()).toBe('2 sur 5 numéros dans votre offre')
    expect(buttons(w)).toEqual(expect.arrayContaining(['Ajouter un numéro', 'Attribuer un agent', 'Déconnecter']))
    await w.setProps({ accounts: [rows[0]], limit: 1 })
    expect(w.find('[data-testid="whatsapp-numbers-usage"]').text()).toBe('1 sur 1 numéro dans votre offre')
    expect(w.text()).toContain('Passer à une offre supérieure')
  })

  it('confirms and reports a disconnect in French, and flips back to English without remounting', async () => {
    svc.disconnectMeta.mockResolvedValue(undefined)
    await applyLocale('fr')
    const w = mount(ChannelAccountsModal, { props: { channel: 'whatsapp', accounts: rows, limit: 5 }, global: { stubs } })
    await flushPromises()
    await w.find(`button[aria-label="Déconnecter ${LITERAL}"]`).trigger('click')
    expect(w.text()).toContain('Déconnecter ?')
    await w.find('.ca-btn-danger').trigger('click')
    await flushPromises()
    expect(toast.success).toHaveBeenCalledWith(`${LITERAL} déconnecté`, { description: undefined })
    await applyLocale('en'); await flushPromises()
    expect(w.text()).toContain('WhatsApp numbers')
    expect(w.find('[data-testid="whatsapp-numbers-usage"]').text()).toBe('2 of 5 numbers on your plan')
  })
})

describe('Send-problem guide', () => {
  const advice: SendProblemAdvice = {
    code: '131030', title: 'Title { | % }', meta_side: 'Side', meta_message: 'Msg { | % } @a',
    steps: ['Step'], notes: ['Note'], action_label: 'Open it', action_url: 'https://a', help_url: 'https://h', reconnect: true,
  }

  it('shows French chrome around the backend advice', async () => {
    await applyLocale('fr')
    const w = mount(SendProblemGuide, { props: { advice, canReconnect: true }, global: { stubs } })
    expect(w.find('.spg-meta').text()).toBe('Meta indique : « Msg { | % } @a »')
    expect(w.text()).toContain('Guide complet')
    expect(buttons(w)).toContain('Reconnecter')
    expect(w.find('.spg-title').text()).toBe('Title { | % }')
    expect(w.findAll('.spg-steps li').map(l => l.text())).toEqual(['Step'])
    await applyLocale('en'); await flushPromises()
    expect(w.find('.spg-meta').text()).toBe('Meta says: “Msg { | % } @a”')
    expect(buttons(w)).toContain('Reconnect')
  })
})

describe('Small integration pieces', () => {
  it('words the no-agent notice, copy field toasts and pickers in French', async () => {
    await applyLocale('fr')
    expect(mount(NoAgentNotice).text()).toBe('Aucun agent : les messages attendent dans votre boîte de réception. Assignez-en un ci-dessous.')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const copy = mount(CopyField, { props: { fieldId: 'f', label: 'URL', name: 'URL du webhook', value: 'https://x/y' } })
    expect(copy.find('button').text()).toBe('Copier')
    await copy.find('button').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('https://x/y')
    expect(toast.success).toHaveBeenCalledWith('Copié : URL du webhook')
    const picker = mount(WhatsAppNumberPicker, {
      props: { connecting: false, numbers: [{ id: 'n1', number: '+1 555', name: 'Shop', account: 'WABA', status: 'elsewhere', name_in_review: true }] as never },
      global: { stubs },
    })
    expect(picker.text()).toContain('Quel numéro ChatterMate doit-il gérer ?')
    expect(picker.text()).toContain('Connecté à un autre espace de travail ChatterMate')
    expect(picker.text()).toContain('Meta examine encore son nom d\'affichage')
    expect(picker.text()).toContain('+1 555')
  })

  it('shows the email forwarding steps in French', async () => {
    await applyLocale('fr')
    const status = { inbound_mode: 'hosted', forward_address: 'f@x.io', state: 'waiting', send_mode: 'platform', from_address: 'a@x.io', reply_to: 'r@x.io' }
    const w = mount(EmailInboxSetup, { props: { accountId: 'a', address: 'support@acme.io', status: status as never }, global: { stubs } })
    await flushPromises()
    expect(w.find('[data-testid="email-state-title"]').text()).toBe('Aucun e-mail reçu pour l\'instant')
    expect(w.text()).toContain('Transférer support@acme.io vers')
    expect(w.text()).toContain('Dans Gmail, ouvrez Paramètres')
    expect(w.text()).toContain('Envoyer un e-mail de test')
    expect(w.find('[data-testid="email-sending"]').text()).toContain('Les réponses sont envoyées depuis a@x.io, et les réponses des clients vont à r@x.io.')
  })
})

describe('One-click signup failure on screen', () => {
  it('is kept as a message key, so it follows the language without a new attempt', async () => {
    svc.getEmbeddedSignupConfig.mockResolvedValue({ enabled: true, app_id: 'APP', config_id: 'CFG', graph_version: 'v21.0' })
    vi.spyOn(window, 'open').mockReturnValue(null)
    let signup!: ReturnType<typeof useMetaSignup>
    const Host = defineComponent({
      setup() {
        signup = useMetaSignup({ channel: 'messenger', onConnected: vi.fn() })
        return () => h('div')
      },
    })
    mount(Host)
    await flushPromises()
    signup.startSignup()
    await flushPromises()
    expect(signup.signupError.value).toBe('Popup blocked — allow pop-ups for this site and try again')
    await applyLocale('fr')
    expect(signup.signupError.value).toBe('Fenêtre bloquée : autorisez les fenêtres contextuelles pour ce site et réessayez')
    expect(signup.copy.cta).toBe('Continuer avec Facebook')
    await applyLocale('en')
    expect(signup.copy.cta).toBe('Continue with Facebook')
  })
})
