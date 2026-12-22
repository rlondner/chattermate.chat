/**
 * French typography helpers (fr-typography.spec.ts).
 *
 * Rule: French prose needs a no-break space (U+00A0) before `:` `?` `!` `;`
 * and just inside guillemets « ». A regular space there lets the line wrap
 * between the word and the punctuation.
 *
 * Exclusions (never flagged, never rewritten):
 * - anything inside `{placeholders}` / `{{ }}` (masked before matching);
 * - time and ratio patterns with digits around the colon (`12:30`, `1 : 2`);
 * - URLs/schemes and `@:` linked messages (no space precedes the colon, so
 *   they never match); HTML entities such as `&times;` (no space before `;`).
 */
const NBSP = ' '

/** Replace `{...}` content by filler of equal length so indexes stay valid. */
function mask(s: string): string {
  return s.replace(/\{[^{}]*\}|\{\{[^{}]*\}\}/g, (m) => 'x'.repeat(m.length))
}

function isExcludedPunct(masked: string, spaceIdx: number): boolean {
  const punct = masked[spaceIdx + 1]
  if (punct !== ':') return false
  const before = masked.slice(0, spaceIdx)
  const after = masked.slice(spaceIdx + 2)
  return /\d$/.test(before) && /^ ?\d/.test(after)
}

/** Indexes of regular spaces that should be non-breaking. */
function badSpaceIndexes(s: string): number[] {
  const masked = mask(s)
  const out: number[] = []
  for (let i = 0; i < masked.length; i++) {
    if (masked[i] !== ' ') continue
    const next = masked[i + 1]
    const prev = masked[i - 1]
    if (next && ':?!;'.includes(next) && !isExcludedPunct(masked, i)) out.push(i)
    else if (prev === '«') out.push(i)
    else if (next === '»') out.push(i)
  }
  return out
}

export function findTypographyIssues(s: string): number[] {
  return badSpaceIndexes(s)
}

export function fixTypography(s: string): string {
  const idx = new Set(badSpaceIndexes(s))
  if (idx.size === 0) return s
  return [...s].map((c, i) => (idx.has(i) ? NBSP : c)).join('')
}
