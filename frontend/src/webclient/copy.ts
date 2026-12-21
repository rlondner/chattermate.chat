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
 * Every visitor-facing string the redesigned widget (ui 2) adds, in one place, so
 * translating it later means this file (plan G6). Strings the classic widget
 * already owns (new-chat.ts, secretGuard, aiDisclaimer) are imported from there.
 *
 * PANEL_COPY and PANEL_PRESENCE_TEXT are mutable: setPanelLanguage() overwrites
 * their values in place (same object identity) so every one of their ~35
 * importers sees the selected language without being changed itself. Call it
 * once, before the widget first renders (see useWidgetCustomization.ts).
 *
 * COPY_EN is exported too, for admin-dashboard code (never the widget panel
 * itself) that must stay pinned to English regardless of which language the
 * widget preview last selected via setPanelLanguage() — e.g. placeholder
 * defaults shown in the agent customization form. Admin code should import
 * COPY_EN, not PANEL_COPY.
 */

import { PRESENCE_TEXT, type PresenceWording } from '../utils/widgetPresence'

type PanelCopy = typeof COPY_EN

export const COPY_EN = {
    /** The header status while a reply is being worked on. */
    working: 'Working on it…',
    minimize: 'Minimize chat',
    expand: 'Expand chat',
    collapse: 'Make chat smaller',
    /** Takes the visitor down to replies that arrived while they read further up. */
    newMessages: 'New messages',
    /** The message log's accessible name (the e2e page object finds it by this). */
    messages: 'Messages',
    /** The typing indicator's accessible name (the e2e page object finds it by this). */
    replying: 'Agent is replying',
    /** The composer's accessible name. */
    message: 'Message',
    send: 'Send message',
    /** Shows the reply in full at once (server-side stop comes with plan 2.5). */
    stop: 'Stop',
    attach: 'Attach a file',
    /** While picked files upload. Same text as classic. */
    uploading: 'Uploading files...',
    /** The footer link: "Powered by ChatterMate" (its accessible name). */
    poweredBy: 'Powered by',
    brandName: 'ChatterMate',
    removeFile: (name: string) => `Remove ${name}`,
    /** The label row above an answer: the agent's own name, as the merchant wrote it. */
    answerLabel: (agent: string) => agent.trim() || 'Assistant',
    sources: 'Sources',
    /** The start state: greeting and headline when the agent set none (welcome_title / _subtitle). */
    welcomeTitle: 'Hi there',
    welcomeSubtitle: 'How can we help?',
    /** The suggestion rows' accessible name (quick_actions). */
    suggestions: 'Suggestions',
    suggestedForPage: 'Suggested for this page',
    popularQuestions: 'Popular questions',
    /** Why the suggestions rest while a typed message waits for the email. */
    suggestionsHeld: 'Your typed message is waiting for your email. Send it first or clear it to pick a suggestion.',
    /** The inline email card. Placeholder and button text as classic (the e2e page object uses them). */
    emailTitle: 'Before we start',
    emailText: "Enter your email and we'll continue the chat.",
    emailPlaceholder: 'you@example.com',
    emailLabel: 'Email',
    emailContinue: 'Continue to chat',
    emailWait: 'Please wait…',
    /** Shown on the card while a message waits for the email. */
    emailHeld: 'Your message is ready. It sends as soon as your email is in.',
    /** Connection and widget states. Same text as classic. */
    initializing: 'Initializing chat...',
    connecting: 'Connecting to chat service...',
    connectionFailed: 'Connection failed.',
    reconnect: 'Click here to reconnect',
    unavailableTitle: 'Chat Unavailable',
    unavailableText: 'This chat widget is not currently configured. Please contact the website administrator to enable chat support.',
    /** The composer's placeholder, by style, and while the socket is reconnecting (useComposer). */
    composerPlaceholder: 'Type a message...',
    composerAskAnythingPlaceholder: 'Ask me anything...',
    composerConnecting: 'Connecting...',
    authErrorTitle: 'Authentication Error',
    refresh: 'Refresh Page',
    closeChat: 'Close chat',
    /** The end of a workflow conversation. Same text as classic. */
    chatEnded: 'This chat has ended.',
    startNewConversation: 'Click here to start a new conversation',
    continueLabel: 'Continue',
    /** The end-of-chat rating card (plan G4). "Submit Rating" and "N out of 5" as classic (e2e). */
    ratingTitle: 'Sorted. How did we do?',
    ratingPrompt: (name: string) => `Rate the chat session that you had with ${name || 'our agent'}`,
    ratingOption: (n: number) => `${n} out of 5`,
    ratingLow: 'Not good',
    ratingHigh: 'Excellent',
    ratingFeedbackLabel: 'Your feedback (optional)',
    ratingFeedbackPlaceholder: 'Please share your feedback (optional)',
    ratingSubmit: 'Submit Rating',
    ratingSubmitting: 'Submitting...',
    ratingThanks: 'Thank you for your rating!',
    /** The system note dropped into the transcript once a rating submits (useWidgetSocket). */
    feedbackThanks: 'Thank you for your feedback!',
    /** Workflow forms and questions. Same text as classic. */
    submit: 'Submit',
    submitting: 'Submitting...',
    selectPlaceholder: 'Select an option',
    /** Read out when a form is refused: what to fix. */
    formErrors: (errors: string[]) =>
        `${errors.length === 1 ? 'Please fix 1 field' : `Please fix ${errors.length} fields`}: ${errors.join('. ')}`,
    yourAnswer: 'Your input',
    answerPlaceholder: 'Type your message here...',
    /** Your conversations (plan phase 5). */
    history: 'Your conversations',
    historyCount: (n: number) => (n === 1 ? '1 conversation' : `${n} conversations`),
    openHistory: 'Your conversations',
    back: 'Back',
    newChatFromHistory: 'Start a new chat',
    searchConversations: 'Search your conversations',
    searchCapped: 'Searched your 200 most recent conversations.',
    noConversations: 'No conversations yet.',
    noMatches: (q: string) => `Nothing found for "${q}".`,
    askInNewChat: (q: string) => `Ask about "${q}" in a new chat`,
    recent: 'Recent',
    allConversations: 'All conversations',
    groupOpen: 'Open',
    groupToday: 'Today',
    groupWeek: 'This week',
    groupMonth: 'This month',
    youPrefix: 'You: ',
    resolvedBy: (name: string) => `With ${name}`,
    continueConversation: 'Continue this conversation',
    backToChat: 'Back to the chat',
    loadingConversation: 'Loading…',
    earlierMessages: 'Show earlier messages',
    continueFailed: "Couldn't continue that conversation. Please try again.",
    /** Chats from the visitor's other browsers, after an email check from the history screen. */
    otherDevices: 'Chatted with us on another device?',
    otherDevicesShown: (masked: string) => `Including chats confirmed with ${masked}`,
    /** Files on messages and in the composer, and the image preview. */
    stagedFiles: 'Files to send',
    previewImage: (name: string) => `Preview ${name}`,
    opensInNewTab: '(opens in a new tab)',
    /** Answers (plan phase 2): source numbers, actions, follow-ups and handover. */
    sourceNumber: (n: number) => `source ${n}`,
    sourceChip: (n: number, label: string) => `Source ${n}: ${label}`,
    answerActions: 'Answer actions',
    copyAnswer: 'Copy answer',
    copied: 'Copied',
    helpful: 'Helpful',
    notHelpful: 'Not helpful',
    followUps: 'Ask next',
    handoverConnecting: 'Connecting you to the team',
    handoverOffline: 'Our team will get back to you',
    /** The start-state row that opens the org's public help center. */
    helpCenter: 'Browse the help center',
    imagePreview: 'Image preview',
    closePreview: 'Close preview',
}

const COPY_FR: PanelCopy = {
    working: 'Traitement en cours…',
    minimize: 'Réduire le chat',
    expand: 'Agrandir le chat',
    collapse: 'Rendre le chat plus petit',
    newMessages: 'Nouveaux messages',
    messages: 'Messages',
    replying: "L'agent répond",
    message: 'Message',
    send: 'Envoyer le message',
    stop: 'Arrêter',
    attach: 'Joindre un fichier',
    uploading: 'Envoi des fichiers...',
    poweredBy: 'Propulsé par',
    brandName: 'ChatterMate',
    removeFile: (name: string) => `Supprimer ${name}`,
    answerLabel: (agent: string) => agent.trim() || 'Assistant',
    sources: 'Sources',
    welcomeTitle: 'Bonjour',
    welcomeSubtitle: 'Comment pouvons-nous vous aider ?',
    suggestions: 'Suggestions',
    suggestedForPage: 'Suggéré pour cette page',
    popularQuestions: 'Questions fréquentes',
    suggestionsHeld: "Votre message en cours d'écriture attend votre e-mail. Envoyez-le d'abord ou effacez-le pour choisir une suggestion.",
    emailTitle: 'Avant de commencer',
    emailText: "Saisissez votre e-mail pour continuer la conversation.",
    emailPlaceholder: 'vous@exemple.com',
    emailLabel: 'E-mail',
    emailContinue: 'Continuer la conversation',
    emailWait: 'Veuillez patienter…',
    emailHeld: "Votre message est prêt. Il sera envoyé dès que votre e-mail sera renseigné.",
    initializing: 'Initialisation du chat...',
    connecting: 'Connexion au service de chat...',
    connectionFailed: 'Échec de la connexion.',
    reconnect: 'Cliquez ici pour vous reconnecter',
    unavailableTitle: 'Chat indisponible',
    unavailableText: "Ce chat n'est pas configuré actuellement. Veuillez contacter l'administrateur du site pour activer le support par chat.",
    composerPlaceholder: 'Écrivez un message...',
    composerAskAnythingPlaceholder: 'Posez-moi une question...',
    composerConnecting: 'Connexion...',
    authErrorTitle: "Erreur d'authentification",
    refresh: 'Actualiser la page',
    closeChat: 'Fermer le chat',
    chatEnded: 'Cette conversation est terminée.',
    startNewConversation: 'Cliquez ici pour démarrer une nouvelle conversation',
    continueLabel: 'Continuer',
    ratingTitle: "C'est noté. Comment était-ce ?",
    ratingPrompt: (name: string) => `Évaluez la conversation que vous avez eue avec ${name || 'notre agent'}`,
    ratingOption: (n: number) => `${n} sur 5`,
    ratingLow: 'Pas satisfait',
    ratingHigh: 'Excellent',
    ratingFeedbackLabel: 'Votre avis (facultatif)',
    ratingFeedbackPlaceholder: 'Partagez votre avis (facultatif)',
    ratingSubmit: "Envoyer l'évaluation",
    ratingSubmitting: 'Envoi en cours...',
    ratingThanks: 'Merci pour votre évaluation !',
    feedbackThanks: 'Merci pour votre avis !',
    submit: 'Envoyer',
    submitting: 'Envoi en cours...',
    selectPlaceholder: 'Sélectionnez une option',
    formErrors: (errors: string[]) =>
        `${errors.length === 1 ? 'Veuillez corriger 1 champ' : `Veuillez corriger ${errors.length} champs`} : ${errors.join('. ')}`,
    yourAnswer: 'Votre réponse',
    answerPlaceholder: 'Écrivez votre message ici...',
    history: 'Vos conversations',
    historyCount: (n: number) => (n === 1 ? '1 conversation' : `${n} conversations`),
    openHistory: 'Vos conversations',
    back: 'Retour',
    newChatFromHistory: 'Démarrer une nouvelle conversation',
    searchConversations: 'Rechercher dans vos conversations',
    searchCapped: 'Recherche effectuée sur vos 200 conversations les plus récentes.',
    noConversations: 'Aucune conversation pour le moment.',
    noMatches: (q: string) => `Aucun résultat pour « ${q} ».`,
    askInNewChat: (q: string) => `Demander « ${q} » dans une nouvelle conversation`,
    recent: 'Récentes',
    allConversations: 'Toutes les conversations',
    groupOpen: 'Ouverte',
    groupToday: "Aujourd'hui",
    groupWeek: 'Cette semaine',
    groupMonth: 'Ce mois-ci',
    youPrefix: 'Vous : ',
    resolvedBy: (name: string) => `Avec ${name}`,
    continueConversation: 'Continuer cette conversation',
    backToChat: 'Retour au chat',
    loadingConversation: 'Chargement…',
    earlierMessages: 'Afficher les messages précédents',
    continueFailed: "Impossible de continuer cette conversation. Veuillez réessayer.",
    otherDevices: 'Avez-vous déjà discuté avec nous sur un autre appareil ?',
    otherDevicesShown: (masked: string) => `Y compris les conversations confirmées avec ${masked}`,
    stagedFiles: 'Fichiers à envoyer',
    previewImage: (name: string) => `Aperçu de ${name}`,
    opensInNewTab: "(s'ouvre dans un nouvel onglet)",
    sourceNumber: (n: number) => `source ${n}`,
    sourceChip: (n: number, label: string) => `Source ${n} : ${label}`,
    answerActions: 'Actions sur la réponse',
    copyAnswer: 'Copier la réponse',
    copied: 'Copié',
    helpful: 'Utile',
    notHelpful: 'Pas utile',
    followUps: 'Poser une autre question',
    handoverConnecting: "Connexion à l'équipe en cours",
    handoverOffline: 'Notre équipe vous répondra prochainement',
    helpCenter: "Parcourir le centre d'aide",
    imagePreview: "Aperçu de l'image",
    closePreview: "Fermer l'aperçu",
}

/** The header's status line, by who answers. Human and away keep the classic, honest wording.
 * The AI is not named here or on answers: the footer's disclaimer says it once. */
const PRESENCE_EN: PresenceWording = {
    ...PRESENCE_TEXT,
    ai: 'Replies instantly',
}

const PRESENCE_FR: PresenceWording = {
    ai: 'Répond instantanément',
    human: 'En ligne · répond généralement en quelques minutes',
    away: 'Absent · nous répondrons à notre retour',
    offline: 'Hors ligne · nous répondrons à notre retour',
}

export const PANEL_COPY: PanelCopy = { ...COPY_EN }
export const PANEL_PRESENCE_TEXT: PresenceWording = { ...PRESENCE_EN }

/**
 * Overwrites PANEL_COPY and PANEL_PRESENCE_TEXT in place (same object identity)
 * so every importer sees the selected language. Call once, before the widget's
 * first render — see useWidgetCustomization.ts's initializeFromData.
 */
export function setPanelLanguage(language: string | undefined): void {
    Object.assign(PANEL_COPY, language === 'FR' ? COPY_FR : COPY_EN)
    Object.assign(PANEL_PRESENCE_TEXT, language === 'FR' ? PRESENCE_FR : PRESENCE_EN)
}

/**
 * The dashboard preview's sample conversation (usePreviewController): a question,
 * an answer citing its sources, and the in-app action it took.
 */
export const PREVIEW_SAMPLE_COPY = {
    question: 'Do you offer free returns?',
    answer: 'Yes, returns are free for 30 days. Start one from your order page and we will email you a prepaid label.',
    sources: [
        { name: 'Returns policy', type: 'url' },
        { name: 'Shipping FAQ', type: 'file' },
    ],
    receipt: 'Opened your order page',
    /** What the visitor might ask next. */
    followUps: ['How long does a refund take?', 'Can I exchange instead?'],
} as const
