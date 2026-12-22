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

/**
 * Everything under src/ is scanned, except the folders below. Widget code
 * (webclient) is deliberately English and must not use i18n; modules/ is the
 * private enterprise submodule (own message files); __tests__ and assets hold
 * no templates the dashboard shows.
 */
const EXCLUDED = ['webclient', '__tests__', 'modules', 'assets']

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
  'HubSpot',
  'Pipedrive',
  'PostgreSQL',
  'MySQL',
  'GDPR',
  'SSE',
]

/**
 * Literal text that is intentionally not translated, per file (relative to
 * src/), matched by a substring of the finding. Keep a reason on every entry.
 */
const ALLOWED: { file: string; text: string; why: string }[] = [
  // Code samples a developer copies verbatim
  { file: 'components/agent/AgentWidgetTab.vue', text: '', why: 'embed code and backend token samples (code, not UI copy)' },
  { file: 'components/agent/AgentCustomizationView.vue', text: 'ChatterMate.open()', why: 'JS API example' },
  { file: 'components/agent/AgentCustomizationView.vue', text: 'data-chattermate-open', why: 'HTML attribute example' },
  { file: 'components/agent/journeys/JourneyEditor.vue', text: 'ChatterMate.startJourney', why: 'JS API example' },
  { file: 'components/agent/actions/ActionEditor.vue', text: 'args:', why: 'YAML-ish parameter example' },
  // Example values for fields whose content is customer-facing or bot-facing
  { file: 'components/agent/AgentCustomizationView.vue', text: 'Ask anything...', why: 'example of the visitor-facing search text (widget copy is not the admin language)' },
  { file: 'components/agent/actions/ActionEditor.vue', text: 'I have read and accept', why: 'example consent text shown to visitors' },
  { file: 'components/agent/journeys/StepForm.vue', text: "let's draft your first invoice", why: 'example of a message sent to visitors' },
  { file: 'components/aiagent/onboarding/steps/StepCreate.vue', text: 'Be concise and friendly', why: 'example of the agent instructions (bot behaviour text is written in the business language)' },
  { file: 'components/faq/HelpCenterPreview.vue', text: '', why: 'sample of the public help-center site, which is customer-facing' },
  // Technical identifiers, units and glyphs
  { file: 'components/agent/AgentInstructionsTab.vue', text: '{org}', why: 'template variable name' },
  { file: 'components/tickets/EvidenceCitationRow.vue', text: 'ms', why: 'unit' },
  { file: 'components/agent/AgentIntegrationsTab.vue', text: '', why: 'two-letter provider initials in avatars' },
  { file: 'components/integrations/MetaChannelConnect.vue', text: 'developers.facebook.com', why: 'hostname' },
  { file: 'components/integrations/TelegramConnectModal.vue', text: '', why: 'Telegram bot handle, command and token example' },
  { file: 'components/widget-app/ApiKeyModal.vue', text: 'Bearer', why: 'HTTP header syntax' },
  { file: 'components/agent/AgentMCPToolsTab.vue', text: 'npx', why: 'command name' },
  { file: 'components/tickets/TicketConnectorsSection.vue', text: '@elastic/mcp-server', why: 'npm package arguments example' },
  { file: 'components/tickets/TicketDbConnectorsSection.vue', text: 'BEGIN OPENSSH PRIVATE KEY', why: 'PEM header example' },
  { file: 'views/TicketDetailView.vue', text: 'SEV-', why: 'severity codes' },
]

const ATTRS = ['placeholder', 'title', 'aria-label', 'label', 'alt']

function listVue(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith('.vue') ? [path] : []
  return readdirSync(path)
    .filter((n) => !(path === SRC && EXCLUDED.includes(n)))
    .flatMap((n) => listVue(join(path, n)))
}

function template(source: string): { text: string; offset: number } | null {
  const start = source.indexOf('<template')
  const end = source.lastIndexOf('</template>')
  if (start === -1 || end === -1) return null
  const open = source.indexOf('>', start) + 1
  return { text: source.slice(open, end), offset: open }
}

/** One token with no whitespace that is a URL, host, path, flag, handle or snake_case id, not prose. */
function isTechnicalToken(text: string): boolean {
  const t = text.trim()
  if (/\s/.test(t)) return false
  return /[/:._@#=<>-]/.test(t) || /^[a-z0-9]+$/.test(t) || /^[A-Z0-9]{2,8}$/.test(t)
}

function isLiteralEnglish(text: string): boolean {
  let t = text.replace(/&[a-z]+;|&#\d+;/gi, ' ')
  for (const brand of ALLOWLIST) t = t.split(brand).join(' ')
  if (isTechnicalToken(t)) return false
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

  // Comments and {{ }} expressions are blanked first so a `>` inside either does not split text nodes
  const body = tpl.text
    .replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length))
    .replace(/\{\{[\s\S]*?\}\}/g, (m) => ' '.repeat(m.length))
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
  for (const file of listVue(SRC)) {
    const rel = relative(SRC, file)
    for (const f of scan(readFileSync(file, 'utf8'))) {
      if (ALLOWED.some((a) => a.file === rel && f.text.includes(a.text))) continue
      total++
      console.log(`${relative(SRC, file)}:${f.line} [${f.kind}] ${f.text}`)
    }
  }
  console.log(
    total
      ? `i18n:check-text: ${total} possible hard-coded string(s) (advisory, not blocking).`
      : 'i18n:check-text: no hard-coded text found in dashboard templates.',
  )
}

main()
