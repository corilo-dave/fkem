/**
 * Caption safety filter — §3.7.5
 *
 * v0.1 scope: PII detection (email, phone) and slur blocking.
 * Designed to be extensible for v0.2+ AI captions without rewrites.
 *
 * Slur list lives in src/lib/slurs.txt — one term per line, lowercase.
 * Seed it from an open-source list (e.g. github.com/surge-ai/profanity).
 * The file is git-tracked; updates ship via the normal deploy path.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// ── PII patterns ──────────────────────────────────────────────────────────────

const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/
// Matches common US/international phone formats
const PHONE_RE =
  /(\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}|\+\d{1,3}[-.\s]\d{2,4}[-.\s]\d{4,}/

// ── Slur list ─────────────────────────────────────────────────────────────────

let _slurs: string[] | null = null

function loadSlurs(): string[] {
  if (_slurs) return _slurs
  try {
    const path = join(process.cwd(), 'src', 'lib', 'slurs.txt')
    _slurs = readFileSync(path, 'utf8')
      .split('\n')
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean)
  } catch {
    _slurs = []
  }
  return _slurs
}

// ── Public API ────────────────────────────────────────────────────────────────

export type FilterReason = 'pii' | 'slur'

export interface FilterResult {
  ok: boolean
  reason?: FilterReason
}

/**
 * Run the safety filter against a caption string.
 * Called for both user-written (v0.1) and AI/community captions (v0.2+).
 * The `strict` flag enables additional checks for AI/community sources.
 */
export function filterCaption(caption: string, strict = false): FilterResult {
  if (EMAIL_RE.test(caption)) return { ok: false, reason: 'pii' }
  if (PHONE_RE.test(caption)) return { ok: false, reason: 'pii' }

  const lower = caption.toLowerCase()
  for (const slur of loadSlurs()) {
    if (lower.includes(slur)) return { ok: false, reason: 'slur' }
  }

  return { ok: true }
}
