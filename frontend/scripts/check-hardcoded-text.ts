/**
 * Best-effort scan for literal English text in the templates of areas already
 * converted to vue-i18n. Prints findings and always exits 0 (non-blocking):
 * the parity spec is the CI gate, this is a reviewer aid.
 *
 * Run: npm run i18n:check-text
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src')

/** Files or folders (relative to src/) whose templates must be free of literal text. */
const CONVERTED_AREAS = [
  'components/layout',
  'layouts',
  'views/LoginView.vue',
  'views/SetupView.vue',
  'views/403.vue',
  'views/UserSettingsView.vue',
  'views/ConnectWordPressView.vue',
  'components/auth',
  'components/user',
  'components/common/PasswordStrengthMeter.vue',
  'views/ConversationsView.vue',
  'components/conversations',
  'components/inbox',
  'components/notifications',
  'components/pwa',
  'views/TicketsView.vue',
  'views/TicketDetailView.vue',
  'views/settings/TicketingSettings.vue',
  'components/tickets',
  'views/AIAgentView.vue',
  'components/agent',
  'components/aiagent',
  'components/ai',
  'views/HumanAgentView.vue',
  'components/human-agent',
  'components/workflow',
  'views/KnowledgeView.vue',
  'views/FaqView.vue',
  'components/knowledge',
  'components/faq',
  'views/AnalyticsView.vue',
  'views/PeopleView.vue',
  'components/analytics',
  'components/people',
  'views/settings/AIConfigSettings.vue',
  'views/settings/IntegrationsSettings.vue',
  'views/settings/OrganizationSettings.vue',
  'views/settings/WidgetAppsSettings.vue',
  'components/organization',
  'components/widget-app',
  'components/jira',
  'components/common/LockedNote.vue',
  'components/common/UpgradeModal.vue',
  'components/integrations',
]

/** Words that may stay literal: brand and product names. */
const ALLOWLIST = [
  'ChatterMate',
  'WhatsApp',
  'Slack',
  'Messenger',
  'Instagram',
  'Telegram',
  'Shopify',
  'Stripe',
  'Google',
  'Safari',
  'Microsoft',
  'Zapier',
]

const ATTRS = ['placeholder', 'title', 'aria-label', 'label']

function listVue(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith('.vue') ? [path] : []
  return readdirSync(path).flatMap((n) => listVue(join(path, n)))
}

function template(source: string): { text: string; offset: number } | null {
  const start = source.indexOf('<template')
  const end = source.lastIndexOf('</template>')
  if (start === -1 || end === -1) return null
  const open = source.indexOf('>', start) + 1
  return { text: source.slice(open, end), offset: open }
}

function isLiteralEnglish(text: string): boolean {
  let t = text
  for (const brand of ALLOWLIST) t = t.split(brand).join(' ')
  return /[A-Za-z]{2,}/.test(t)
}

interface Finding {
  line: number
  kind: string
  text: string
}

function scan(source: string): Finding[] {
  const tpl = template(source)
  if (!tpl) return []
  const lineAt = (idx: number) => source.slice(0, tpl.offset + idx).split('\n').length
  const findings: Finding[] = []

  const body = tpl.text.replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length))
  for (const m of body.matchAll(/>([^<>]+)</g)) {
    const raw = m[1].replace(/\{\{[\s\S]*?\}\}/g, ' ').trim()
    if (raw && isLiteralEnglish(raw)) findings.push({ line: lineAt(m.index!), kind: 'text', text: raw })
  }
  for (const attr of ATTRS) {
    const re = new RegExp(`(?<![:\\w@#-])${attr}="([^"]*)"`, 'g')
    for (const m of body.matchAll(re)) {
      if (isLiteralEnglish(m[1])) findings.push({ line: lineAt(m.index!), kind: attr, text: m[1] })
    }
  }
  return findings
}

function main() {
  let total = 0
  for (const area of CONVERTED_AREAS) {
    const path = join(SRC, area)
    let files: string[] = []
    try {
      files = listVue(path)
    } catch {
      console.warn(`i18n:check-text: skipped missing area ${area}`)
    }
    for (const file of files) {
      for (const f of scan(readFileSync(file, 'utf8'))) {
        total++
        console.log(`${relative(SRC, file)}:${f.line} [${f.kind}] ${f.text}`)
      }
    }
  }
  console.log(
    total
      ? `i18n:check-text: ${total} possible hard-coded string(s) (advisory, not blocking).`
      : 'i18n:check-text: no hard-coded text found in converted areas.',
  )
}

main()
