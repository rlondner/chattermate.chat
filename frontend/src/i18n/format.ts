import { i18n } from './index'

const TAGS = { en: 'en-US', fr: 'fr-FR' } as const

type DateStyle = 'short' | 'long' | 'time' | 'dateTime'

const STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  time: { hour: '2-digit', minute: '2-digit' },
  dateTime: { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },
}

/** BCP 47 tag of the active locale; read at call time so a language switch is followed. */
export function activeTag(): string {
  return TAGS[i18n.global.locale.value as keyof typeof TAGS] ?? TAGS.en
}

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null
  const d = value instanceof Date ? value : new Date(value as string | number)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Date in the active locale; '' for missing or invalid input. A style name or raw Intl options. */
export function formatDate(
  value: Date | string | number,
  style: DateStyle | Intl.DateTimeFormatOptions = 'short',
): string {
  const d = toDate(value)
  if (!d) return ''
  const options = typeof style === 'string' ? STYLES[style] : style
  return new Intl.DateTimeFormat(activeTag(), options).format(d)
}

/** Number in the active locale; '' for missing or non-finite input. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  return new Intl.NumberFormat(activeTag(), options).format(value)
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
]

/** "2 hours ago" / "il y a 2 heures"; '' for missing or invalid input. */
export function formatRelative(value: Date | string | number): string {
  const d = toDate(value)
  if (!d) return ''
  const seconds = Math.round((d.getTime() - Date.now()) / 1000)
  const abs = Math.abs(seconds)
  const [unit, size] = UNITS.find(([, s]) => abs >= s) ?? UNITS[UNITS.length - 1]
  return new Intl.RelativeTimeFormat(activeTag(), { numeric: 'auto' }).format(Math.round(seconds / size), unit)
}
