import { describe, expect, it } from 'vitest'
import { filterCaption } from '../safety-filter'

describe('filterCaption', () => {
  describe('PII — email', () => {
    it('blocks a bare email address', () => {
      expect(filterCaption('FK YOU user@example.com').ok).toBe(false)
    })

    it('blocks an email in a longer caption', () => {
      expect(filterCaption('FK YOU SEND ME INVOICES AT billing@corp.io').ok).toBe(false)
    })

    it('allows a caption with no email', () => {
      expect(filterCaption('FK YOU RED BMW').ok).toBe(true)
    })
  })

  describe('PII — phone', () => {
    it('blocks a US phone number', () => {
      expect(filterCaption('FK YOU CALL ME 555-867-5309').ok).toBe(false)
    })

    it('blocks a phone number with dots', () => {
      expect(filterCaption('FK YOU 555.867.5309').ok).toBe(false)
    })

    it('blocks a phone number with spaces', () => {
      expect(filterCaption('FK YOU 555 867 5309').ok).toBe(false)
    })
  })

  describe('clean captions', () => {
    it('allows the canonical form', () => {
      expect(filterCaption('FK YOU RED BMW').ok).toBe(true)
    })

    it('allows non-English text', () => {
      expect(filterCaption('FK YOU パーキング').ok).toBe(true)
    })

    it('allows a short caption', () => {
      expect(filterCaption('FK YOU').ok).toBe(true)
    })

    it('allows maximum-length caption without PII', () => {
      const long = 'FK YOU ' + 'A'.repeat(273)
      expect(filterCaption(long).ok).toBe(true)
    })
  })

  describe('reason codes', () => {
    it('returns reason=pii for email', () => {
      expect(filterCaption('test@test.com').reason).toBe('pii')
    })
  })
})
