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

/**
 * One-click connect for the Meta channels.
 *
 * Three different logins hide behind one button: WhatsApp uses Meta's Embedded
 * Signup SDK (or, on phones, the same signup in our own popup), Messenger uses
 * Facebook Login for Business and then picks a Page, and Instagram uses
 * Instagram Login, which involves no Facebook Page at all. Our own popups are
 * finished on the server (useSignupHandoff), so a phone that reloads the
 * dashboard, loses the popup on the way, or closes the dashboard meanwhile
 * still connects. Kept out of the connect modal so
 * that component stays presentation plus the manual credentials form.
 */

import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useSignupHandoff } from '@/composables/useSignupHandoff'
import { toast } from 'vue-sonner'
import { channelErrorMessage } from '@/utils/channelErrors'
import { i18n } from '@/i18n'
import { isTestNumberProblem } from '@/utils/sendProblem'
import channelsService, {
  type ChannelAccount,
  type MessengerSignupPage,
  type MessengerSignupPages,
  type MetaSignupStatus,
  type WhatsAppNumberChoice,
} from '@/services/channels'
import { numberChoiceIn } from '@/utils/whatsappNumberChoice'
import {
  businessLoginUrl,
  instagramLoginUrl,
  loadMetaSdk,
  parseSignupMessage,
  readSignupMessage,
  serverSessionFrom,
  signupLoginOptions,
  whatsAppSignupUrl,
  FACEBOOK_DIALOG_BASE,
  type SignupChannel,
  type SignupOutcome,
  type SignupSession,
  type SignupVariant,
} from '@/utils/metaSdk'
import {
  hasSignupResult,
  isTouchDevice,
  pendingSignup,
  pendingSignupFor,
  type PendingSignup,
  type SignupResult,
} from '@/utils/metaSignupHandoff'
import { dashboardSignupServer } from '@/utils/metaSignupServer'
import { finishStep, signupSteps, whatsAppNothingBack, whatsAppSignupWindow } from '@/utils/metaSignupSteps'

const t = (key: string, named?: Record<string, unknown>): string => i18n.global.t(key, named ?? {})

/** Copy for the one-click pane, per channel: the keys of its intro and button.
 *  Resolved when read, so the pane follows the active language. */
const SIGNUP_COPY: Record<SignupChannel, { intro: string; cta: string }> = {
  whatsapp: { intro: 'integrations.signup.intro.whatsapp', cta: 'integrations.signup.cta.facebook' },
  messenger: { intro: 'integrations.signup.intro.messenger', cta: 'integrations.signup.cta.facebook' },
  instagram: { intro: 'integrations.signup.intro.instagram', cta: 'integrations.signup.cta.instagram' },
}

/** What the pane keeps on screen after a failure: a message key (with the values it
 *  names), Meta's or the server's own words, or an API error resolved when read. */
type SignupFailure =
  | { key: string; params?: () => Record<string, unknown> }
  | { raw: string }
  | { text: () => string }
  | { error: unknown; fallbackKey: string }

export interface MetaSignupOptions {
  channel: SignupChannel
  /** Manage mode: an already-connected account has nothing to sign up for. */
  existingAccount?: ChannelAccount | null
  /** Called with the account once a login completes. */
  onConnected: (account: ChannelAccount) => void
}

export function useMetaSignup({ channel, existingAccount, onConnected }: MetaSignupOptions) {
  // Offered only when the server says this deployment has a Meta app to onboard
  // under. Everyone else keeps the manual credentials form.
  const signupEnabled = ref(false)
  // Whether the server has answered: until then neither form is shown, or the
  // manual one would flash before one-click replaced it. Manage mode asks only
  // once the customer chooses to reconnect.
  const signupChecked = ref(false)
  // Meta's SDK loaded (WhatsApp off phones): its window, not ours, runs the signup
  const sdkReady = ref(false)
  /** The SDK's popup is open, or a login is being finished */
  const busy = ref(false)
  /** This page is finishing a login itself (the SDK's, or one the server couldn't take on) */
  const connectingHere = ref(false)
  const showManualForm = ref(false)

  const configId = ref('')
  // Messenger's business-portfolio login (a system-user token), offered when a
  // shared Page came back out of reach
  const businessConfigId = ref('')
  const appId = ref('')
  const graphVersion = ref('')
  const dialogBase = ref(FACEBOOK_DIALOG_BASE)

  /** WhatsApp only: its two halves arrive separately and are joined once both land. */
  const signupSession = ref<SignupSession | null>(null)
  /** Another way through it, when the customer chose one */
  const signupVariant = shallowRef<SignupVariant | null>(null)
  const variantOutcome = shallowRef<SignupOutcome | null>(null)
  /** The extension has said which way (or none), so a resumed signup can go on */
  const variantChosen = ref(false)

  // Facebook Login for Business can grant several Pages; the customer picks one.
  const signupPages = ref<MessengerSignupPage[]>([])
  const signupNotice = ref('')
  const signupToken = ref('')
  const connectingPage = ref(false)

  // A WhatsApp signup that can be for several numbers: the customer chooses one
  const numberChoice = shallowRef<WhatsAppNumberChoice | null>(null)
  const connectingNumber = ref(false)

  // The last login failure, kept on screen: a toast is gone before it is read,
  // and the next click on the button is all the customer has to go on.
  const failure = shallowRef<SignupFailure | null>(null)
  // Stored as keys and resolved here, so a failure on screen follows the language
  const signupError = computed<string>({
    get: () => {
      const f = failure.value
      if (!f) return ''
      if ('raw' in f) return f.raw
      if ('text' in f) return f.text()
      if ('error' in f) return channelErrorMessage(f.error, f.fallbackKey)
      return t(f.key, f.params?.())
    },
    // Meta's own words (or the server's), or '' to clear
    set: (text: string) => { failure.value = text ? { raw: text } : null },
  })
  const failWith = (key: string, params?: () => Record<string, unknown>) => { failure.value = { key, params } }
  const failFrom = (error: unknown, fallbackKey: string) => { failure.value = { error, fallbackKey } }

  const copy = {
    get intro() { return t(SIGNUP_COPY[channel].intro) },
    get cta() { return t(SIGNUP_COPY[channel].cta) },
  }

  // Manage mode: a login here reconnects this account, so it must bring the
  // same number or Page back rather than connect another one beside it
  const reconnecting = existingAccount ?? null
  const reconnectName = () => reconnecting?.display_name || reconnecting?.external_account_id || t('integrations.signup.reconnectName')

  // A login of this channel is under way on the server, or came back while the
  // page wasn't listening (a phone reloaded it): open on the signup pane to
  // see it through
  const resumingOnServer = Boolean(pendingSignupFor(channel, reconnecting?.id ?? null)?.onServer)
  const resuming = resumingOnServer || hasSignupResult(channel, reconnecting?.id ?? null)
  // Finished here and it went the extension's way, which must be restored first
  const resumingVariant = !resumingOnServer && resuming && Boolean(pendingSignup()?.variant)

  const handleSignupMessage = (event: MessageEvent) => {
    // The server finishes our own popup's signup with the number it names
    const named = serverSessionFrom(event)
    if (named) void handoff.tell(named)
    if (signupVariant.value) {
      const message = readSignupMessage(event)
      variantOutcome.value = (message && signupVariant.value.read(message)) ?? variantOutcome.value
      return
    }
    const session = parseSignupMessage(event)
    if (session) signupSession.value = session
  }

  /** Ask whether one-click is offered here. Idempotent: the modal asks on
   *  open, and a manage-mode modal again when the customer reconnects. */
  let checking: Promise<void> | null = null
  const checkSignup = (): Promise<void> => {
    checking ??= (async () => {
      try {
        const config = await channelsService.getEmbeddedSignupConfig(channel)
        // The Facebook logins are driven by a Login-for-Business configuration;
        // Instagram Login has none, so requiring one here would hide its button.
        if (config.enabled && config.app_id && (channel === 'instagram' || config.config_id)) {
          // Empty for Instagram Login, which authorizes with the app id alone.
          configId.value = config.config_id ?? ''
          businessConfigId.value = config.business_config_id ?? ''
          appId.value = config.app_id
          graphVersion.value = config.graph_version
          dialogBase.value = config.dialog_base || FACEBOOK_DIALOG_BASE
          signupEnabled.value = true
        }
      } catch (error) {
        // Falling back to the manual form is a working path, not an error worth
        // interrupting the user for.
        console.error('One-click signup unavailable:', error)
      }
      // Answered: the button can show while the SDK below loads behind it
      signupChecked.value = true
      // WhatsApp's signup reports the number out of band via postMessage, and
      // off phones runs through the JS SDK. The other two drive their own
      // OAuth popup, so they need neither.
      if (signupEnabled.value && channel === 'whatsapp') {
        window.addEventListener('message', handleSignupMessage)
        if (!isTouchDevice()) {
          try {
            await loadMetaSdk(appId.value, graphVersion.value)
            sdkReady.value = !!window.FB
          } catch (error) {
            // Our own popup still works without it
            console.error('Meta SDK failed to load:', error)
          }
        }
      }
    })()
    return checking
  }

  onMounted(() => {
    if (!existingAccount || resuming) void checkSignup()
  })

  onBeforeUnmount(() => window.removeEventListener('message', handleSignupMessage))

  /**
   * Connect the number a WhatsApp signup set up. Meta's message naming it may
   * never have arrived (often on phones): the server then reads it from the
   * signup. `redirectUri` is the callback a signup in our own popup used.
   */
  const finishWhatsAppSignup = async (code: string, redirectUri?: string) => {
    const variant = signupVariant.value
    if (variant) {
      const outcome = variantOutcome.value
      if (outcome && 'error' in outcome) {
        signupError.value = outcome.error
        return
      }
      await offeringNumbers(async () => whatsAppConnected(await variant.connect(code, outcome?.session ?? null, redirectUri)))
      return
    }
    const session = signupSession.value
    // Reconnecting: only the same number puts that account back to work
    if (reconnecting && session && session.phone_number_id !== reconnecting.external_account_id) {
      failWith('integrations.signup.differentNumber', () => ({ name: reconnectName() }))
      return
    }
    const named = session ?? (reconnecting ? { phone_number_id: reconnecting.external_account_id } : {})
    await offeringNumbers(async () => whatsAppConnected(
      await channelsService.connectWhatsAppEmbeddedSignup({ code, redirect_uri: redirectUri, ...named })))
  }

  /** Run a WhatsApp connect; a signup that can be for several numbers offers them instead. */
  const offeringNumbers = async (connect: () => Promise<void>) => {
    try {
      await connect()
    } catch (error) {
      const choice = numberChoiceIn(error)
      if (!choice) throw error
      numberChoice.value = choice
    }
  }

  /** The number the customer chose — its own loading state, since the login is long gone. */
  const onNumberSelected = async (phoneNumberId: string) => {
    const choice = numberChoice.value
    if (!choice) return
    try {
      connectingNumber.value = true
      signupError.value = ''
      const account = await channelsService.connectPickedWhatsAppNumber({ pick_id: choice.pick_id, phone_number_id: phoneNumberId })
      numberChoice.value = null
      whatsAppConnected(account)
    } catch (error: any) {
      const reason = channelErrorMessage(error, 'integrations.signup.fallback.number')
      const status = error?.response?.status
      if (status === 400 || status === 409) {
        // The choice is gone (expired or used): the signup pane says why, by its button
        numberChoice.value = null
        failFrom(error, 'integrations.signup.fallback.number')
      } else {
        // Offline, or the server failed: the same choice can be tried again
        toast.error(reason)
      }
    } finally {
      connectingNumber.value = false
    }
  }

  const whatsAppConnected = (account: ChannelAccount) => {
    onConnected(account)
    const name = account.display_name || t('integrations.channelNames.whatsapp')
    if (isTestNumberProblem(account)) {
      toast.warning(t('integrations.signup.toast.testNumber', { name }))
    } else if (account.send_problem) {
      toast.warning(t('integrations.signup.toast.blocked', { name }))
    } else {
      toast.success(t('integrations.signup.toast.connected', { name }))
    }
  }

  const connectPickedPage = async (pageId: string) => {
    messengerConnected(await channelsService.connectMessengerSignup({
      signup_token: signupToken.value,
      page_id: pageId,
    }))
  }

  const messengerConnected = (account: ChannelAccount) => {
    onConnected(account)
    toast.success(t('integrations.signup.toast.connected', { name: account.display_name || t('integrations.channelNames.messenger') }))
  }

  /** The Pages a login can connect, for the customer to pick one. */
  const offerPages = ({ pages, signup_token, unavailable_notice }: MessengerSignupPages) => {
    signupToken.value = signup_token
    signupNotice.value = unavailable_notice || ''
    signupPages.value = pages
  }

  const finishMessengerSignup = async (code: string, redirectUri: string) => {
    const { pages, signup_token, unavailable_notice } = await channelsService.listMessengerSignupPages(code, redirectUri)
    signupToken.value = signup_token
    signupNotice.value = unavailable_notice || ''
    // Reconnecting: only the same Page puts that account back to work, so no picker
    if (reconnecting) {
      if (!pages.some((page) => page.id === reconnecting.external_account_id)) {
        // A missing Page explains itself in the notice, with its own way in
        if (!signupNotice.value) {
          failWith('integrations.signup.missingPage', () => ({ name: reconnectName() }))
        }
        return
      }
      await connectPickedPage(reconnecting.external_account_id)
      return
    }
    // One Page needs no picker — connect it and go straight to agent assignment.
    // A missing Page keeps the picker, so the customer sees why before choosing.
    if (pages.length === 1 && !signupNotice.value) {
      await connectPickedPage(pages[0].id)
    } else {
      signupPages.value = pages
    }
  }

  /** The picker's choice — its own loading state, since the login popup is long gone. */
  const onPageSelected = async (pageId: string) => {
    try {
      connectingPage.value = true
      await connectPickedPage(pageId)
    } catch (error: any) {
      toast.error(channelErrorMessage(error, 'integrations.signup.fallback.account'))
    } finally {
      connectingPage.value = false
    }
  }

  const finishInstagramSignup = async (code: string, redirectUri: string) => {
    instagramConnected(await channelsService.connectInstagramLogin(code, redirectUri))
  }

  const instagramConnected = (account: ChannelAccount) => {
    onConnected(account)
    // Instagram Login names its account only once it's connected: say so if it
    // isn't the one being reconnected, which still needs it
    if (reconnecting && account.external_account_id !== reconnecting.external_account_id) {
      toast.warning(t('integrations.signup.toast.notExpected', {
        name: account.display_name || t('integrations.common.otherAccount'),
        expected: reconnectName(),
      }), {
        description: t('integrations.signup.toast.stillNeeds', { expected: reconnectName() }),
      })
      return
    }
    toast.success(t('integrations.signup.toast.connected', { name: account.display_name || t('integrations.channelNames.instagram') }))
  }

  /** Run a login's finishing step, keeping its failure on screen. */
  const finishing = async (step: () => Promise<void>) => {
    signupError.value = ''
    busy.value = true
    connectingHere.value = true
    try {
      await step()
    } catch (error: any) {
      failFrom(error, 'integrations.signup.fallback.finish')
    } finally {
      busy.value = false
      connectingHere.value = false
    }
  }

  // Our own popup came back (see useSignupHandoff)
  const finishPopupSignup = async (pending: PendingSignup, { code, error }: SignupResult) => {
    if (!code) {
      // Meta's own words; the customer dismissing the popup brings none
      if (error) signupError.value = error
      return
    }
    // Started the extension's way but it couldn't be restored: the ordinary way
    // registers the number, which would sign the owner's phone app out
    if (pending.variant && !signupVariant.value) {
      failWith('integrations.signup.restart')
      return
    }
    await finishing(async () => {
      if (channel === 'messenger') await finishMessengerSignup(code, pending.redirectUri)
      else if (channel === 'instagram') await finishInstagramSignup(code, pending.redirectUri)
      else await finishWhatsAppSignup(code, pending.redirectUri)
    })
  }

  /** How the server says our own popup's login ended. */
  const settleOnServer = (_pending: PendingSignup, outcome: MetaSignupStatus) => {
    if (outcome.status === 'failed') {
      signupError.value = outcome.error
      return
    }
    // It came back after all
    signupError.value = ''
    if (outcome.status === 'pick_page') offerPages(outcome)
    else if (outcome.status === 'pick_number') numberChoice.value = { pick_id: outcome.pick_id, numbers: outcome.numbers }
    else if (outcome.status === 'connected') connectedOnServer(outcome.account)
  }

  const connectedOnServer = (account: ChannelAccount) => {
    if (channel === 'messenger') messengerConnected(account)
    else if (channel === 'instagram') instagramConnected(account)
    else whatsAppConnected(account)
  }

  // WhatsApp's last page sends it back only through its button, which is easily missed
  const whatsAppNothingBackHere = () => {
    if (channel === 'whatsapp') {
      const where = isTouchDevice() ? 'phone' : 'computer'
      failure.value = { text: () => whatsAppNothingBack(where) }
    }
  }

  // A resumed signup finished here that went the extension's way waits until it is restored
  const handoff = useSignupHandoff(channel, finishPopupSignup, {
    ready: () => !resumingVariant || variantChosen.value,
    accountId: reconnecting?.id ?? null,
    server: dashboardSignupServer(channel, () => signupVariant.value),
    settled: settleOnServer,
    nothingBack: whatsAppNothingBackHere,
    onePageAtATime: isTouchDevice(),
  })

  /** The extension's choice of way through WhatsApp's signup (null: the ordinary one). */
  const chooseVariant = (variant: SignupVariant | null) => {
    signupVariant.value = variant
    variantChosen.value = true
    void handoff.resume()
  }

  // WhatsApp off phones: the JS SDK's login callback.
  const completeWhatsAppSignup = async (
    response: { authResponse?: { code?: string } },
    variant: SignupVariant | null,
  ) => {
    const code = response.authResponse?.code
    if (!code) {
      // The popup was dismissed — not an error worth a toast. Unless Meta said
      // why it couldn't go on, which its popup may have closed over.
      if (variant && variantOutcome.value && 'error' in variantOutcome.value) {
        signupError.value = variantOutcome.value.error
      }
      busy.value = false
      return
    }
    await finishing(() => finishWhatsAppSignup(code))
  }

  /** Open one of our own login popups; the handoff finishes it. */
  const startPopup = (buildUrl: (state: string, redirectUri: string) => string, viaBusiness = false) => {
    const variant = channel === 'whatsapp' ? signupVariant.value : null
    const opened = handoff.start(buildUrl, {
      accountId: reconnecting?.id ?? null,
      variant: variant ? variant.saved() : null,
      viaBusiness,
    })
    if (!opened) failWith('integrations.signup.popupBlocked')
  }

  const popupConfig = (redirectUri: string) => ({
    appId: appId.value,
    graphVersion: graphVersion.value,
    dialogBase: dialogBase.value,
    redirectUri,
  })

  // Messenger: Facebook Login for Business, then pick a Page. The business
  // configuration logs the customer's portfolio in rather than the person.
  const startMessengerLogin = (viaBusiness = false) => {
    signupNotice.value = ''
    signupPages.value = []
    startPopup((state, redirectUri) => businessLoginUrl({
      ...popupConfig(redirectUri),
      configId: viaBusiness ? businessConfigId.value : configId.value,
    }, state), viaBusiness)
  }

  // WhatsApp: through the JS SDK off phones; on phones (or without the SDK)
  // in our own popup, whose code can't be lost with the page that opened it.
  const startWhatsAppSignup = () => {
    signupSession.value = null
    variantOutcome.value = null
    numberChoice.value = null
    const variant = signupVariant.value
    if (isTouchDevice() || !window.FB) {
      startPopup((state, redirectUri) => whatsAppSignupUrl({
        ...popupConfig(redirectUri),
        configId: configId.value,
        extras: variant?.extras,
      }, state))
      return
    }
    busy.value = true
    // The SDK type-checks its callback and rejects an AsyncFunction outright
    // ("Expression is of type asyncfunction, not function"), so hand the async
    // work off from a plain function rather than passing `async` here.
    window.FB.login(
      (response) => { void completeWhatsAppSignup(response, variant) },
      signupLoginOptions(configId.value, channel, variant?.extras),
    )
  }

  const signingUp = computed(() => busy.value || handoff.waiting.value || handoff.finishing.value)
  /** Meta's window is done and the login is being connected */
  const finishingConnection = computed(() => connectingHere.value || handoff.finishing.value)
  /** What to do in Meta's window, and the step it's on when that can be told */
  // In the chosen variant's own words when it has them (the phone-app signup)
  const steps = computed(() => channel === 'whatsapp'
    ? signupSteps(channel, whatsAppSignupWindow(isTouchDevice(), sdkReady.value), signupVariant.value)
    : signupSteps(channel, isTouchDevice() ? 'phone' : 'computer'))
  const currentStep = computed((): number | null => {
    const finish = finishStep(steps.value)
    if (finishingConnection.value) return finish
    // Meta's window said which number it set up: only its last page is left
    if (signingUp.value && signupSession.value) return finish - 1
    return null
  })

  /** Back to the dialog while Meta's window is open (not once its login is being finished). */
  const canGoBack = computed(() => signingUp.value && !finishingConnection.value)
  const goBack = () => {
    if (!canGoBack.value) return
    // The SDK's window may still answer: its login is then finished as usual
    busy.value = false
    handoff.stopWaiting()
  }

  const startSignup = () => {
    if (signingUp.value) return
    signupError.value = ''
    // Every popup must open synchronously in the click handler or the browser
    // blocks it.
    if (channel === 'messenger') startMessengerLogin()
    else if (channel === 'instagram') startPopup((state, redirectUri) => instagramLoginUrl({ appId: appId.value, redirectUri }, state))
    else startWhatsAppSignup()
  }

  /** The notice's button: the same login, through the business portfolio. */
  const startBusinessSignup = () => {
    if (signingUp.value || !businessConfigId.value) return
    signupError.value = ''
    startMessengerLogin(true)
  }

  const canUseBusinessLogin = computed(() => channel === 'messenger' && Boolean(businessConfigId.value))

  return {
    checkSignup,
    resuming,
    resumingVariant,
    chooseVariant,
    signupChecked,
    signupEnabled,
    signingUp,
    finishingConnection,
    steps,
    currentStep,
    showManualForm,
    signupPages,
    signupNotice,
    connectingPage,
    numberChoice,
    connectingNumber,
    onNumberSelected,
    signupError,
    signupVariant,
    copy,
    startSignup,
    canGoBack,
    goBack,
    startBusinessSignup,
    canUseBusinessLogin,
    onPageSelected,
  }
}
